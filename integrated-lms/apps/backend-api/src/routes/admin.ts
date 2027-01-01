import { Router } from "express";
import { AccountStatus, EnrollmentStatus, PortalType } from "@prisma/client";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { auditAction, distributePublishedAssignment, ensureSystemDefaults, notifyUsers } from "../lib/notify";
import { buildCredentialsEmail, dispatchBackgroundEmail } from "../lib/mailer";
import { generateMonthlyBatches, previewMonthlyBatches } from "../lib/monthlyBatch";
import { ADMIN_ROLES, requireAuth, requireRole, invalidateAuthCache } from "../middleware/auth";

export const adminRouter = Router();

adminRouter.use(requireAuth, requireRole(...ADMIN_ROLES, "FINANCE"));

const adminOnly = requireRole(...ADMIN_ROLES);

adminRouter.get("/overview", async (_req, res) => {
  try {
    void ensureSystemDefaults();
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
          (SELECT COUNT(*)::int FROM "Course" WHERE "isActive" = true) AS "totalCourses",
          (SELECT COUNT(*)::int FROM "Batch" WHERE "status" = 'ACTIVE') AS "activeBatches",
          (SELECT COUNT(*)::int FROM "Batch" WHERE "status" = 'UPCOMING') AS "upcomingBatches",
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

    return res.json({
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
    });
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

// COURSE MANAGEMENT
adminRouter.get("/courses", async (_req, res) => {
  try {
    const courses = await prisma.course.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        batches: {
          include: {
            teacherAllocations: { include: { teacher: { include: { user: { select: { fullName: true, email: true } } } } } },
            enrollments: { where: { status: "ACTIVE" } }
          }
        },
        enrollments: { where: { status: "ACTIVE" } }
      }
    });
    return res.json({ courses });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to list courses" });
  }
});

adminRouter.post("/courses", adminOnly, async (req, res) => {
  try {
    const parsed = z.object({
      title: z.string().min(2),
      code: z.string().min(2).max(24).optional(),
      description: z.string().optional(),
      duration: z.string().min(2),
      durationMonths: z.number().int().min(1).max(48).default(3),
      enableMonthlyIntake: z.boolean().default(false),
      intakeCapacity: z.number().int().positive().default(50),
      defaultSchedule: z.string().default("Morning · 9:00 AM – 11:00 AM"),
      defaultMode: z.enum(["ONLINE", "OFFLINE", "HYBRID"]).default("ONLINE"),
      feeInRupees: z.number().int().nonnegative(),
      syllabus: z.any().optional()
    }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid course payload" });

    const d = parsed.data;
    const slugBase = d.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
    const slug = `${slugBase}-${crypto.randomBytes(2).toString("hex")}`;
    const course = await prisma.course.create({
      data: {
        title: d.title,
        code: d.code || `${slugBase.slice(0, 4).toUpperCase()}-${crypto.randomInt(100, 999)}`,
        slug,
        description: d.description,
        duration: d.duration,
        durationMonths: d.durationMonths,
        enableMonthlyIntake: d.enableMonthlyIntake,
        intakeCapacity: d.intakeCapacity,
        defaultSchedule: d.defaultSchedule,
        defaultMode: d.defaultMode,
        feeInPaise: d.feeInRupees * 100,
        syllabus: d.syllabus || undefined
      }
    });
    await auditAction({
      userId: req.auth?.userId,
      action: "COURSE_CREATED",
      portal: PortalType.ADMIN,
      ipAddress: req.ip,
      metadata: { courseId: course.id, title: course.title, enableMonthlyIntake: course.enableMonthlyIntake }
    });
    return res.status(201).json({ course });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to create course" });
  }
});

adminRouter.patch("/courses/:id", adminOnly, async (req, res) => {
  try {
    const parsed = z.object({
      title: z.string().min(2).optional(),
      duration: z.string().optional(),
      durationMonths: z.number().int().min(1).max(48).optional(),
      enableMonthlyIntake: z.boolean().optional(),
      intakeCapacity: z.number().int().positive().optional(),
      defaultSchedule: z.string().optional(),
      defaultMode: z.enum(["ONLINE", "OFFLINE", "HYBRID"]).optional(),
      feeInRupees: z.number().int().nonnegative().optional(),
      isActive: z.boolean().optional(),
      description: z.string().optional(),
      syllabus: z.any().optional()
    }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid update payload" });

    const d = parsed.data;
    const course = await prisma.course.update({
      where: { id: String(req.params.id) },
      data: {
        ...(d.title ? { title: d.title } : {}),
        ...(d.duration ? { duration: d.duration } : {}),
        ...(d.durationMonths !== undefined ? { durationMonths: d.durationMonths } : {}),
        ...(d.enableMonthlyIntake !== undefined ? { enableMonthlyIntake: d.enableMonthlyIntake } : {}),
        ...(d.intakeCapacity !== undefined ? { intakeCapacity: d.intakeCapacity } : {}),
        ...(d.defaultSchedule ? { defaultSchedule: d.defaultSchedule } : {}),
        ...(d.defaultMode ? { defaultMode: d.defaultMode } : {}),
        ...(d.feeInRupees !== undefined ? { feeInPaise: d.feeInRupees * 100 } : {}),
        ...(d.isActive !== undefined ? { isActive: d.isActive } : {}),
        ...(d.description !== undefined ? { description: d.description } : {}),
        ...(d.syllabus !== undefined ? { syllabus: d.syllabus } : {})
      }
    });
    return res.json({ course });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to update course" });
  }
});

// BATCH MANAGEMENT & MONTHLY 5TH INTAKE AUTOMATION
adminRouter.get("/batches/monthly-preview", adminOnly, async (req, res) => {
  try {
    const month = typeof req.query.month === "string" ? req.query.month : undefined;
    const day = req.query.day ? Number(req.query.day) : undefined;
    const preview = await previewMonthlyBatches(month, day);
    return res.json(preview);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to preview monthly batches" });
  }
});

adminRouter.post("/batches/generate-monthly", adminOnly, async (req, res) => {
  try {
    const parsed = z.object({
      monthLabel: z.string().optional(),
      dayOverride: z.number().int().min(1).max(28).optional(),
      exceptionNote: z.string().optional()
    }).safeParse(req.body || {});
    if (!parsed.success) return res.status(400).json({ error: "Invalid generation parameters" });

    const result = await generateMonthlyBatches({
      monthLabel: parsed.data.monthLabel,
      dayOverride: parsed.data.dayOverride,
      exceptionNote: parsed.data.exceptionNote,
      actorUserId: req.auth?.userId
    });
    return res.status(201).json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to generate monthly batches" });
  }
});

adminRouter.get("/batches", async (_req, res) => {
  try {
    const batches = await prisma.batch.findMany({
      orderBy: { startDate: "desc" },
      include: {
        course: true,
        timetableSlots: { orderBy: { createdAt: "asc" } },
        teacherAllocations: {
          include: { teacher: { include: { user: { select: { id: true, fullName: true, email: true } } } } }
        },
        enrollments: {
          include: {
            student: { include: { user: { select: { id: true, fullName: true, email: true, status: true } } } }
          }
        }
      }
    });
    return res.json({ batches });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to load batches" });
  }
});

adminRouter.patch("/batches/:id", adminOnly, async (req, res) => {
  try {
    const parsed = z.object({
      name: z.string().min(2).optional(),
      schedule: z.string().optional(),
      mode: z.enum(["ONLINE", "OFFLINE", "HYBRID"]).optional(),
      capacity: z.number().int().positive().optional(),
      startDate: z.string().optional(),
      endDate: z.string().optional(),
      status: z.enum(["UPCOMING", "ACTIVE", "PAUSED", "CANCELLED", "COMPLETED"]).optional(),
      isPaused: z.boolean().optional(),
      exceptionNote: z.string().optional()
    }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid batch update payload" });

    const d = parsed.data;
    const batch = await prisma.batch.update({
      where: { id: String(req.params.id) },
      data: {
        ...(d.name ? { name: d.name } : {}),
        ...(d.schedule ? { schedule: d.schedule } : {}),
        ...(d.mode ? { mode: d.mode } : {}),
        ...(d.capacity !== undefined ? { capacity: d.capacity } : {}),
        ...(d.startDate ? { startDate: new Date(d.startDate) } : {}),
        ...(d.endDate ? { endDate: new Date(d.endDate) } : {}),
        ...(d.status ? { status: d.status } : {}),
        ...(d.isPaused !== undefined ? { isPaused: d.isPaused } : {}),
        ...(d.exceptionNote !== undefined ? { exceptionNote: d.exceptionNote } : {})
      },
      include: {
        course: true,
        enrollments: { where: { status: "ACTIVE" }, include: { student: true } },
        teacherAllocations: { include: { teacher: true } }
      }
    });

    const recipientUserIds = [
      ...batch.enrollments.map((e) => e.student.userId),
      ...batch.teacherAllocations.map((ta) => ta.teacher.userId)
    ];
    await notifyUsers(recipientUserIds, {
      title: `Batch Schedule / Status Updated: ${batch.name}`,
      message: `${batch.course.title} (${batch.name}) is now ${batch.status} · Schedule: ${batch.schedule}`,
      type: "BATCH"
    });

    await auditAction({
      userId: req.auth?.userId,
      action: "BATCH_UPDATED",
      portal: PortalType.ADMIN,
      ipAddress: req.ip,
      metadata: { batchId: batch.id, status: batch.status }
    });

    return res.json({ batch });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to update batch" });
  }
});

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

adminRouter.post("/batches", adminOnly, async (req, res) => {
  try {
    const parsed = z.object({
      courseId: z.string().uuid(),
      name: z.string().min(2),
      schedule: z.string().optional(),
      capacity: z.number().int().positive().default(50),
      startDate: z.string().optional(),
      endDate: z.string().optional()
    }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid batch payload" });

    const d = parsed.data;
    const batch = await prisma.batch.create({
      data: {
        courseId: d.courseId,
        name: d.name,
        code: `BAT-${crypto.randomInt(1000, 9999)}`,
        schedule: d.schedule || "Morning · 9:00 AM – 11:00 AM",
        capacity: d.capacity,
        ...(d.startDate ? { startDate: new Date(d.startDate) } : {}),
        ...(d.endDate ? { endDate: new Date(d.endDate) } : {})
      },
      include: { course: true }
    });
    await auditAction({
      userId: req.auth?.userId,
      action: "BATCH_CREATED",
      portal: PortalType.ADMIN,
      ipAddress: req.ip,
      metadata: { batchId: batch.id, name: batch.name, course: batch.course.title }
    });
    return res.status(201).json({ batch });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to create batch" });
  }
});

// Enroll student into course + batch AND distribute currently active batch assignments
adminRouter.post("/batches/:batchId/enroll", adminOnly, async (req, res) => {
  try {
    const parsed = z.object({
      studentIds: z.array(z.string().uuid()).min(1)
    }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "studentIds array required" });

    const batch = await prisma.batch.findUnique({ where: { id: String(req.params.batchId) }, include: { course: true } });
    if (!batch) return res.status(404).json({ error: "Batch not found" });

    const enrolledStudents: string[] = [];
    for (const studentId of parsed.data.studentIds) {
      const student = await prisma.student.findUnique({ where: { id: studentId }, include: { user: true } });
      if (!student) continue;

      await prisma.enrollment.upsert({
        where: { studentId_courseId: { studentId, courseId: batch.courseId } },
        update: { batchId: batch.id, status: "ACTIVE" },
        create: { studentId, courseId: batch.courseId, batchId: batch.id, status: "ACTIVE" }
      });
      await prisma.user.update({ where: { id: student.userId }, data: { status: "ACTIVE", emailVerified: true } });
      enrolledStudents.push(student.userId);
    }

    // Automatically distribute active published assignments targeting this batch to newly joined eligible students
    const batchTargets = await prisma.assignmentTarget.findMany({
      where: { batchId: batch.id, assignment: { status: "PUBLISHED" } }
    });
    for (const t of batchTargets) {
      await distributePublishedAssignment(t.assignmentId, [batch.id]);
    }

    await notifyUsers(enrolledStudents, {
      title: `Enrolled in ${batch.course.title} (${batch.name})`,
      message: `Your enrollment in ${batch.name} (${batch.schedule}) is now ACTIVE.`,
      type: "ENROLLMENT",
      link: "/portals/student/dashboard"
    });

    await auditAction({
      userId: req.auth?.userId,
      action: "BATCH_ENROLLMENT_UPDATED",
      portal: PortalType.ADMIN,
      ipAddress: req.ip,
      metadata: { batchId: batch.id, count: enrolledStudents.length }
    });

    return res.json({ ok: true, enrolledCount: enrolledStudents.length });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to enroll students" });
  }
});

// Transfer student between batches while preserving historical submissions (Business Rule 10 & 13)
adminRouter.post("/batches/transfer-student", adminOnly, async (req, res) => {
  try {
    const parsed = z.object({
      enrollmentId: z.string().uuid(),
      targetBatchId: z.string().uuid()
    }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "enrollmentId and targetBatchId are required" });

    const [enrollment, targetBatch] = await Promise.all([
      prisma.enrollment.findUnique({ where: { id: parsed.data.enrollmentId }, include: { student: true } }),
      prisma.batch.findUnique({ where: { id: parsed.data.targetBatchId }, include: { course: true } })
    ]);
    if (!enrollment || !targetBatch) return res.status(404).json({ error: "Enrollment or target batch not found" });

    const updated = await prisma.enrollment.update({
      where: { id: enrollment.id },
      data: { batchId: targetBatch.id, courseId: targetBatch.courseId }
    });

    // Grant access to active published assignments of the new batch (historical AssignmentSubmission rows stay untouched)
    const activeTargets = await prisma.assignmentTarget.findMany({
      where: { batchId: targetBatch.id, assignment: { status: "PUBLISHED" } }
    });
    for (const t of activeTargets) {
      await distributePublishedAssignment(t.assignmentId, [targetBatch.id]);
    }

    await notifyUsers([enrollment.student.userId], {
      title: `Batch Transferred to ${targetBatch.name}`,
      message: `Your enrollment has been moved to ${targetBatch.course.title} (${targetBatch.name}). Historical submissions are preserved.`,
      type: "ENROLLMENT"
    });

    await auditAction({
      userId: req.auth?.userId,
      action: "STUDENT_BATCH_TRANSFERRED",
      portal: PortalType.ADMIN,
      ipAddress: req.ip,
      metadata: { enrollmentId: enrollment.id, targetBatchId: targetBatch.id }
    });

    return res.json({ enrollment: updated });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Batch transfer failed" });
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

    const targetBatchId = batchOverride || admission.batchId || null;
    await ensureSystemDefaults();
    const studentRole = await prisma.role.findUniqueOrThrow({ where: { name: "STUDENT" } });
    const passwordHash = await bcrypt.hash(defaultPassword, 12);
    const newStudentCode = `STU-${crypto.randomInt(10000, 99999)}`;
    const activationToken = crypto.randomBytes(20).toString("hex");

    const result = await prisma.$transaction(async (tx) => {
      let user = await tx.user.findUnique({ where: { email: admission.email.toLowerCase() } });
      if (!user) {
        user = await tx.user.create({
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
      } else {
        user = await tx.user.update({
          where: { id: user.id },
          data: { status: "ACTIVE", emailVerified: true }
        });
      }

      await tx.userRole.upsert({
        where: { userId_roleId: { userId: user.id, roleId: studentRole.id } },
        update: {},
        create: { userId: user.id, roleId: studentRole.id }
      });

      const student = await tx.student.upsert({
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
        await tx.user.update({ where: { id: user.id }, data: { accountCode: student.studentCode } });
      }

      const enrollment = await tx.enrollment.upsert({
        where: { studentId_courseId: { studentId: student.id, courseId: admission.courseId } },
        update: { batchId: targetBatchId, status: "ACTIVE" },
        create: {
          studentId: student.id,
          courseId: admission.courseId,
          batchId: targetBatchId,
          status: "ACTIVE"
        }
      });

      if (admission.paidInPaise > 0) {
        await tx.payment.create({
          data: {
            enrollmentId: enrollment.id,
            razorpayOrderId: `adm_${crypto.randomBytes(6).toString("hex")}`,
            idempotencyKey: `adm_idem_${admission.id}`,
            amountInPaise: admission.paidInPaise,
            status: "SUCCESS"
          }
        });
      }

      const updatedAdm = await tx.admission.update({
        where: { id: admission.id },
        data: {
          status: "APPROVED",
          batchId: targetBatchId,
          approvedByUserId: req.auth?.userId,
          createdStudentId: student.id
        }
      });

      if (admission.leadId) {
        await tx.crmLead.update({
          where: { id: admission.leadId },
          data: { stage: "ADMITTED", preferredBatchId: targetBatchId }
        });
      }

      return { user, student, enrollment, updatedAdm };
    });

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
