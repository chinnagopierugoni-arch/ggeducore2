import { Router } from "express";
import { LeadStage, PortalType } from "@prisma/client";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { auditAction, distributePublishedAssignment, ensureSystemDefaults, notifyUsers } from "../lib/notify";
import { allocateBatchForCourse, syncBatchCapacityStatus } from "../lib/batchEngine";
import { cached } from "../lib/cache";
import { emitSyncEvent } from "../lib/events";
import { ADMIN_ROLES, requireAuth, requireRole } from "../middleware/auth";

export const crmRouter = Router();

crmRouter.use(requireAuth, requireRole("CRM_EXECUTIVE", "CRM_MANAGER", ...ADMIN_ROLES));

crmRouter.get("/meta", async (_req, res) => {
  try {
    const data = await cached("crm:meta:v1", 15_000, async () => {
      const [courses, batches, staff] = await Promise.all([
        prisma.course.findMany({
          where: { isActive: true, archivedAt: null, deletedAt: null },
          orderBy: [{ category: "asc" }, { title: "asc" }]
        }),
        prisma.batch.findMany({
          where: {
            status: { in: ["OPEN", "ACTIVE", "UPCOMING"] },
            isPaused: false,
            archivedAt: null
          },
          include: {
            course: true,
            _count: { select: { enrollments: { where: { status: "ACTIVE" } } } }
          },
          orderBy: [{ startDate: "asc" }, { batchSequence: "asc" }]
        }),
        prisma.employee.findMany({
          where: { allowCrm: true },
          include: { user: { select: { id: true, fullName: true, email: true } } }
        })
      ]);
      return {
        courses: courses.map((c) => ({
          ...c,
          feeInRupees: Math.round(c.feeInPaise / 100),
          originalFeeInRupees: Math.round((c.originalFeeInPaise || c.feeInPaise) / 100)
        })),
        batches: batches.map((b) => ({
          ...b,
          enrolledCount: b._count.enrollments,
          availableSeats: Math.max(0, b.capacity - b._count.enrollments)
        })),
        staff
      };
    });
    return res.json(data);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to load CRM metadata" });
  }
});

crmRouter.get("/dashboard", async (req, res) => {
  try {
    const leads = await prisma.crmLead.findMany({
      include: { interestedCourse: true, followUps: true }
    });
    const admissions = await prisma.admission.findMany();
    const todayEnd = new Date();
    todayEnd.setHours(23, 59, 59, 999);

    const totalLeads = leads.length;
    const admitted = leads.filter((l) => l.stage === "ADMITTED").length;
    const conversionRate = totalLeads > 0 ? Math.round((admitted / totalLeads) * 100) : 0;

    return res.json({
      employee: req.auth?.email,
      kpis: {
        totalLeads,
        newEnquiries: leads.filter((l) => l.stage === "NEW_ENQUIRY").length,
        contactedLeads: leads.filter((l) => l.stage === "CONTACTED").length,
        interestedLeads: leads.filter((l) => l.stage === "INTERESTED").length,
        counsellingScheduled: leads.filter((l) => l.stage === "COUNSELLING").length,
        admissionPending: leads.filter((l) => l.stage === "ADMISSION_PENDING").length,
        admissionsConfirmed: admitted,
        lostLeads: leads.filter((l) => l.stage === "LOST" || l.stage === "NOT_INTERESTED").length,
        conversionRate,
        followUpsToday: leads.filter((l) => l.nextFollowUpAt && l.nextFollowUpAt <= todayEnd && l.stage !== "ADMITTED" && l.stage !== "LOST").length,
        pendingAdmissionsApproval: admissions.filter((a) => a.status === "PENDING_APPROVAL").length
      }
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to load CRM metrics" });
  }
});

crmRouter.get("/leads", async (req, res) => {
  try {
    const stage = typeof req.query.stage === "string" ? (req.query.stage as LeadStage) : undefined;
    const leads = await prisma.crmLead.findMany({
      where: stage ? { stage } : undefined,
      orderBy: { createdAt: "desc" },
      include: {
        interestedCourse: true,
        preferredBatch: true,
        assignedTo: { include: { user: { select: { fullName: true, email: true } } } },
        followUps: { orderBy: { createdAt: "desc" } },
        admission: true
      }
    });
    return res.json({ leads });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to fetch leads" });
  }
});

crmRouter.post("/leads", async (req, res) => {
  try {
    const parsed = z.object({
      fullName: z.string().min(2),
      email: z.string().email(),
      mobile: z.string().min(8).max(15),
      city: z.string().optional(),
      interestedCourseId: z.string().uuid().optional(),
      preferredBatchId: z.string().uuid().optional(),
      qualification: z.string().optional(),
      source: z.string().default("Website"),
      priority: z.enum(["LOW", "MEDIUM", "HIGH"]).default("MEDIUM"),
      nextFollowUpAt: z.string().optional(),
      notes: z.string().optional()
    }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid lead data", details: parsed.error.flatten() });

    const d = parsed.data;
    const currentEmp = await prisma.employee.findUnique({ where: { userId: req.auth!.userId } });
    const lead = await prisma.crmLead.create({
      data: {
        leadCode: `LD-${crypto.randomInt(10000, 99999)}`,
        fullName: d.fullName,
        email: d.email.toLowerCase(),
        mobile: d.mobile,
        city: d.city,
        interestedCourseId: d.interestedCourseId || null,
        preferredBatchId: d.preferredBatchId || null,
        qualification: d.qualification,
        source: d.source,
        priority: d.priority,
        assignedToEmployeeId: currentEmp?.id || null,
        nextFollowUpAt: d.nextFollowUpAt ? new Date(d.nextFollowUpAt) : null,
        notes: d.notes
      },
      include: { interestedCourse: true, preferredBatch: true }
    });

    await auditAction({
      userId: req.auth?.userId,
      action: "CRM_LEAD_CREATED",
      portal: PortalType.CRM,
      ipAddress: req.ip,
      metadata: { leadId: lead.id, leadCode: lead.leadCode }
    });

    return res.status(201).json({ lead });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to create lead" });
  }
});

crmRouter.patch("/leads/:id", async (req, res) => {
  try {
    const parsed = z.object({
      stage: z.enum(["NEW_ENQUIRY", "CONTACTED", "INTERESTED", "COUNSELLING", "ADMISSION_PENDING", "ADMITTED", "LOST", "NOT_INTERESTED"]).optional(),
      priority: z.enum(["LOW", "MEDIUM", "HIGH"]).optional(),
      lostReason: z.string().optional(),
      notes: z.string().optional(),
      interestedCourseId: z.string().uuid().optional(),
      preferredBatchId: z.string().uuid().optional(),
      assignedToEmployeeId: z.string().uuid().optional(),
      nextFollowUpAt: z.string().optional()
    }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid lead update payload" });

    const d = parsed.data;
    const lead = await prisma.crmLead.update({
      where: { id: String(req.params.id) },
      data: {
        ...(d.stage ? { stage: d.stage as LeadStage } : {}),
        ...(d.priority ? { priority: d.priority } : {}),
        ...(d.lostReason !== undefined ? { lostReason: d.lostReason } : {}),
        ...(d.notes !== undefined ? { notes: d.notes } : {}),
        ...(d.interestedCourseId ? { interestedCourseId: d.interestedCourseId } : {}),
        ...(d.preferredBatchId ? { preferredBatchId: d.preferredBatchId } : {}),
        ...(d.assignedToEmployeeId ? { assignedToEmployeeId: d.assignedToEmployeeId } : {}),
        ...(d.nextFollowUpAt ? { nextFollowUpAt: new Date(d.nextFollowUpAt) } : {})
      }
    });
    return res.json({ lead });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to update lead" });
  }
});

crmRouter.post("/leads/:id/follow-ups", async (req, res) => {
  try {
    const parsed = z.object({
      channel: z.string().default("Call"),
      summary: z.string().min(2),
      outcome: z.string().min(2),
      nextFollowUpAt: z.string().optional()
    }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid follow-up payload" });

    const d = parsed.data;
    const followUp = await prisma.leadFollowUp.create({
      data: {
        leadId: String(req.params.id),
        staffUserId: req.auth?.userId,
        channel: d.channel,
        summary: d.summary,
        outcome: d.outcome,
        nextFollowUpAt: d.nextFollowUpAt ? new Date(d.nextFollowUpAt) : null
      }
    });
    if (d.nextFollowUpAt) {
      await prisma.crmLead.update({
        where: { id: String(req.params.id) },
        data: { nextFollowUpAt: new Date(d.nextFollowUpAt), stage: "CONTACTED" }
      });
    }
    return res.status(201).json({ followUp });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to log follow-up" });
  }
});

// ADMISSION SUBMISSION & CONVERSION HANDOFF
crmRouter.get("/admissions", async (_req, res) => {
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

crmRouter.post("/admissions", async (req, res) => {
  try {
    const parsed = z.object({
      leadId: z.string().uuid().optional(),
      fullName: z.string().min(2),
      email: z.string().email(),
      mobile: z.string().min(8),
      dob: z.string().default("2003-01-01"),
      address: z.string().optional(),
      qualification: z.string().default("Graduate"),
      college: z.string().default("GG EduCore"),
      courseId: z.string().uuid(),
      batchId: z.string().uuid().optional(),
      feeInRupees: z.number().int().nonnegative().optional(),
      paidInRupees: z.number().int().nonnegative().default(0),
      documentsNote: z.string().optional(),
      autoApprove: z.boolean().default(false),
      tempPassword: z.string().min(6).optional()
    }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid admission payload", details: parsed.error.flatten() });

    const d = parsed.data;
    const course = await prisma.course.findFirst({
      where: { id: d.courseId, isActive: true, archivedAt: null, deletedAt: null }
    });
    if (!course) {
      return res.status(400).json({ error: "Selected course is inactive or archived and cannot accept admissions." });
    }

    const feeInPaise = d.feeInRupees !== undefined ? d.feeInRupees * 100 : course.feeInPaise;
    const paidInPaise = d.paidInRupees * 100;

    // CRM cannot approve its own admissions unless Super Admin granted canApproveAdmissions (or user is ADMIN)
    const actingEmployee = await prisma.employee.findUnique({ where: { userId: req.auth!.userId } });
    const canApprove =
      d.autoApprove &&
      (req.auth?.roles.some((r) => ADMIN_ROLES.includes(r)) || Boolean(actingEmployee?.canApproveAdmissions));

    const admission = await prisma.admission.create({
      data: {
        leadId: d.leadId || null,
        fullName: d.fullName,
        email: d.email.toLowerCase(),
        mobile: d.mobile,
        dob: new Date(d.dob),
        address: d.address,
        qualification: d.qualification,
        college: d.college,
        courseId: course.id,
        batchId: d.batchId || null,
        feeInPaise,
        paidInPaise,
        documentsNote: d.documentsNote,
        status: canApprove ? "APPROVED" : "PENDING_APPROVAL",
        approvedByUserId: canApprove ? req.auth?.userId : null
      }
    });

    if (d.leadId) {
      await prisma.crmLead.update({
        where: { id: d.leadId },
        data: { stage: canApprove ? "ADMITTED" : "ADMISSION_PENDING" }
      });
    }

    if (canApprove) {
      await ensureSystemDefaults();
      const studentRole = await prisma.role.findUniqueOrThrow({ where: { name: "STUDENT" } });
      const passwordHash = await bcrypt.hash(d.tempPassword || "Student@123", 10);

      const approvedResult = await prisma.$transaction(async (tx) => {
        const alloc = await allocateBatchForCourse(tx, {
          courseId: course.id,
          preferredBatchId: d.batchId,
          allowAutoOverflow: true
        });
        const allocatedBatchId = alloc.batch.id;

        const user = await tx.user.upsert({
          where: { email: admission.email },
          update: { status: "ACTIVE", emailVerified: true },
          create: {
            email: admission.email,
            fullName: admission.fullName,
            phone: admission.mobile,
            passwordHash,
            status: "ACTIVE",
            emailVerified: true
          }
        });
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
            studentCode: `STU-${crypto.randomInt(10000, 99999)}`,
            mobile: admission.mobile,
            dob: admission.dob,
            qualification: admission.qualification,
            college: admission.college
          }
        });
        const enrollment = await tx.enrollment.upsert({
          where: { studentId_courseId: { studentId: student.id, courseId: course.id } },
          update: { batchId: allocatedBatchId, status: "ACTIVE", agreedFeeInPaise: feeInPaise },
          create: {
            studentId: student.id,
            courseId: course.id,
            batchId: allocatedBatchId,
            status: "ACTIVE",
            agreedFeeInPaise: feeInPaise
          }
        });
        if (paidInPaise > 0) {
          await tx.payment.create({
            data: {
              enrollmentId: enrollment.id,
              razorpayOrderId: `crm_${crypto.randomBytes(6).toString("hex")}`,
              idempotencyKey: `crm_adm_${admission.id}`,
              amountInPaise: paidInPaise,
              status: "SUCCESS"
            }
          });
        }
        await tx.admission.update({
          where: { id: admission.id },
          data: { createdStudentId: student.id, batchId: allocatedBatchId }
        });
        await syncBatchCapacityStatus(tx, allocatedBatchId, {
          autoCreateNextWhenFull: true,
          knownEnrolledAfterInsert: alloc.batch._count.enrollments + 1,
          knownCapacity: alloc.batch.capacity,
          knownStatus: alloc.batch.status
        });
        return { user, student, allocatedBatchId };
      }, { maxWait: 25000, timeout: 40000 });

      const targets = await prisma.assignmentTarget.findMany({
        where: { batchId: approvedResult.allocatedBatchId, assignment: { status: "PUBLISHED" } }
      });
      for (const t of targets) {
        await distributePublishedAssignment(t.assignmentId, [approvedResult.allocatedBatchId]);
      }
      await notifyUsers([approvedResult.user.id], {
        title: `Admission Confirmed — ${course.title}`,
        message: `Your student account is active! Sign in with ${approvedResult.user.email}.`,
        type: "ADMISSION",
        link: "/portals/student/dashboard"
      });
      emitSyncEvent({ type: "STUDENT_ENROLLED", entity: "student", entityId: approvedResult.student.id });
      emitSyncEvent({ type: "BATCH_UPDATED", entity: "batch", entityId: approvedResult.allocatedBatchId });
    } else {
      const admins = await prisma.user.findMany({
        where: { roles: { some: { role: { name: { in: ADMIN_ROLES } } } } },
        select: { id: true }
      });
      await notifyUsers(
        admins.map((a) => a.id),
        {
          title: `New Admission Pending Approval: ${admission.fullName}`,
          message: `Submitted by CRM (${req.auth?.email}) for ${course.title}.`,
          type: "ADMISSION",
          link: "/portals/admin/dashboard"
        }
      );
    }

    emitSyncEvent({ type: "ADMISSION_UPDATED", entity: "admission", entityId: admission.id });
    await auditAction({
      userId: req.auth?.userId,
      action: canApprove ? "CRM_ADMISSION_APPROVED" : "CRM_ADMISSION_SUBMITTED",
      portal: PortalType.CRM,
      ipAddress: req.ip,
      metadata: { admissionId: admission.id, courseId: course.id }
    });

    return res.status(201).json({ admission });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to submit admission" });
  }
});
