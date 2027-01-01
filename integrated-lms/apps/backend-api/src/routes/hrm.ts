import { Router } from "express";
import { AttendanceStatus, LeaveStatus, PortalType } from "@prisma/client";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { auditAction, ensureSystemDefaults, notifyUsers } from "../lib/notify";
import { buildCredentialsEmail, dispatchBackgroundEmail } from "../lib/mailer";
import { emitSyncEvent } from "../lib/events";
import { ADMIN_ROLES, requireAuth, requireRole, invalidateAuthCache } from "../middleware/auth";

export const hrmRouter = Router();

hrmRouter.use(requireAuth, requireRole("HR_MANAGER", "HR_EXECUTIVE", ...ADMIN_ROLES));

hrmRouter.get("/meta", async (_req, res) => {
  try {
    await ensureSystemDefaults();
    const [departments, designations, courses] = await Promise.all([
      prisma.department.findMany({ orderBy: { name: "asc" } }),
      prisma.designation.findMany({ orderBy: { title: "asc" } }),
      prisma.course.findMany({ where: { isActive: true, archivedAt: null, deletedAt: null }, orderBy: { title: "asc" } })
    ]);
    return res.json({ departments, designations, courses });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to load HRM metadata" });
  }
});

hrmRouter.get("/dashboard", async (_req, res) => {
  try {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const [employees, teachersCount, todayAtt, leavesPending, payrollPending] = await Promise.all([
      prisma.employee.findMany({ include: { user: { select: { status: true } }, department: true } }),
      prisma.teacherProfile.count(),
      prisma.employeeAttendance.findMany({ where: { date: { gte: todayStart } } }),
      prisma.leaveRequest.count({ where: { status: "PENDING" } }),
      prisma.payrollRecord.count({ where: { status: "PENDING" } })
    ]);

    return res.json({
      kpis: {
        totalEmployees: employees.length,
        activeEmployees: employees.filter((e) => e.user.status === "ACTIVE").length,
        totalTeachers: teachersCount,
        presentToday: todayAtt.filter((a) => a.status === "PRESENT" || a.status === "WFH").length,
        absentToday: todayAtt.filter((a) => a.status === "ABSENT").length,
        onLeave: todayAtt.filter((a) => a.status === "ON_LEAVE").length,
        pendingLeaves: leavesPending,
        payrollPending
      }
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to load HRM overview" });
  }
});

hrmRouter.get("/employees", async (_req, res) => {
  try {
    const employees = await prisma.employee.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        user: { select: { id: true, email: true, fullName: true, phone: true, status: true } },
        department: true,
        designation: true,
        teacherProfile: {
          include: {
            allocations: { include: { course: true, batch: true } }
          }
        }
      }
    });
    return res.json({ employees });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to load employees" });
  }
});

const createEmployeeSchema = z.object({
  fullName: z.string().min(2),
  email: z.string().email(),
  phone: z.string().optional(),
  password: z.string().min(6).default("Staff@123"),
  departmentId: z.string().uuid().optional(),
  departmentName: z.string().optional(),
  designationId: z.string().uuid().optional(),
  designationTitle: z.string().optional(),
  employmentType: z.string().default("FULL_TIME"),
  salaryMonthly: z.number().int().nonnegative().default(30000),
  joiningDate: z.string().optional(),
  address: z.string().optional(),
  photoUrl: z.string().optional(),
  bankAccountMasked: z.string().optional(),
  ifscCode: z.string().optional(),
  documentsNote: z.string().optional(),
  allowCrm: z.boolean().default(false),
  allowHrm: z.boolean().default(false),
  allowTeacher: z.boolean().default(false),
  qualification: z.string().optional(),
  experienceYears: z.number().int().nonnegative().optional(),
  specialization: z.string().optional()
});

hrmRouter.get("/teachers", async (_req, res) => {
  try {
    const teachers = await prisma.teacherProfile.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        user: { select: { id: true, email: true, fullName: true, phone: true, status: true, mustChangePassword: true, createdAt: true } },
        employee: { include: { department: true, designation: true } },
        allocations: { include: { course: true, batch: true } }
      }
    });
    return res.json({ teachers });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to fetch teachers" });
  }
});

hrmRouter.post("/employees", async (req, res) => {
  try {
    const parsed = createEmployeeSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid employee payload", details: parsed.error.flatten() });

    await ensureSystemDefaults();
    const d = parsed.data;

    // Account Hierarchy Security: Only Super Admin / Institution Admin creates CRM or HRM login accounts.
    // HRM creates Teacher and general Employee accounts only.
    const isAdminActor = req.auth!.roles.some((r) => ADMIN_ROLES.includes(r));
    if (!isAdminActor && (d.allowCrm || d.allowHrm)) {
      return res.status(403).json({
        error: "Forbidden: Only Super Admin can create CRM or HRM portal accounts. HRM creates Teacher & Employee accounts only."
      });
    }

    const email = d.email.toLowerCase();
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) return res.status(409).json({ error: "An account with this email already exists" });

    const deptId =
      d.departmentId ||
      (
        await prisma.department.upsert({
          where: { name: d.departmentName || (d.allowTeacher ? "Academics" : "Administration & Finance") },
          update: {},
          create: { name: d.departmentName || (d.allowTeacher ? "Academics" : "Administration & Finance") }
        })
      ).id;

    const desigId =
      d.designationId ||
      (
        await prisma.designation.upsert({
          where: { title: d.designationTitle || (d.allowTeacher ? "Instructor" : "CRM Executive") },
          update: {},
          create: { title: d.designationTitle || (d.allowTeacher ? "Instructor" : "CRM Executive") }
        })
      ).id;

    const passwordHash = await bcrypt.hash(d.password, 10);
    const roleNames: string[] = [];
    if (d.allowTeacher) roleNames.push("TEACHER");
    if (d.allowCrm) roleNames.push("CRM_EXECUTIVE");
    if (d.allowHrm) roleNames.push("HR_EXECUTIVE");

    const roles = await prisma.role.findMany({ where: { name: { in: roleNames } } });
    const employeeCode = `EMP-${crypto.randomInt(10000, 99999)}`;
    const teacherCode = d.allowTeacher ? `TCH-${crypto.randomInt(10000, 99999)}` : null;
    const loginId = teacherCode || employeeCode;
    const activationToken = crypto.randomBytes(20).toString("hex");

    const created = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email,
          accountCode: loginId,
          fullName: d.fullName,
          phone: d.phone,
          passwordHash,
          status: "ACTIVE",
          emailVerified: true,
          mustChangePassword: true,
          activationToken
        }
      });

      for (const r of roles) {
        await tx.userRole.create({ data: { userId: user.id, roleId: r.id } });
      }

      const employee = await tx.employee.create({
        data: {
          userId: user.id,
          employeeCode,
          departmentId: deptId,
          designationId: desigId,
          employmentType: d.employmentType,
          salaryMonthly: d.salaryMonthly,
          joiningDate: d.joiningDate ? new Date(d.joiningDate) : new Date(),
          address: d.address,
          photoUrl: d.photoUrl,
          bankAccountMasked: d.bankAccountMasked,
          ifscCode: d.ifscCode,
          documentsNote: d.documentsNote,
          allowCrm: d.allowCrm,
          allowHrm: d.allowHrm,
          allowTeacher: d.allowTeacher,
          createdByUserId: req.auth?.userId
        }
      });

      let teacherProfile = null;
      if (d.allowTeacher && teacherCode) {
        // Teacher starts with approvedByAdmin: false — Admin must allocate course/batch before academic access!
        teacherProfile = await tx.teacherProfile.create({
          data: {
            userId: user.id,
            employeeId: employee.id,
            teacherCode,
            photoUrl: d.photoUrl,
            qualification: d.qualification || "B.Tech / M.Tech",
            experienceYears: d.experienceYears || 2,
            specialization: d.specialization || "Software Engineering",
            approvedByAdmin: false
          }
        });
      }

      return { user, employee, teacherProfile };
    });

    dispatchBackgroundEmail(
      buildCredentialsEmail({
        fullName: d.fullName,
        roleLabel: d.allowTeacher ? "Teacher Faculty" : "Employee",
        loginId,
        email,
        tempPassword: d.password,
        portalPath: d.allowTeacher ? "/portals/teacher/login" : "/login",
        activationToken,
        extraNote: d.allowTeacher
          ? "Note: Academic Admin will allocate your assigned courses and monthly batches shortly."
          : undefined
      })
    );

    await notifyUsers([created.user.id], {
      title: `Welcome to GG EduCore (${loginId})`,
      message: d.allowTeacher
        ? `Your Teacher account is ready (ID: ${loginId}). Academic Admin will assign your batches shortly.`
        : `Your Employee profile (ID: ${loginId}) has been created by HRM.`,
      type: "ACCOUNT",
      link: d.allowTeacher ? "/portals/teacher/dashboard" : "/login"
    });

    if (d.allowTeacher) {
      const admins = await prisma.user.findMany({
        where: { roles: { some: { role: { name: { in: ADMIN_ROLES } } } } },
        select: { id: true }
      });
      await notifyUsers(
        admins.map((a) => a.id),
        {
          title: `New Teacher Registered by HRM: ${d.fullName}`,
          message: `Assign & approve course/batch allocations in Super Admin Portal so ${d.fullName} can publish assignments.`,
          type: "TEACHER",
          link: "/portals/admin/dashboard"
        }
      );
    }

    emitSyncEvent({
      type: d.allowTeacher ? "TEACHER_UPDATED" : "USER_UPDATED",
      entity: d.allowTeacher ? "teacher" : "user",
      entityId: created.user.id
    });

    await auditAction({
      userId: req.auth?.userId,
      action: "HRM_EMPLOYEE_CREATED",
      portal: PortalType.HRM,
      ipAddress: req.ip,
      metadata: { employeeCode, allowTeacher: d.allowTeacher, allowCrm: d.allowCrm, allowHrm: d.allowHrm }
    });

    return res.status(201).json({
      employee: created.employee,
      teacherProfile: created.teacherProfile,
      message: d.allowTeacher
        ? "Teacher registered cleanly. Academic Admin must approve course/batch allocation before assignment publishing."
        : "Employee account created and activated."
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to create employee" });
  }
});

hrmRouter.patch("/employees/:id", async (req, res) => {
  try {
    const parsed = z
      .object({
        fullName: z.string().min(2).optional(),
        phone: z.string().optional(),
        address: z.string().optional(),
        photoUrl: z.string().optional(),
        employmentType: z.string().optional(),
        salaryMonthly: z.number().int().nonnegative().optional(),
        bankAccountMasked: z.string().optional(),
        ifscCode: z.string().optional(),
        documentsNote: z.string().optional(),
        qualification: z.string().optional(),
        experienceYears: z.number().int().nonnegative().optional(),
        specialization: z.string().optional()
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid employee update payload" });

    const d = parsed.data;
    const existing = await prisma.employee.findUnique({ where: { id: String(req.params.id) }, include: { teacherProfile: true } });
    if (!existing) return res.status(404).json({ error: "Employee not found" });

    if (d.fullName || d.phone) {
      await prisma.user.update({
        where: { id: existing.userId },
        data: { ...(d.fullName ? { fullName: d.fullName } : {}), ...(d.phone !== undefined ? { phone: d.phone } : {}) }
      });
    }

    const updated = await prisma.employee.update({
      where: { id: existing.id },
      data: {
        ...(d.address !== undefined ? { address: d.address } : {}),
        ...(d.photoUrl !== undefined ? { photoUrl: d.photoUrl } : {}),
        ...(d.employmentType ? { employmentType: d.employmentType } : {}),
        ...(d.salaryMonthly !== undefined ? { salaryMonthly: d.salaryMonthly } : {}),
        ...(d.bankAccountMasked !== undefined ? { bankAccountMasked: d.bankAccountMasked } : {}),
        ...(d.ifscCode !== undefined ? { ifscCode: d.ifscCode } : {}),
        ...(d.documentsNote !== undefined ? { documentsNote: d.documentsNote } : {})
      }
    });

    if (existing.teacherProfile && (d.qualification || d.specialization || d.experienceYears !== undefined || d.photoUrl !== undefined)) {
      await prisma.teacherProfile.update({
        where: { id: existing.teacherProfile.id },
        data: {
          ...(d.qualification ? { qualification: d.qualification } : {}),
          ...(d.specialization ? { specialization: d.specialization } : {}),
          ...(d.experienceYears !== undefined ? { experienceYears: d.experienceYears } : {}),
          ...(d.photoUrl !== undefined ? { photoUrl: d.photoUrl } : {})
        }
      });
    }

    emitSyncEvent({
      type: existing.teacherProfile ? "TEACHER_UPDATED" : "USER_UPDATED",
      entity: existing.teacherProfile ? "teacher" : "user",
      entityId: existing.userId
    });

    await auditAction({
      userId: req.auth?.userId,
      action: "HRM_EMPLOYEE_UPDATED",
      portal: PortalType.HRM,
      ipAddress: req.ip,
      metadata: { employeeId: existing.id }
    });

    return res.json({ employee: updated });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to update employee profile" });
  }
});

hrmRouter.patch("/employees/:id/deactivate", async (req, res) => {
  try {
    const emp = await prisma.employee.findUnique({ where: { id: String(req.params.id) } });
    if (!emp) return res.status(404).json({ error: "Employee not found" });

    await prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: emp.userId }, data: { status: "DEACTIVATED" } });
      await tx.session.updateMany({ where: { userId: emp.userId }, data: { revoked: true } });
      await tx.employee.update({
        where: { id: emp.id },
        data: { allowCrm: false, allowHrm: false, allowTeacher: false }
      });
    });
    invalidateAuthCache(emp.userId);
    emitSyncEvent({ type: "USER_UPDATED", entity: "user", entityId: emp.userId });
    emitSyncEvent({ type: "TEACHER_UPDATED", entity: "teacher", entityId: emp.userId });

    await auditAction({
      userId: req.auth?.userId,
      action: "EMPLOYEE_DEACTIVATED",
      portal: PortalType.HRM,
      ipAddress: req.ip,
      metadata: { employeeId: emp.id }
    });

    return res.json({ ok: true, message: "Employee deactivated and active sessions revoked." });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to deactivate employee" });
  }
});

// ATTENDANCE
hrmRouter.get("/attendance", async (_req, res) => {
  try {
    const records = await prisma.employeeAttendance.findMany({
      orderBy: { date: "desc" },
      take: 100,
      include: {
        employee: {
          include: { user: { select: { fullName: true, email: true } }, department: true }
        }
      }
    });
    return res.json({ records });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to load attendance" });
  }
});

hrmRouter.post("/attendance", async (req, res) => {
  try {
    const parsed = z.object({
      employeeId: z.string().uuid(),
      status: z.enum(["PRESENT", "ABSENT", "LATE", "HALF_DAY", "WFH", "ON_LEAVE"]),
      notes: z.string().optional()
    }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid attendance payload" });

    const record = await prisma.employeeAttendance.create({
      data: {
        employeeId: parsed.data.employeeId,
        status: parsed.data.status as AttendanceStatus,
        checkInAt: parsed.data.status === "PRESENT" || parsed.data.status === "WFH" ? new Date() : null,
        notes: parsed.data.notes
      }
    });
    return res.status(201).json({ record });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to record attendance" });
  }
});

// LEAVE MANAGEMENT
hrmRouter.get("/leaves", async (_req, res) => {
  try {
    const leaves = await prisma.leaveRequest.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        employee: {
          include: { user: { select: { fullName: true, email: true } }, department: true }
        }
      }
    });
    return res.json({ leaves });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to fetch leave requests" });
  }
});

hrmRouter.post("/leaves", async (req, res) => {
  try {
    const parsed = z.object({
      employeeId: z.string().uuid(),
      leaveType: z.string().default("Casual Leave"),
      startDate: z.string(),
      endDate: z.string(),
      reason: z.string().min(3)
    }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid leave request payload" });

    const leave = await prisma.leaveRequest.create({
      data: {
        employeeId: parsed.data.employeeId,
        leaveType: parsed.data.leaveType,
        startDate: new Date(parsed.data.startDate),
        endDate: new Date(parsed.data.endDate),
        reason: parsed.data.reason
      }
    });
    return res.status(201).json({ leave });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to submit leave request" });
  }
});

hrmRouter.patch("/leaves/:id", async (req, res) => {
  try {
    const parsed = z.object({ status: z.enum(["APPROVED", "REJECTED"]) }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Status must be APPROVED or REJECTED" });

    const leave = await prisma.leaveRequest.update({
      where: { id: String(req.params.id) },
      data: { status: parsed.data.status as LeaveStatus, reviewedByUserId: req.auth?.userId },
      include: { employee: true }
    });

    if (parsed.data.status === "APPROVED") {
      await prisma.employeeAttendance.create({
        data: {
          employeeId: leave.employeeId,
          date: leave.startDate,
          status: "ON_LEAVE",
          notes: `Approved ${leave.leaveType}`
        }
      });
    }

    await notifyUsers([leave.employee.userId], {
      title: `Leave Request ${parsed.data.status}`,
      message: `Your ${leave.leaveType} (${leave.startDate.toISOString().slice(0, 10)}) was ${parsed.data.status.toLowerCase()}.`,
      type: "LEAVE"
    });

    return res.json({ leave });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to update leave request" });
  }
});

// PAYROLL
hrmRouter.get("/payroll", async (_req, res) => {
  try {
    const payrolls = await prisma.payrollRecord.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        employee: {
          include: { user: { select: { fullName: true, email: true } }, department: true, designation: true }
        }
      }
    });
    return res.json({ payrolls });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to fetch payroll records" });
  }
});

hrmRouter.post("/payroll/generate", async (req, res) => {
  try {
    const parsed = z.object({
      employeeId: z.string().uuid(),
      monthLabel: z.string().min(3),
      allowances: z.number().int().nonnegative().default(0),
      deductions: z.number().int().nonnegative().default(0),
      bonus: z.number().int().nonnegative().default(0),
      markPaid: z.boolean().default(false)
    }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid payroll payload" });

    const d = parsed.data;
    const emp = await prisma.employee.findUnique({ where: { id: d.employeeId } });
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

    await auditAction({
      userId: req.auth?.userId,
      action: "PAYROLL_PROCESSED",
      portal: PortalType.HRM,
      ipAddress: req.ip,
      metadata: { employeeId: emp.id, monthLabel: d.monthLabel, netPay }
    });

    return res.status(201).json({ payroll });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to generate payroll" });
  }
});
