import { Router } from "express";
import { AccountStatus, EnrollmentStatus, PortalType } from "@prisma/client";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { auditAction, distributePublishedAssignment, ensureSystemDefaults, notifyUsers } from "../lib/notify";
import { buildCredentialsEmail, dispatchBackgroundEmail } from "../lib/mailer";
import { allocateBatchForCourse, syncBatchCapacityStatus } from "../lib/batchEngine";
import { cached } from "../lib/cache";
import { emitSyncEvent } from "../lib/events";
import { ADMIN_ROLES, requireAuth, requireRole, invalidateAuthCache } from "../middleware/auth";
import { adminAcademicRouter } from "./adminAcademic";
import { adminSearchRouter } from "./adminSearch";
import { adminAiRouter } from "./adminAi";

export const adminRouter = Router();

adminRouter.use(requireAuth, requireRole(...ADMIN_ROLES, "FINANCE"));
adminRouter.use("/", adminAcademicRouter);
adminRouter.use("/search", adminSearchRouter);
adminRouter.use("/ai-insights", adminAiRouter);

const adminOnly = requireRole(...ADMIN_ROLES);

adminRouter.get("/overview", async (_req, res) => {
  try {
    void ensureSystemDefaults();
    const payload = await cached("admin:overview:v1", 10_000, async () => {
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);

      const [statsRows, coursesWithBatches] = await Promise.all([
        prisma.$queryRaw<
          Array<{
            totalStudents: number;
            activeStudents: number;
            totalTeachers: number;
            totalEmployees: number;
            totalCourses: number;
            activeBatches: number;
            upcomingBatches: number;
            unallocatedTeachers: number;
            pendingAdmissions: number;
            approvedAdmissions: number;
            totalRevenuePaise: bigint;
            pendingFeesPaise: bigint;
            activeAssignments: number;
            pendingSubmissions: number;
            todayAttendance: number;
          }>
        >`
          SELECT
            (SELECT COUNT(*)::int FROM "Student") AS "totalStudents",
            (SELECT COUNT(*)::int FROM "Enrollment" WHERE "status" = 'ACTIVE') AS "activeStudents",
            (SELECT COUNT(*)::int FROM "TeacherProfile") AS "totalTeachers",
            (SELECT COUNT(*)::int FROM "Employee") AS "totalEmployees",
            (SELECT COUNT(*)::int FROM "Course" WHERE "isActive" = true AND "archivedAt" IS NULL AND "deletedAt" IS NULL) AS "totalCourses",
            (SELECT COUNT(*)::int FROM "Batch" WHERE "status" IN ('ACTIVE', 'OPEN') AND "archivedAt" IS NULL) AS "activeBatches",
            (SELECT COUNT(*)::int FROM "Batch" WHERE "status" = 'UPCOMING' AND "archivedAt" IS NULL) AS "upcomingBatches",
            (SELECT COUNT(*)::int FROM "TeacherProfile" tp WHERE NOT EXISTS (
              SELECT 1 FROM "TeacherAllocation" ta WHERE ta."teacherId" = tp."id" AND ta."approved" = true
            )) AS "unallocatedTeachers",
            (SELECT COUNT(*)::int FROM "Admission" WHERE "status" = 'PENDING_APPROVAL') AS "pendingAdmissions",
            (SELECT COUNT(*)::int FROM "Admission" WHERE "status" = 'APPROVED') AS "approvedAdmissions",
            (SELECT COALESCE(SUM("amountInPaise"), 0)::bigint FROM "Payment" WHERE "status" = 'SUCCESS') AS "totalRevenuePaise",
            (SELECT COALESCE(SUM("feeInPaise"), 0)::bigint FROM "Admission" WHERE "status" = 'PENDING_APPROVAL') AS "pendingFeesPaise",
            (SELECT COUNT(*)::int FROM "Assignment" WHERE "status" = 'PUBLISHED') AS "activeAssignments",
            (SELECT COUNT(*)::int FROM "AssignmentSubmission" WHERE "status" IN ('NEW', 'PENDING', 'OVERDUE')) AS "pendingSubmissions",
            (SELECT COUNT(*)::int FROM "StudentAttendance" WHERE "sessionDate" >= ${todayStart}) AS "todayAttendance"
        `,
        prisma.course.findMany({
          where: { isActive: true, archivedAt: null, deletedAt: null },
          take: 25,
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            title: true,
            code: true,
            duration: true,
            feeInPaise: true,
            _count: {
              select: {
                enrollments: { where: { status: "ACTIVE" } },
                batches: true
              }
            }
          }
        })
      ]);

      const s = statsRows[0];

      return {
        stats: {
          totalStudents: s?.totalStudents ?? 0,
          activeStudents: s?.activeStudents ?? 0,
          totalTeachers: s?.totalTeachers ?? 0,
          totalEmployees: s?.totalEmployees ?? 0,
          totalCourses: s?.totalCourses ?? 0,
          activeBatches: s?.activeBatches ?? 0,
          upcomingBatches: s?.upcomingBatches ?? 0,
          unallocatedTeachers: s?.unallocatedTeachers ?? 0,
          newAdmissions: (s?.pendingAdmissions ?? 0) + (s?.approvedAdmissions ?? 0),
          pendingAdmissions: s?.pendingAdmissions ?? 0,
          totalRevenuePaise: Number(s?.totalRevenuePaise ?? 0),
          pendingFeesPaise: Number(s?.pendingFeesPaise ?? 0),
          activeAssignments: s?.activeAssignments ?? 0,
          pendingSubmissions: s?.pendingSubmissions ?? 0,
          todayAttendance: s?.todayAttendance ?? 0
        },
        courseDistribution: coursesWithBatches.map((c) => ({
          id: c.id,
          title: c.title,
          code: c.code,
          duration: c.duration,
          feeInPaise: c.feeInPaise,
          activeStudents: c._count.enrollments,
          batchesCount: c._count.batches
        }))
      };
    });

    return res.json(payload);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to load admin overview" });
  }
});

// USER MANAGEMENT
adminRouter.get("/users", adminOnly, async (req, res) => {
  try {
    const roleFilter = typeof req.query.role === "string" ? req.query.role : undefined;
    const users = await prisma.user.findMany({
      where: roleFilter ? { roles: { some: { role: { name: roleFilter } } } } : undefined,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        accountCode: true,
        email: true,
        fullName: true,
        phone: true,
        status: true,
        mustChangePassword: true,
        lastLoginAt: true,
        createdAt: true,
        roles: { include: { role: true } },
        student: { include: { enrollments: { include: { course: true, batch: true } } } },
        teacherProfile: { include: { allocations: { include: { course: true, batch: true } } } },
        employee: { include: { department: true, designation: true } }
      }
    });
    return res.json({
      users: users.map((u) => ({
        ...u,
        roleNames: u.roles.map((r) => r.role.name)
      }))
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to fetch users" });
  }
});

const createUserSchema = z.object({
  fullName: z.string().min(2),
  email: z.string().email(),
  phone: z.string().optional(),
  password: z.string().min(6).default("Educore@123"),
  role: z.enum([
    "SUPER_ADMIN",
    "INSTITUTION_ADMIN",
    "CRM_MANAGER",
    "CRM_EXECUTIVE",
    "HR_MANAGER",
    "HR_EXECUTIVE",
    "TEACHER",
    "STUDENT",
    "FINANCE"
  ]),
  departmentName: z.string().optional(),
  designationTitle: z.string().optional(),
  qualification: z.string().optional(),
  college: z.string().optional(),
  specialization: z.string().optional(),
  salaryMonthly: z.number().int().nonnegative().optional(),
  canApproveAdmissions: z.boolean().optional(),
  requirePasswordChange: z.boolean().default(true)
});

adminRouter.post("/users", adminOnly, async (req, res) => {
  try {
    const parsed = createUserSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid user payload", details: parsed.error.flatten() });

    await ensureSystemDefaults();
    const d = parsed.data;
    const email = d.email.toLowerCase();
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) return res.status(409).json({ error: "User with this email already exists" });

    const passwordHash = await bcrypt.hash(d.password, 10);
    const roleRecord = await prisma.role.findUniqueOrThrow({ where: { name: d.role } });

    const prefix =
      d.role === "STUDENT"
        ? "STU"
        : d.role === "TEACHER"
        ? "TCH"
        : d.role.startsWith("CRM")
        ? "CRM"
        : d.role.startsWith("HR")
        ? "HRM"
        : d.role === "FINANCE"
        ? "FIN"
        : "ADM";
    const generatedCode = `${prefix}-${crypto.randomInt(10000, 99999)}`;
    const activationToken = crypto.randomBytes(20).toString("hex");

    const created = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email,
          accountCode: generatedCode,
          fullName: d.fullName,
          phone: d.phone,
          passwordHash,
          status: "ACTIVE",
          emailVerified: true,
          mustChangePassword: d.requirePasswordChange,
          activationToken
        }
      });
      await tx.userRole.create({ data: { userId: user.id, roleId: roleRecord.id } });

      if (d.role === "STUDENT") {
        await tx.student.create({
          data: {
            userId: user.id,
            studentCode: generatedCode,
            mobile: d.phone || "9999999999",
            dob: new Date("2003-01-01"),
            qualification: d.qualification || "Graduate",
            college: d.college || "GG EduCore"
          }
        });
      } else {
        const defaultDept =
          d.role === "TEACHER"
            ? "Academics"
            : d.role.startsWith("CRM")
            ? "Admissions & CRM"
            : d.role.startsWith("HR")
            ? "Human Resources"
            : "Administration & Finance";
        const defaultDesig =
          d.role === "TEACHER"
            ? "Instructor"
            : d.role.startsWith("CRM")
            ? "CRM Executive"
            : d.role.startsWith("HR")
            ? "HR Manager"
            : "System Administrator";
        const dept = await tx.department.upsert({
          where: { name: d.departmentName || defaultDept },
          update: {},
          create: { name: d.departmentName || defaultDept }
        });
        const desig = await tx.designation.upsert({
          where: { title: d.designationTitle || defaultDesig },
          update: {},
          create: { title: d.designationTitle || defaultDesig }
        });
        const emp = await tx.employee.create({
          data: {
            userId: user.id,
            employeeCode: d.role.startsWith("CRM") || d.role.startsWith("HR") ? generatedCode : `EMP-${crypto.randomInt(10000, 99999)}`,
            departmentId: dept.id,
            designationId: desig.id,
            salaryMonthly: d.salaryMonthly || 0,
            allowCrm: d.role.startsWith("CRM"),
            allowHrm: d.role.startsWith("HR"),
            allowTeacher: d.role === "TEACHER",
            allowAdmin: ADMIN_ROLES.includes(d.role),
            canApproveAdmissions: Boolean(d.canApproveAdmissions),
            createdByUserId: req.auth?.userId
          }
        });
        if (d.role === "TEACHER") {
          await tx.teacherProfile.create({
            data: {
              userId: user.id,
              employeeId: emp.id,
              teacherCode: generatedCode,
              qualification: d.qualification || "M.Tech",
              specialization: d.specialization || "Python & Full Stack",
              approvedByAdmin: true
            }
          });
        }
      }
      return user;
    });

    const portalPath = d.role.startsWith("CRM")
      ? "/portals/crm/login"
      : d.role.startsWith("HR")
      ? "/portals/hrm/login"
      : d.role === "TEACHER"
      ? "/portals/teacher/login"
      : d.role === "STUDENT"
      ? "/portals/student/login"
      : "/portals/admin/login";

    dispatchBackgroundEmail(
      buildCredentialsEmail({
        fullName: d.fullName,
        roleLabel: d.role,
        loginId: generatedCode,
        email,
        tempPassword: d.password,
        portalPath,
        activationToken
      })
    );

    await notifyUsers([created.id], {
      title: `Account Provisioned: ${d.role} (${generatedCode})`,
      message: `Created by Super Admin. Use ID ${generatedCode} or email ${email} to sign in.`,
      type: "ACCOUNT",
      link: portalPath
    });

    emitSyncEvent({
      type: d.role === "TEACHER" ? "TEACHER_UPDATED" : "USER_UPDATED",
      entity: d.role === "TEACHER" ? "teacher" : "user",
      entityId: created.id
    });

    await auditAction({
      userId: req.auth?.userId,
      action: "ADMIN_USER_CREATED",
      portal: PortalType.ADMIN,
      ipAddress: req.ip,
      metadata: { targetEmail: email, accountCode: generatedCode, role: d.role }
    });

    return res.status(201).json({
      user: { id: created.id, accountCode: generatedCode, email: created.email, fullName: created.fullName, role: d.role }
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to create user" });
  }
});

adminRouter.post("/users/:id/revoke-sessions", adminOnly, async (req, res) => {
  try {
    const userId = String(req.params.id);
    await prisma.session.updateMany({ where: { userId }, data: { revoked: true } });
    invalidateAuthCache(userId);
    void auditAction({
      userId: req.auth?.userId,
      action: "ADMIN_SESSIONS_REVOKED",
      portal: PortalType.ADMIN,
      ipAddress: req.ip,
      metadata: { targetUserId: userId }
    });
    return res.json({ ok: true, message: "All active sessions revoked." });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to revoke sessions" });
  }
});

adminRouter.get("/users/:id/logins", adminOnly, async (req, res) => {
  try {
    const userId = String(req.params.id);
    const logs = await prisma.auditLog.findMany({
      where: { userId, action: { in: ["LOGIN_SUCCESS", "LOGIN_FAILED_BAD_PASSWORD", "LOGOUT", "PASSWORD_CHANGED"] } },
      orderBy: { createdAt: "desc" },
      take: 30
    });
    return res.json({ logs });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to load login activity" });
  }
});

adminRouter.patch("/employees/:id/permissions", adminOnly, async (req, res) => {
  try {
    const parsed = z
      .object({
        canApproveAdmissions: z.boolean().optional(),
        allowCrm: z.boolean().optional(),
        allowHrm: z.boolean().optional(),
        allowTeacher: z.boolean().optional(),
        allowAdmin: z.boolean().optional()
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid permissions payload" });

    const emp = await prisma.employee.update({
      where: { id: String(req.params.id) },
      data: parsed.data
    });
    await auditAction({
      userId: req.auth?.userId,
      action: "ADMIN_EMPLOYEE_PERMISSIONS_UPDATED",
      portal: PortalType.ADMIN,
      ipAddress: req.ip,
      metadata: { employeeId: emp.id, ...parsed.data }
    });
    return res.json({ employee: emp });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to update permissions" });
  }
});

adminRouter.patch("/users/:id/status", adminOnly, async (req, res) => {
  try {
    const parsed = z.object({
      status: z.enum(["ACTIVE", "SUSPENDED", "DEACTIVATED", "PENDING"]).optional(),
      resetPassword: z.string().min(6).optional()
    }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid update payload" });

    const data: Record<string, any> = {};
    if (parsed.data.status) data.status = parsed.data.status as AccountStatus;
    if (parsed.data.resetPassword) data.passwordHash = await bcrypt.hash(parsed.data.resetPassword, 10);

    const targetId = String(req.params.id);
    const updated = await prisma.user.update({
      where: { id: targetId },
      data
    });
    invalidateAuthCache(targetId);
    if (parsed.data.status && parsed.data.status !== "ACTIVE") {
      await prisma.session.updateMany({ where: { userId: targetId }, data: { revoked: true } });
    }
    emitSyncEvent({ type: "USER_UPDATED", entity: "user", entityId: targetId });
    emitSyncEvent({ type: "TEACHER_UPDATED", entity: "teacher", entityId: targetId });
    void auditAction({
      userId: req.auth?.userId,
      action: "USER_STATUS_OR_PASSWORD_UPDATED",
      portal: PortalType.ADMIN,
      ipAddress: req.ip,
      metadata: { targetUserId: req.params.id, status: parsed.data.status }
    });

    return res.json({ user: { id: updated.id, email: updated.email, status: updated.status } });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to update user" });
  }
});

// Timetable & Exam endpoints (Course / Batch / Transfer routes moved cleanly into adminAcademic.ts)
adminRouter.post("/batches/:batchId/timetable", adminOnly, async (req, res) => {
  try {
    const parsed = z.object({
      dayOfWeek: z.string().min(2),
      startTime: z.string().min(2),
      endTime: z.string().min(2),
      topic: z.string().min(2),
      mode: z.string().default("ONLINE"),
      meetingUrl: z.string().optional(),
      teacherName: z.string().optional()
    }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid timetable slot payload" });

    const slot = await prisma.timetableSlot.create({
      data: {
        batchId: String(req.params.batchId),
        dayOfWeek: parsed.data.dayOfWeek,
        startTime: parsed.data.startTime,
        endTime: parsed.data.endTime,
        topic: parsed.data.topic,
        mode: parsed.data.mode,
        meetingUrl: parsed.data.meetingUrl || null,
        teacherName: parsed.data.teacherName || null
      }
    });
    return res.status(201).json({ slot });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to create timetable slot" });
  }
});

adminRouter.delete("/timetable/:id", adminOnly, async (req, res) => {
  try {
    await prisma.timetableSlot.delete({ where: { id: String(req.params.id) } });
    return res.json({ ok: true });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to delete slot" });
  }
});

adminRouter.get("/exams", adminOnly, async (_req, res) => {
  try {
    const exams = await prisma.exam.findMany({
      orderBy: { examDate: "desc" },
      include: { course: true, batch: true, results: { include: { student: { include: { user: { select: { fullName: true } } } } } } }
    });
    return res.json({ exams });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to load exams" });
  }
});

// Change enrollment status (activate, suspend, cancel)
adminRouter.patch("/enrollments/:id/status", adminOnly, async (req, res) => {
  try {
    const parsed = z.object({ status: z.enum(["PENDING", "ACTIVE", "SUSPENDED", "COMPLETED", "CANCELLED"]) }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid enrollment status" });
    const updated = await prisma.enrollment.update({
      where: { id: String(req.params.id) },
      data: { status: parsed.data.status as EnrollmentStatus }
    });
    return res.json({ enrollment: updated });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to update enrollment status" });
  }
});

// TEACHER COURSE & BATCH ALLOCATION + APPROVAL
adminRouter.get("/teacher-allocations", adminOnly, async (_req, res) => {
  try {
    const [teachers, allocations] = await Promise.all([
      prisma.teacherProfile.findMany({
        include: {
          user: { select: { id: true, fullName: true, email: true, status: true } },
          allocations: { include: { course: true, batch: true } }
        }
      }),
      prisma.teacherAllocation.findMany({
        orderBy: { createdAt: "desc" },
        include: {
          teacher: { include: { user: { select: { fullName: true, email: true } } } },
          course: true,
          batch: true
        }
      })
    ]);
    return res.json({ teachers, allocations });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to load teacher allocations" });
  }
});

adminRouter.post("/teacher-allocations", adminOnly, async (req, res) => {
  try {
    const parsed = z.object({
      teacherId: z.string().uuid(),
      batchId: z.string().uuid(),
      subjectModule: z.string().optional(),
      designation: z.enum(["PRIMARY", "ASSISTANT"]).default("PRIMARY"),
      startDate: z.string().optional(),
      endDate: z.string().optional(),
      timetableNote: z.string().optional(),
      approved: z.boolean().default(true)
    }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "teacherId and batchId required" });

    const d = parsed.data;
    const [teacher, batch] = await Promise.all([
      prisma.teacherProfile.findUnique({ where: { id: d.teacherId }, include: { user: true } }),
      prisma.batch.findUnique({ where: { id: d.batchId }, include: { course: true } })
    ]);
    if (!teacher || !batch) return res.status(404).json({ error: "Teacher or batch not found" });
    if (teacher.user.status !== "ACTIVE" || teacher.user.deletedAt) {
      return res.status(400).json({ error: "Only active teacher accounts can be assigned to batches." });
    }

    const allocation = await prisma.teacherAllocation.upsert({
      where: { teacherId_batchId: { teacherId: teacher.id, batchId: batch.id } },
      update: {
        approved: d.approved,
        approvedByUserId: req.auth?.userId,
        courseId: batch.courseId,
        subjectModule: d.subjectModule || undefined,
        designation: d.designation,
        ...(d.startDate ? { startDate: new Date(d.startDate) } : {}),
        ...(d.endDate ? { endDate: new Date(d.endDate) } : {}),
        ...(d.timetableNote ? { timetableNote: d.timetableNote } : {})
      },
      create: {
        teacherId: teacher.id,
        courseId: batch.courseId,
        batchId: batch.id,
        subjectModule: d.subjectModule || batch.course.title,
        designation: d.designation,
        startDate: d.startDate ? new Date(d.startDate) : batch.startDate,
        endDate: d.endDate ? new Date(d.endDate) : batch.endDate,
        timetableNote: d.timetableNote || batch.schedule,
        approved: d.approved,
        approvedByUserId: d.approved ? req.auth?.userId : null
      },
      include: { course: true, batch: true }
    });

    if (d.approved) {
      await prisma.teacherProfile.update({
        where: { id: teacher.id },
        data: { approvedByAdmin: true }
      });
      await prisma.user.update({ where: { id: teacher.userId }, data: { status: "ACTIVE", emailVerified: true } });

      if (d.timetableNote) {
        await prisma.timetableSlot.create({
          data: {
            batchId: batch.id,
            dayOfWeek: "Mon–Fri",
            startTime: "09:00 AM",
            endTime: "11:00 AM",
            topic: d.subjectModule || batch.course.title,
            mode: batch.mode,
            teacherName: teacher.user.fullName
          }
        });
      }

      await notifyUsers([teacher.userId], {
        title: `Batch Allocated: ${batch.course.title} (${batch.name})`,
        message: `Assigned as ${d.designation} Instructor (${d.subjectModule || batch.course.title}). Schedule: ${d.timetableNote || batch.schedule}`,
        type: "ALLOCATION",
        link: "/portals/teacher/dashboard"
      });
      dispatchBackgroundEmail({
        to: teacher.user.email,
        subject: `[GG Educore] Batch Allocation Approved: ${batch.course.title} — ${batch.name}`,
        text: `Hi ${teacher.user.fullName},\n\nAcademic Admin assigned you as ${d.designation} teacher for ${batch.course.title} (${batch.name}).\nModule: ${d.subjectModule || batch.course.title}\nSchedule: ${d.timetableNote || batch.schedule}\n\nSign in at: https://gg-educore.web.app/portals/teacher/login`
      });
    }

    emitSyncEvent({ type: "TEACHER_UPDATED", entity: "teacher", entityId: teacher.userId });
    emitSyncEvent({ type: "BATCH_UPDATED", entity: "batch", entityId: batch.id });

    await auditAction({
      userId: req.auth?.userId,
      action: "TEACHER_BATCH_ALLOCATED",
      portal: PortalType.ADMIN,
      ipAddress: req.ip,
      metadata: { teacherId: teacher.id, batchId: batch.id, approved: parsed.data.approved }
    });

    return res.status(201).json({ allocation });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to assign teacher" });
  }
});

adminRouter.patch("/teacher-allocations/:id/approve", adminOnly, async (req, res) => {
  try {
    const alloc = await prisma.teacherAllocation.update({
      where: { id: String(req.params.id) },
      data: { approved: true, approvedByUserId: req.auth?.userId },
      include: { teacher: true, course: true, batch: true }
    });
    await prisma.teacherProfile.update({
      where: { id: alloc.teacherId },
      data: { approvedByAdmin: true }
    });
    await prisma.user.update({ where: { id: alloc.teacher.userId }, data: { status: "ACTIVE", emailVerified: true } });
    await notifyUsers([alloc.teacher.userId], {
      title: `Batch Approved: ${alloc.batch.name}`,
      message: `Your allocation for ${alloc.course.title} (${alloc.batch.name}) is now approved.`,
      type: "ALLOCATION"
    });
    return res.json({ allocation: alloc });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Approval failed" });
  }
});

// ADMISSIONS APPROVAL
adminRouter.get("/admissions", adminOnly, async (_req, res) => {
  try {
    const admissions = await prisma.admission.findMany({
      orderBy: { createdAt: "desc" },
      include: { course: true, batch: true, lead: true }
    });
    return res.json({ admissions });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to fetch admissions" });
  }
});

adminRouter.post("/admissions/:id/approve", adminOnly, async (req, res) => {
  try {
    const batchOverride = typeof req.body?.batchId === "string" ? req.body.batchId : undefined;
    const defaultPassword = typeof req.body?.tempPassword === "string" && req.body.tempPassword.length >= 6
      ? req.body.tempPassword
      : "Student@123";

    const admission = await prisma.admission.findUnique({
      where: { id: String(req.params.id) },
      include: { course: true, batch: true }
    });
    if (!admission) return res.status(404).json({ error: "Admission not found" });
    if (admission.status === "APPROVED") {
      return res.status(409).json({ error: "Admission already approved" });
    }
    if (!admission.course.isActive || admission.course.archivedAt || admission.course.deletedAt) {
      return res.status(400).json({ error: "Course is inactive or archived and cannot accept new admissions." });
    }

    await ensureSystemDefaults();
    const studentRole = await prisma.role.findUniqueOrThrow({ where: { name: "STUDENT" } });
    const passwordHash = await bcrypt.hash(defaultPassword, 10);
    const newStudentCode = `STU-${crypto.randomInt(100000, 999999)}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
    const activationToken = crypto.randomBytes(20).toString("hex");

    // Provision student identity outside the critical batch-capacity row lock to minimize lock duration
    let user = await prisma.user.findUnique({ where: { email: admission.email.toLowerCase() } });
    if (!user) {
      user = await prisma.user.create({
        data: {
          email: admission.email.toLowerCase(),
          accountCode: newStudentCode,
          fullName: admission.fullName,
          phone: admission.mobile,
          passwordHash,
          status: "ACTIVE",
          emailVerified: true,
          mustChangePassword: true,
          activationToken
        }
      });
    } else if (user.status !== "ACTIVE" || !user.emailVerified) {
      user = await prisma.user.update({
        where: { id: user.id },
        data: { status: "ACTIVE", emailVerified: true }
      });
    }

    await prisma.userRole.upsert({
      where: { userId_roleId: { userId: user.id, roleId: studentRole.id } },
      update: {},
      create: { userId: user.id, roleId: studentRole.id }
    });

    const student = await prisma.student.upsert({
      where: { userId: user.id },
      update: { mobile: admission.mobile, qualification: admission.qualification, college: admission.college },
      create: {
        userId: user.id,
        studentCode: newStudentCode,
        mobile: admission.mobile,
        dob: admission.dob,
        qualification: admission.qualification,
        college: admission.college
      }
    });

    if (!user.accountCode && student.studentCode) {
      user = await prisma.user.update({ where: { id: user.id }, data: { accountCode: student.studentCode } });
    }

    const result = await prisma.$transaction(
      async (tx) => {
        const alloc = await allocateBatchForCourse(tx, {
          courseId: admission.courseId,
          preferredBatchId: batchOverride || admission.batchId,
          allowAutoOverflow: true
        });
        const targetBatchId = alloc.batch.id;

        const enrollment = await tx.enrollment.upsert({
          where: { studentId_courseId: { studentId: student.id, courseId: admission.courseId } },
          update: { batchId: targetBatchId, status: "ACTIVE", agreedFeeInPaise: admission.feeInPaise },
          create: {
            studentId: student.id,
            courseId: admission.courseId,
            batchId: targetBatchId,
            agreedFeeInPaise: admission.feeInPaise,
            status: "ACTIVE"
          }
        });

        await Promise.all([
          admission.paidInPaise > 0
            ? tx.payment.create({
                data: {
                  enrollmentId: enrollment.id,
                  razorpayOrderId: `adm_${crypto.randomBytes(6).toString("hex")}`,
                  idempotencyKey: `adm_idem_${admission.id}`,
                  amountInPaise: admission.paidInPaise,
                  status: "SUCCESS"
                }
              })
            : Promise.resolve(null),
          tx.admission.update({
            where: { id: admission.id },
            data: {
              status: "APPROVED",
              batchId: targetBatchId,
              approvedByUserId: req.auth?.userId,
              createdStudentId: student.id
            }
          }),
          admission.leadId
            ? tx.crmLead.update({
                where: { id: admission.leadId },
                data: { stage: "ADMITTED", preferredBatchId: targetBatchId }
              })
            : Promise.resolve(null)
        ]);

        await syncBatchCapacityStatus(tx, targetBatchId, {
          autoCreateNextWhenFull: true,
          knownEnrolledAfterInsert: alloc.batch._count.enrollments + 1,
          knownCapacity: alloc.batch.capacity,
          knownStatus: alloc.batch.status
        });

        return { user, student, enrollment, updatedAdm: { id: admission.id, status: "APPROVED", batchId: targetBatchId }, targetBatchId };
      },
      { maxWait: 30000, timeout: 45000 }
    );

    const targetBatchId = result.targetBatchId;

    // Distribute active assignments of that batch to the newly admitted student
    if (targetBatchId) {
      const targets = await prisma.assignmentTarget.findMany({
        where: { batchId: targetBatchId, assignment: { status: "PUBLISHED" } }
      });
      for (const t of targets) {
        await distributePublishedAssignment(t.assignmentId, [targetBatchId]);
      }

      // Notify assigned teachers of this batch
      const allocs = await prisma.teacherAllocation.findMany({
        where: { batchId: targetBatchId, approved: true },
        include: { teacher: true }
      });
      await notifyUsers(
        allocs.map((a) => a.teacher.userId),
        {
          title: `New Student Enrolled: ${admission.fullName}`,
          message: `${admission.fullName} joined ${admission.course.title}.`,
          type: "ENROLLMENT"
        }
      );
    }

    emitSyncEvent({ type: "ADMISSION_UPDATED", entity: "admission", entityId: admission.id });
    emitSyncEvent({ type: "STUDENT_ENROLLED", entity: "student", entityId: result.student.id });
    emitSyncEvent({ type: "BATCH_UPDATED", entity: "batch", entityId: targetBatchId });

    await notifyUsers([result.user.id], {
      title: `Admission Approved — Welcome to GG EduCore!`,
      message: `Student ID: ${result.student.studentCode}. Course: ${admission.course.title}. Temporary password: ${defaultPassword}`,
      type: "ADMISSION",
      link: "/portals/student/dashboard"
    });

    dispatchBackgroundEmail(
      buildCredentialsEmail({
        fullName: admission.fullName,
        roleLabel: `Student (${admission.course.title})`,
        loginId: result.student.studentCode || result.user.email,
        email: result.user.email,
        tempPassword: defaultPassword,
        portalPath: "/portals/student/login",
        activationToken
      })
    );

    await auditAction({
      userId: req.auth?.userId,
      action: "ADMISSION_APPROVED",
      portal: PortalType.ADMIN,
      ipAddress: req.ip,
      metadata: { admissionId: admission.id, studentId: result.student.id, email: admission.email }
    });

    return res.json({
      ok: true,
      admission: result.updatedAdm,
      student: { id: result.student.id, studentCode: result.student.studentCode, email: result.user.email }
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to approve admission" });
  }
});

// ADMIN ASSIGNMENT MONITORING DASHBOARD
adminRouter.get("/assignments", adminOnly, async (req, res) => {
  try {
    const courseId = typeof req.query.courseId === "string" ? req.query.courseId : undefined;
    const batchId = typeof req.query.batchId === "string" ? req.query.batchId : undefined;
    const teacherId = typeof req.query.teacherId === "string" ? req.query.teacherId : undefined;

    const assignments = await prisma.assignment.findMany({
      where: {
        ...(courseId ? { courseId } : {}),
        ...(teacherId ? { teacherId } : {}),
        ...(batchId ? { targets: { some: { batchId } } } : {})
      },
      orderBy: { createdAt: "desc" },
      include: {
        course: true,
        teacher: { include: { user: { select: { fullName: true, email: true } } } },
        targets: { include: { batch: true } },
        submissions: {
          include: {
            student: { include: { user: { select: { id: true, fullName: true, email: true } } } },
            enrollment: { include: { batch: true } }
          }
        }
      }
    });

    const now = new Date();
    const formatted = assignments.map((a) => {
      const subs = a.submissions.map((s) => {
        const computedStatus =
          (s.status === "NEW" || s.status === "PENDING") && a.dueDate < now ? "OVERDUE" : s.status;
        return {
          id: s.id,
          studentId: s.studentId,
          studentCode: s.student.studentCode,
          studentName: s.student.user.fullName,
          studentEmail: s.student.user.email,
          batchName: s.enrollment.batch?.name || "Unassigned",
          status: computedStatus,
          submittedAt: s.submittedAt,
          submittedFileName: s.submittedFileName,
          submissionText: s.submissionText,
          marks: s.marks,
          feedback: s.feedback,
          evaluatedAt: s.evaluatedAt
        };
      });

      return {
        id: a.id,
        title: a.title,
        courseTitle: a.course.title,
        courseId: a.courseId,
        teacherName: a.teacher.user.fullName,
        teacherEmail: a.teacher.user.email,
        batches: a.targets.map((t) => ({ id: t.batchId, name: t.batch.name })),
        dueDate: a.dueDate,
        totalMarks: a.totalMarks,
        status: a.status,
        publishedAt: a.publishedAt,
        counts: {
          totalStudents: subs.length,
          submitted: subs.filter((s) => ["SUBMITTED", "LATE", "EVALUATED"].includes(s.status)).length,
          pending: subs.filter((s) => ["NEW", "PENDING", "RESUBMISSION_REQUIRED"].includes(s.status)).length,
          overdue: subs.filter((s) => s.status === "OVERDUE").length,
          evaluated: subs.filter((s) => s.status === "EVALUATED").length
        },
        submissions: subs
      };
    });

    return res.json({ assignments: formatted });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to load assignments overview" });
  }
});

// FINANCE & PAYMENTS
adminRouter.get("/finance", async (_req, res) => {
  try {
    const payments = await prisma.payment.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        enrollment: {
          include: {
            course: true,
            batch: true,
            student: { include: { user: { select: { fullName: true, email: true } } } }
          }
        }
      }
    });
    return res.json({ payments });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to load finance records" });
  }
});

// REPORTS EXPORT (CSV)
adminRouter.get("/reports/export", adminOnly, async (req, res) => {
  try {
    const type = typeof req.query.type === "string" ? req.query.type : "assignments";
    let csv = "";

    if (type === "assignments") {
      const rows = await prisma.assignmentSubmission.findMany({
        include: {
          assignment: { include: { course: true, teacher: { include: { user: true } } } },
          student: { include: { user: true } },
          enrollment: { include: { batch: true } }
        },
        orderBy: { createdAt: "desc" }
      });
      csv = "Assignment,Course,Batch,Teacher,Student,Email,Status,Marks,TotalMarks,Feedback,SubmittedAt\n";
      for (const r of rows) {
        const line = [
          r.assignment.title,
          r.assignment.course.title,
          r.enrollment.batch?.name || "",
          r.assignment.teacher.user.fullName,
          r.student.user.fullName,
          r.student.user.email,
          r.status,
          r.marks ?? "",
          r.assignment.totalMarks,
          (r.feedback || "").replace(/"/g, "'"),
          r.submittedAt?.toISOString() || ""
        ]
          .map((v) => `"${String(v).replace(/"/g, '""')}"`)
          .join(",");
        csv += line + "\n";
      }
    } else {
      const enrollments = await prisma.enrollment.findMany({
        include: { course: true, batch: true, student: { include: { user: true } } }
      });
      csv = "Student,Email,Course,Batch,Status,EnrolledAt\n";
      for (const e of enrollments) {
        csv += [e.student.user.fullName, e.student.user.email, e.course.title, e.batch?.name || "", e.status, e.createdAt.toISOString()]
          .map((v) => `"${String(v).replace(/"/g, '""')}"`)
          .join(",") + "\n";
      }
    }

    res.setHeader("Content-Type", "text/csv");
    res.setHeader("Content-Disposition", `attachment; filename="gg-educore-${type}-report.csv"`);
    return res.send(csv);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to export report" });
  }
});

adminRouter.get("/audit-logs", adminOnly, async (_req, res) => {
  try {
    const logs = await prisma.auditLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
      include: { user: { select: { email: true, fullName: true } } }
    });
    return res.json({ logs });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to fetch audit logs" });
  }
});

// PAYROLLS GOVERNANCE (WHO IS PAYING -> TO WHOM -> HOW MUCH)
adminRouter.get("/payrolls", async (_req, res) => {
  try {
    const [payrolls, employees] = await Promise.all([
      prisma.payrollRecord.findMany({
        orderBy: [{ monthLabel: "desc" }, { createdAt: "desc" }],
        include: {
          employee: {
            include: {
              user: { select: { fullName: true, email: true, status: true } },
              department: true,
              designation: true,
              teacherProfile: { select: { teacherCode: true } }
            }
          }
        }
      }),
      prisma.employee.findMany({
        orderBy: { createdAt: "desc" },
        include: {
          user: { select: { id: true, fullName: true, email: true, status: true } },
          department: true,
          designation: true,
          teacherProfile: { select: { teacherCode: true } }
        }
      })
    ]);

    const totalPaidInr = payrolls
      .filter((p) => p.status === "PAID")
      .reduce((acc, p) => acc + p.netPay, 0);
    const totalPendingInr = payrolls
      .filter((p) => p.status !== "PAID")
      .reduce((acc, p) => acc + p.netPay, 0);
    const monthlyCommitmentInr = employees
      .filter((e) => e.user.status === "ACTIVE")
      .reduce((acc, e) => acc + e.salaryMonthly, 0);

    return res.json({
      summary: {
        totalPaidInr,
        totalPendingInr,
        monthlyCommitmentInr,
        paidCount: payrolls.filter((p) => p.status === "PAID").length,
        pendingCount: payrolls.filter((p) => p.status !== "PAID").length,
        totalEmployees: employees.length
      },
      payrolls: payrolls.map((p) => ({
        id: p.id,
        paidBy: "GG EduCore (Super Admin / Payroll)",
        employeeId: p.employeeId,
        recipientName: p.employee.user.fullName,
        recipientEmail: p.employee.user.email,
        recipientCode: p.employee.teacherProfile?.teacherCode || p.employee.employeeCode,
        department: p.employee.department.name,
        designation: p.employee.designation.title,
        bankAccountMasked: p.employee.bankAccountMasked,
        ifscCode: p.employee.ifscCode,
        monthLabel: p.monthLabel,
        basicSalary: p.basicSalary,
        allowances: p.allowances,
        deductions: p.deductions,
        bonus: p.bonus,
        netPay: p.netPay,
        status: p.status,
        paidAt: p.paidAt,
        createdAt: p.createdAt
      })),
      employees: employees.map((e) => ({
        id: e.id,
        fullName: e.user.fullName,
        email: e.user.email,
        status: e.user.status,
        code: e.teacherProfile?.teacherCode || e.employeeCode,
        department: e.department.name,
        designation: e.designation.title,
        salaryMonthly: e.salaryMonthly,
        bankAccountMasked: e.bankAccountMasked
      }))
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to load admin payrolls" });
  }
});

adminRouter.post("/payrolls/pay", adminOnly, async (req, res) => {
  try {
    const parsed = z
      .object({
        employeeId: z.string().uuid(),
        monthLabel: z.string().min(4),
        allowances: z.number().int().nonnegative().default(0),
        deductions: z.number().int().nonnegative().default(0),
        bonus: z.number().int().nonnegative().default(0),
        markPaid: z.boolean().default(true)
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid payroll disbursement payload" });

    const d = parsed.data;
    const emp = await prisma.employee.findUnique({
      where: { id: d.employeeId },
      include: { user: true }
    });
    if (!emp) return res.status(404).json({ error: "Employee not found" });

    const netPay = Math.max(0, emp.salaryMonthly + d.allowances + d.bonus - d.deductions);
    const payroll = await prisma.payrollRecord.upsert({
      where: { employeeId_monthLabel: { employeeId: emp.id, monthLabel: d.monthLabel } },
      update: {
        basicSalary: emp.salaryMonthly,
        allowances: d.allowances,
        deductions: d.deductions,
        bonus: d.bonus,
        netPay,
        status: d.markPaid ? "PAID" : "PENDING",
        paidAt: d.markPaid ? new Date() : null
      },
      create: {
        employeeId: emp.id,
        monthLabel: d.monthLabel,
        basicSalary: emp.salaryMonthly,
        allowances: d.allowances,
        deductions: d.deductions,
        bonus: d.bonus,
        netPay,
        status: d.markPaid ? "PAID" : "PENDING",
        paidAt: d.markPaid ? new Date() : null
      }
    });

    await notifyUsers([emp.userId], {
      title: d.markPaid ? `Salary Credited (${d.monthLabel})` : `Payroll Generated (${d.monthLabel})`,
      message: `GG EduCore ${d.markPaid ? "paid" : "scheduled"} ₹${netPay.toLocaleString("en-IN")} for ${d.monthLabel}.`,
      type: "PAYROLL"
    });

    await auditAction({
      userId: req.auth?.userId,
      action: d.markPaid ? "ADMIN_PAYROLL_PAID" : "ADMIN_PAYROLL_SCHEDULED",
      portal: PortalType.ADMIN,
      ipAddress: req.ip,
      metadata: { employeeId: emp.id, recipientEmail: emp.user.email, monthLabel: d.monthLabel, netPay }
    });

    return res.status(201).json({ payroll });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to process payroll" });
  }
});
