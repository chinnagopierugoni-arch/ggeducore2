import { Router } from "express";
import { PortalType } from "@prisma/client";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { auditAction } from "../lib/notify";
import { requireAuth, ADMIN_ROLES } from "../middleware/auth";

export const authRouter = Router();

const ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || "dev_access_secret";

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  portal: z.enum(["STUDENT", "CRM", "HRM", "TEACHER", "ADMIN"])
});

authRouter.post("/login", async (req, res) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid credentials format" });
    }

    const { email, password, portal } = parsed.data;
    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase() },
      include: {
        roles: { include: { role: true } },
        employee: { include: { department: true, designation: true } },
        teacherProfile: {
          include: {
            allocations: { include: { course: true, batch: true } }
          }
        },
        student: {
          include: {
            enrollments: { include: { course: true, batch: true } }
          }
        }
      }
    });

    if (!user || user.status !== "ACTIVE" || user.deletedAt) {
      return res.status(401).json({ error: "Invalid credentials or inactive account" });
    }

    const validPassword = await bcrypt.compare(password, user.passwordHash);
    if (!validPassword) {
      await auditAction({
        userId: user.id,
        action: "LOGIN_FAILED_BAD_PASSWORD",
        portal: portal as PortalType,
        ipAddress: req.ip
      });
      return res.status(401).json({ error: "Invalid credentials" });
    }

    const roleNames = user.roles.map((ur) => ur.role.name);
    const isAdmin = roleNames.some((r) => ADMIN_ROLES.includes(r));

    if (
      portal === "ADMIN" &&
      !isAdmin &&
      !user.employee?.allowAdmin &&
      !roleNames.includes("FINANCE")
    ) {
      return res.status(403).json({ error: "Admin portal access not authorized" });
    }
    if (
      portal === "CRM" &&
      !user.employee?.allowCrm &&
      !isAdmin &&
      !roleNames.includes("CRM_MANAGER") &&
      !roleNames.includes("CRM_EXECUTIVE")
    ) {
      return res.status(403).json({ error: "CRM portal access not authorized" });
    }
    if (
      portal === "HRM" &&
      !user.employee?.allowHrm &&
      !isAdmin &&
      !roleNames.includes("HR_MANAGER") &&
      !roleNames.includes("HR_EXECUTIVE")
    ) {
      return res.status(403).json({ error: "HRM portal access not authorized" });
    }
    if (
      portal === "TEACHER" &&
      !user.teacherProfile &&
      !user.employee?.allowTeacher &&
      !isAdmin &&
      !roleNames.includes("TEACHER")
    ) {
      return res.status(403).json({ error: "Teacher portal access not authorized" });
    }
    if (
      portal === "STUDENT" &&
      !user.student &&
      !isAdmin &&
      !roleNames.includes("STUDENT")
    ) {
      return res.status(403).json({ error: "Student account required" });
    }

    const accessToken = jwt.sign(
      { userId: user.id, email: user.email, roles: roleNames, portal },
      ACCESS_SECRET,
      { expiresIn: "12h" }
    );

    const refreshToken = crypto.randomBytes(48).toString("hex");
    await prisma.$transaction([
      prisma.session.create({
        data: {
          userId: user.id,
          refreshToken,
          portal: portal as PortalType,
          expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
        }
      }),
      prisma.user.update({
        where: { id: user.id },
        data: { lastLoginAt: new Date() }
      })
    ]);

    await auditAction({
      userId: user.id,
      action: "LOGIN_SUCCESS",
      portal: portal as PortalType,
      ipAddress: req.ip
    });

    res.cookie("access_token", accessToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production"
    });
    res.cookie("refresh_token", refreshToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production"
    });

    return res.json({
      accessToken,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        roles: roleNames,
        portal,
        student: user.student
          ? {
              id: user.student.id,
              studentCode: user.student.studentCode,
              enrollments: user.student.enrollments.map((e) => ({
                id: e.id,
                courseId: e.courseId,
                courseName: e.course.title,
                batchId: e.batchId,
                batchName: e.batch?.name || null,
                status: e.status
              }))
            }
          : null,
        teacher: user.teacherProfile
          ? {
              id: user.teacherProfile.id,
              teacherCode: user.teacherProfile.teacherCode,
              approvedByAdmin: user.teacherProfile.approvedByAdmin,
              allocationsCount: user.teacherProfile.allocations.filter((a) => a.approved).length
            }
          : null,
        employee: user.employee
          ? {
              id: user.employee.id,
              employeeCode: user.employee.employeeCode,
              department: user.employee.department.name,
              designation: user.employee.designation.title
            }
          : null
      }
    });
  } catch (err: any) {
    console.error("auth/login error:", err?.message || err);
    return res.status(500).json({ error: "Login service encountered an error" });
  }
});

authRouter.post("/logout", requireAuth, async (req, res) => {
  try {
    const refreshToken = req.cookies?.refresh_token;
    if (refreshToken) {
      await prisma.session.updateMany({ where: { refreshToken }, data: { revoked: true } });
    }
    res.clearCookie("access_token");
    res.clearCookie("refresh_token");
    await auditAction({
      userId: req.auth?.userId,
      action: "LOGOUT",
      portal: req.auth?.portal as PortalType,
      ipAddress: req.ip
    });
    return res.json({ ok: true });
  } catch {
    return res.json({ ok: true });
  }
});

authRouter.get("/me", requireAuth, async (req, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.auth?.userId },
      select: {
        id: true,
        email: true,
        fullName: true,
        phone: true,
        status: true,
        lastLoginAt: true,
        roles: { include: { role: true } },
        student: {
          include: { enrollments: { include: { course: true, batch: true } } }
        },
        teacherProfile: {
          include: { allocations: { include: { course: true, batch: true } } }
        },
        employee: { include: { department: true, designation: true } }
      }
    });
    if (!user) return res.status(404).json({ error: "User not found" });
    return res.json({
      user: {
        ...user,
        roles: user.roles.map((r) => r.role.name),
        portal: req.auth?.portal
      }
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to fetch profile" });
  }
});

authRouter.post("/forgot-password", async (req, res) => {
  const parsed = z.object({ email: z.string().email() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Valid email required" });

  const user = await prisma.user.findUnique({ where: { email: parsed.data.email.toLowerCase() } });
  if (user) {
    await auditAction({
      userId: user.id,
      action: "PASSWORD_RESET_REQUESTED",
      ipAddress: req.ip
    });
  }
  return res.json({
    ok: true,
    message: "If your email exists in GG EduCore, an administrator or automated reset link will process your password reset."
  });
});
