import { Router } from "express";
import { PortalType } from "@prisma/client";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { auditAction } from "../lib/notify";
import { cached } from "../lib/cache";
import { requireAuth, ADMIN_ROLES, invalidateAuthCache } from "../middleware/auth";

export const authRouter = Router();

const ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || "dev_access_secret";

const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many authentication attempts. Please try again in 15 minutes." }
});

const loginSchema = z
  .object({
    identifier: z.string().min(2).optional(),
    email: z.string().min(2).optional(),
    password: z.string().min(6),
    portal: z.enum(["STUDENT", "CRM", "HRM", "TEACHER", "ADMIN"])
  })
  .refine((d) => Boolean(d.identifier || d.email), { message: "Email or Login ID is required" });

function canAccessPortal(
  user: {
    roles: { role: { name: string } }[];
    employee: { allowAdmin: boolean; allowCrm: boolean; allowHrm: boolean; allowTeacher: boolean } | null;
    teacherProfile: { id: string } | null;
    student: { id: string } | null;
  },
  portal: PortalType
): boolean {
  const roleNames = user.roles.map((ur) => ur.role.name);
  const isAdmin = roleNames.some((r) => ADMIN_ROLES.includes(r));

  if (portal === "ADMIN") {
    return isAdmin || Boolean(user.employee?.allowAdmin) || roleNames.includes("FINANCE");
  }
  if (portal === "CRM") {
    return (
      isAdmin ||
      Boolean(user.employee?.allowCrm) ||
      roleNames.includes("CRM_MANAGER") ||
      roleNames.includes("CRM_EXECUTIVE")
    );
  }
  if (portal === "HRM") {
    return (
      isAdmin ||
      Boolean(user.employee?.allowHrm) ||
      roleNames.includes("HR_MANAGER") ||
      roleNames.includes("HR_EXECUTIVE")
    );
  }
  if (portal === "TEACHER") {
    return (
      isAdmin ||
      Boolean(user.teacherProfile) ||
      Boolean(user.employee?.allowTeacher) ||
      roleNames.includes("TEACHER")
    );
  }
  if (portal === "STUDENT") {
    return isAdmin || Boolean(user.student) || roleNames.includes("STUDENT");
  }
  return false;
}

const LOGIN_USER_SELECT = {
  id: true,
  accountCode: true,
  email: true,
  passwordHash: true,
  fullName: true,
  status: true,
  deletedAt: true,
  mustChangePassword: true,
  roles: { select: { role: { select: { name: true } } } },
  employee: {
    select: {
      id: true,
      employeeCode: true,
      allowAdmin: true,
      allowCrm: true,
      allowHrm: true,
      allowTeacher: true,
      canApproveAdmissions: true,
      department: { select: { name: true } },
      designation: { select: { title: true } }
    }
  },
  teacherProfile: {
    select: {
      id: true,
      teacherCode: true,
      approvedByAdmin: true,
      allocations: { where: { approved: true }, select: { approved: true } }
    }
  },
  student: {
    select: {
      id: true,
      studentCode: true,
      enrollments: {
        select: {
          id: true,
          courseId: true,
          batchId: true,
          status: true,
          course: { select: { title: true } },
          batch: { select: { name: true } }
        }
      }
    }
  }
} as const;

async function resolveUserByIdentifier(raw: string) {
  const cleaned = raw.trim();
  const lower = cleaned.toLowerCase();

  // Fast indexed unique lookup when user logs in via email (avoids slow multi-table OR joins)
  if (cleaned.includes("@")) {
    return prisma.user.findUnique({
      where: { email: lower },
      select: LOGIN_USER_SELECT
    });
  }

  const upper = cleaned.toUpperCase();
  return prisma.user.findFirst({
    where: {
      OR: [
        { accountCode: upper },
        { employee: { employeeCode: upper } },
        { teacherProfile: { teacherCode: upper } },
        { student: { studentCode: upper } }
      ]
    },
    select: LOGIN_USER_SELECT
  });
}

authRouter.post("/login", authRateLimiter, async (req, res) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid credentials format" });
    }

    const rawId = parsed.data.identifier || parsed.data.email || "";
    const { password, portal } = parsed.data;
    const user = await resolveUserByIdentifier(rawId);

    if (!user || user.status !== "ACTIVE" || user.deletedAt) {
      return res.status(401).json({ error: "Invalid credentials or inactive account" });
    }

    const validPassword = await bcrypt.compare(password, user.passwordHash);
    if (!validPassword) {
      void auditAction({
        userId: user.id,
        action: "LOGIN_FAILED_BAD_PASSWORD",
        portal: portal as PortalType,
        ipAddress: req.ip
      });
      return res.status(401).json({ error: "Invalid credentials" });
    }

    if (!canAccessPortal(user, portal as PortalType)) {
      return res.status(403).json({ error: `${portal} portal access not authorized` });
    }

    // Transparently upgrade slow legacy cost-12 bcrypt hashes to cost-10 in background (~4x faster on 0.1 vCPU)
    const upgradedHashPromise = /^\$2[aby]\$1[2-9]\$/.test(user.passwordHash)
      ? bcrypt.hash(password, 10).catch(() => null)
      : Promise.resolve(null);

    const roleNames = user.roles.map((ur) => ur.role.name);
    const accessToken = jwt.sign(
      { userId: user.id, email: user.email, roles: roleNames, portal },
      ACCESS_SECRET,
      { expiresIn: "12h" }
    );

    const refreshToken = crypto.randomBytes(48).toString("hex");
    // Dispatch session persistence, lastLoginAt & legacy hash upgrade asynchronously so login returns immediately
    void (async () => {
      try {
        const nextHash = await upgradedHashPromise;
        await Promise.all([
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
            data: {
              lastLoginAt: new Date(),
              ...(nextHash ? { passwordHash: nextHash } : {})
            }
          })
        ]);
      } catch (bgErr) {
        console.error("Background login persistence warning:", bgErr);
      }
    })();

    void auditAction({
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
        accountCode:
          user.accountCode ||
          user.teacherProfile?.teacherCode ||
          user.employee?.employeeCode ||
          user.student?.studentCode ||
          null,
        email: user.email,
        fullName: user.fullName,
        mustChangePassword: user.mustChangePassword,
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
              allocationsCount: user.teacherProfile.allocations.length
            }
          : null,
        employee: user.employee
          ? {
              id: user.employee.id,
              employeeCode: user.employee.employeeCode,
              department: user.employee.department.name,
              designation: user.employee.designation.title,
              canApproveAdmissions: user.employee.canApproveAdmissions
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
    invalidateAuthCache(req.auth?.userId);
    res.clearCookie("access_token");
    res.clearCookie("refresh_token");
    void auditAction({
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
    const requestedPortal =
      typeof req.query.portal === "string" ? req.query.portal.toUpperCase() : undefined;
    const userId = req.auth!.userId;

    const user = await cached(`me:${userId}`, 15_000, () =>
      prisma.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          accountCode: true,
          email: true,
          fullName: true,
          phone: true,
          status: true,
          deletedAt: true,
          mustChangePassword: true,
          lastLoginAt: true,
          roles: { select: { role: { select: { name: true } } } },
          student: { select: { id: true, studentCode: true, mobile: true, qualification: true, college: true } },
          teacherProfile: { select: { id: true, teacherCode: true, approvedByAdmin: true } },
          employee: {
            select: {
              id: true,
              employeeCode: true,
              allowAdmin: true,
              allowCrm: true,
              allowHrm: true,
              allowTeacher: true,
              canApproveAdmissions: true
            }
          }
        }
      })
    );
    if (!user || user.status !== "ACTIVE" || user.deletedAt) {
      return res.status(401).json({ error: "Session no longer active" });
    }

    if (
      requestedPortal &&
      ["STUDENT", "TEACHER", "CRM", "HRM", "ADMIN"].includes(requestedPortal)
    ) {
      if (
        (req.auth?.portal !== requestedPortal &&
          !canAccessPortal(user, requestedPortal as PortalType)) ||
        !canAccessPortal(user, requestedPortal as PortalType)
      ) {
        return res.status(403).json({ error: `Forbidden: not authorized for ${requestedPortal} portal` });
      }
    }

    return res.json({
      user: {
        id: user.id,
        accountCode:
          user.accountCode ||
          user.teacherProfile?.teacherCode ||
          user.employee?.employeeCode ||
          user.student?.studentCode ||
          null,
        email: user.email,
        fullName: user.fullName,
        phone: user.phone,
        status: user.status,
        mustChangePassword: user.mustChangePassword,
        lastLoginAt: user.lastLoginAt,
        roles: user.roles.map((r) => r.role.name),
        portal: req.auth?.portal,
        student: user.student,
        teacherProfile: user.teacherProfile,
        employee: user.employee
      }
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to fetch profile" });
  }
});

authRouter.post("/change-password", requireAuth, async (req, res) => {
  try {
    const parsed = z
      .object({
        currentPassword: z.string().optional(),
        newPassword: z.string().min(6)
      })
      .safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "New password must be at least 6 characters" });
    }

    const user = await prisma.user.findUnique({ where: { id: req.auth!.userId } });
    if (!user) return res.status(404).json({ error: "User not found" });

    if (!user.mustChangePassword) {
      if (!parsed.data.currentPassword) {
        return res.status(400).json({ error: "Current password is required" });
      }
      const valid = await bcrypt.compare(parsed.data.currentPassword, user.passwordHash);
      if (!valid) {
        return res.status(401).json({ error: "Current password is incorrect" });
      }
    }

    const passwordHash = await bcrypt.hash(parsed.data.newPassword, 10);
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash, mustChangePassword: false, activationToken: null, emailVerified: true }
    });

    void auditAction({
      userId: user.id,
      action: "PASSWORD_CHANGED",
      portal: req.auth?.portal as PortalType,
      ipAddress: req.ip
    });

    return res.json({ ok: true, message: "Password updated cleanly." });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to update password" });
  }
});

authRouter.post("/activate", authRateLimiter, async (req, res) => {
  try {
    const parsed = z
      .object({
        token: z.string().min(6),
        newPassword: z.string().min(6)
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Activation token and new password required" });

    const user = await prisma.user.findFirst({ where: { activationToken: parsed.data.token.trim() } });
    if (!user || user.deletedAt) {
      return res.status(404).json({ error: "Invalid or expired activation token" });
    }

    const passwordHash = await bcrypt.hash(parsed.data.newPassword, 10);
    await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash,
        status: "ACTIVE",
        emailVerified: true,
        mustChangePassword: false,
        activationToken: null
      }
    });

    void auditAction({
      userId: user.id,
      action: "ACCOUNT_ACTIVATED",
      ipAddress: req.ip
    });

    return res.json({ ok: true, email: user.email, message: "Account activated cleanly. You can now sign in." });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Activation failed" });
  }
});

authRouter.post("/forgot-password", authRateLimiter, async (req, res) => {
  const parsed = z.object({ email: z.string().email() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Valid email required" });

  const user = await prisma.user.findUnique({ where: { email: parsed.data.email.toLowerCase() } });
  if (user) {
    void auditAction({
      userId: user.id,
      action: "PASSWORD_RESET_REQUESTED",
      ipAddress: req.ip
    });
  }
  return res.json({
    ok: true,
    message:
      "If your email exists in GG EduCore, an administrator or automated reset link will process your password reset."
  });
});
