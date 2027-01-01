import { Router } from "express";
import { PortalType } from "@prisma/client";
import crypto from "crypto";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { auditAction, distributePublishedAssignment, notifyUsers } from "../lib/notify";
import {
  allocateBatchForCourse,
  buildSequentialBatchIdentity,
  syncBatchCapacityStatus
} from "../lib/batchEngine";
import { generateMonthlyBatches, parseMonthLabel, previewMonthlyBatches } from "../lib/monthlyBatch";
import { emitSyncEvent } from "../lib/events";
import { ADMIN_ROLES, requireRole } from "../middleware/auth";

export const adminAcademicRouter = Router();
const adminOnly = requireRole(...ADMIN_ROLES);

function slugifyCourse(title: string): string {
  return title
    .toLowerCase()
    .replace(/₹/g, "inr-")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

// ==========================================
// 1. COURSE MANAGEMENT (CENTRAL SOURCE)
// ==========================================
adminAcademicRouter.get("/courses", async (req, res) => {
  try {
    const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
    const category = typeof req.query.category === "string" ? req.query.category.trim() : "";
    const courseType = typeof req.query.courseType === "string" ? req.query.courseType.trim() : "";
    const statusFilter = typeof req.query.status === "string" ? req.query.status.toLowerCase() : "all";
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 100));
    const skip = (page - 1) * limit;

    const where: any = { deletedAt: null };
    if (statusFilter === "active") {
      where.isActive = true;
      where.archivedAt = null;
    } else if (statusFilter === "inactive") {
      where.isActive = false;
      where.archivedAt = null;
    } else if (statusFilter === "archived") {
      where.archivedAt = { not: null };
    } else if (statusFilter === "non_archived") {
      where.archivedAt = null;
    }
    if (category && category !== "All") where.category = category;
    if (courseType && courseType !== "All") where.courseType = courseType;
    if (q) {
      where.OR = [
        { title: { contains: q, mode: "insensitive" } },
        { code: { contains: q, mode: "insensitive" } },
        { category: { contains: q, mode: "insensitive" } },
        { courseType: { contains: q, mode: "insensitive" } }
      ];
    }

    const [total, rawCourses, metaCategories, metaTypes] = await Promise.all([
      prisma.course.count({ where }),
      prisma.course.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ archivedAt: "asc" }, { isActive: "desc" }, { createdAt: "desc" }],
        include: {
          batches: {
            where: { archivedAt: null },
            orderBy: [{ startDate: "asc" }, { batchSequence: "asc" }],
            include: {
              teacherAllocations: {
                include: { teacher: { include: { user: { select: { fullName: true, email: true } } } } }
              },
              _count: { select: { enrollments: { where: { status: "ACTIVE" } } } }
            }
          },
          _count: {
            select: {
              enrollments: { where: { status: "ACTIVE" } },
              feeHistory: true
            }
          }
        }
      }),
      prisma.course.findMany({ where: { deletedAt: null }, distinct: ["category"], select: { category: true } }),
      prisma.course.findMany({ where: { deletedAt: null }, distinct: ["courseType"], select: { courseType: true } })
    ]);

    const courses = rawCourses.map((c) => {
      const openBatches = c.batches.filter(
        (b) => !b.isPaused && ["OPEN", "ACTIVE", "UPCOMING"].includes(b.status)
      );
      const availableSeats = openBatches.reduce(
        (sum, b) => sum + Math.max(0, b.capacity - b._count.enrollments),
        0
      );
      return {
        id: c.id,
        code: c.code,
        title: c.title,
        slug: c.slug,
        category: c.category,
        courseType: c.courseType,
        description: c.description,
        duration: c.duration,
        durationMonths: c.durationMonths,
        feeInPaise: c.feeInPaise,
        feeInRupees: Math.round(c.feeInPaise / 100),
        originalFeeInPaise: c.originalFeeInPaise,
        originalFeeInRupees: Math.round((c.originalFeeInPaise || c.feeInPaise) / 100),
        discountInPaise: c.discountInPaise,
        discountInRupees: Math.round((c.discountInPaise || 0) / 100),
        enableMonthlyIntake: c.enableMonthlyIntake,
        intakeCapacity: c.intakeCapacity,
        defaultSchedule: c.defaultSchedule,
        defaultMode: c.defaultMode,
        imageUrl: c.imageUrl,
        eligibility: c.eligibility,
        certificateEnabled: c.certificateEnabled,
        syllabus: c.syllabus,
        isPublicVisible: c.isPublicVisible,
        isActive: c.isActive,
        archivedAt: c.archivedAt,
        createdAt: c.createdAt,
        updatedAt: c.updatedAt,
        enrolledStudents: c._count.enrollments,
        activeBatchesCount: openBatches.length,
        totalBatchesCount: c.batches.length,
        availableSeats,
        feeHistoryCount: c._count.feeHistory,
        batches: c.batches.map((b) => ({
          id: b.id,
          code: b.code,
          name: b.name,
          status: b.status,
          capacity: b.capacity,
          enrolledCount: b._count.enrollments,
          startDate: b.startDate
        }))
      };
    });

    return res.json({
      courses,
      total,
      page,
      limit,
      meta: {
        categories: metaCategories.map((m) => m.category).filter(Boolean).sort(),
        courseTypes: metaTypes.map((m) => m.courseType).filter(Boolean).sort()
      }
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to list courses" });
  }
});

adminAcademicRouter.post("/courses", adminOnly, async (req, res) => {
  try {
    const parsed = z
      .object({
        title: z.string().min(2),
        code: z.string().min(2).max(24).optional(),
        category: z.string().min(2).default("Tech & Data"),
        courseType: z.string().min(2).default("Paid Internship"),
        description: z.string().optional(),
        duration: z.string().min(2),
        durationMonths: z.number().int().min(1).max(48).default(3),
        originalFeeInRupees: z.number().int().nonnegative().optional(),
        discountInRupees: z.number().int().nonnegative().default(0),
        feeInRupees: z.number().int().nonnegative().optional(),
        enableMonthlyIntake: z.boolean().default(true),
        intakeCapacity: z.number().int().min(1).max(500).default(50),
        defaultSchedule: z.string().default("Morning · 9:00 AM – 11:00 AM"),
        defaultMode: z.enum(["ONLINE", "OFFLINE", "HYBRID"]).default("ONLINE"),
        imageUrl: z.string().optional(),
        eligibility: z.string().optional(),
        certificateEnabled: z.boolean().default(true),
        isPublicVisible: z.boolean().default(true),
        isActive: z.boolean().default(true),
        syllabus: z.any().optional()
      })
      .safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid course payload", details: parsed.error.flatten() });
    }

    const d = parsed.data;
    const finalFeeRupees =
      d.feeInRupees !== undefined
        ? d.feeInRupees
        : Math.max(0, (d.originalFeeInRupees ?? 5999) - d.discountInRupees);
    const origFeeRupees = Math.max(finalFeeRupees, d.originalFeeInRupees ?? finalFeeRupees + d.discountInRupees);
    const discountRupees = Math.max(0, origFeeRupees - finalFeeRupees);

    const slugBase = slugifyCourse(d.title) || "course";
    const slug = `${slugBase}-${crypto.randomBytes(2).toString("hex")}`;
    const code = d.code?.trim().toUpperCase() || `${slugBase.slice(0, 5).toUpperCase()}-${crypto.randomInt(100, 999)}`;

    const course = await prisma.$transaction(async (tx) => {
      const c = await tx.course.create({
        data: {
          title: d.title.trim(),
          code,
          slug,
          category: d.category,
          courseType: d.courseType,
          description: d.description,
          duration: d.duration,
          durationMonths: d.durationMonths,
          feeInPaise: finalFeeRupees * 100,
          originalFeeInPaise: origFeeRupees * 100,
          discountInPaise: discountRupees * 100,
          enableMonthlyIntake: d.enableMonthlyIntake,
          intakeCapacity: d.intakeCapacity,
          defaultSchedule: d.defaultSchedule,
          defaultMode: d.defaultMode,
          imageUrl: d.imageUrl || null,
          eligibility: d.eligibility || "Open to Graduates, Students & Professionals",
          certificateEnabled: d.certificateEnabled,
          isPublicVisible: d.isPublicVisible,
          isActive: d.isActive,
          syllabus: d.syllabus || undefined
        }
      });

      await tx.courseFeeHistory.create({
        data: {
          courseId: c.id,
          previousFeeInPaise: finalFeeRupees * 100,
          newFeeInPaise: finalFeeRupees * 100,
          originalFeeInPaise: origFeeRupees * 100,
          discountInPaise: discountRupees * 100,
          effectiveFrom: new Date(),
          changedByUserId: req.auth?.userId,
          reason: "Initial course launch pricing"
        }
      });
      return c;
    });

    emitSyncEvent({ type: "COURSE_UPDATED", entity: "course", entityId: course.id });
    void auditAction({
      userId: req.auth?.userId,
      action: "COURSE_CREATED",
      portal: PortalType.ADMIN,
      ipAddress: req.ip,
      metadata: { courseId: course.id, code: course.code, title: course.title, feeInPaise: course.feeInPaise }
    });

    return res.status(201).json({ course });
  } catch (err: any) {
    if (err?.code === "P2002") {
      return res.status(409).json({ error: "A course with this Course Code already exists." });
    }
    return res.status(500).json({ error: err?.message || "Failed to create course" });
  }
});

adminAcademicRouter.patch("/courses/:id", adminOnly, async (req, res) => {
  try {
    const parsed = z
      .object({
        title: z.string().min(2).optional(),
        code: z.string().min(2).max(24).optional(),
        category: z.string().min(2).optional(),
        courseType: z.string().min(2).optional(),
        duration: z.string().optional(),
        durationMonths: z.number().int().min(1).max(48).optional(),
        enableMonthlyIntake: z.boolean().optional(),
        intakeCapacity: z.number().int().min(1).max(500).optional(),
        defaultSchedule: z.string().optional(),
        defaultMode: z.enum(["ONLINE", "OFFLINE", "HYBRID"]).optional(),
        originalFeeInRupees: z.number().int().nonnegative().optional(),
        discountInRupees: z.number().int().nonnegative().optional(),
        feeInRupees: z.number().int().nonnegative().optional(),
        feeChangeReason: z.string().optional(),
        effectiveFrom: z.string().optional(),
        imageUrl: z.string().nullable().optional(),
        eligibility: z.string().optional(),
        certificateEnabled: z.boolean().optional(),
        isPublicVisible: z.boolean().optional(),
        isActive: z.boolean().optional(),
        description: z.string().optional(),
        syllabus: z.any().optional()
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid update payload", details: parsed.error.flatten() });

    const d = parsed.data;
    const existing = await prisma.course.findUnique({ where: { id: String(req.params.id) } });
    if (!existing || existing.deletedAt) return res.status(404).json({ error: "Course not found" });

    const nextFeeInPaise =
      d.feeInRupees !== undefined
        ? d.feeInRupees * 100
        : d.originalFeeInRupees !== undefined || d.discountInRupees !== undefined
        ? Math.max(
            0,
            (d.originalFeeInRupees !== undefined ? d.originalFeeInRupees * 100 : existing.originalFeeInPaise) -
              (d.discountInRupees !== undefined ? d.discountInRupees * 100 : existing.discountInPaise)
          )
        : existing.feeInPaise;

    const nextOrigInPaise =
      d.originalFeeInRupees !== undefined
        ? Math.max(nextFeeInPaise, d.originalFeeInRupees * 100)
        : Math.max(nextFeeInPaise, existing.originalFeeInPaise);
    const nextDiscountInPaise = Math.max(0, nextOrigInPaise - nextFeeInPaise);
    const feeChanged = nextFeeInPaise !== existing.feeInPaise || nextOrigInPaise !== existing.originalFeeInPaise;

    const updated = await prisma.$transaction(async (tx) => {
      const c = await tx.course.update({
        where: { id: existing.id },
        data: {
          ...(d.title ? { title: d.title.trim() } : {}),
          ...(d.code ? { code: d.code.trim().toUpperCase() } : {}),
          ...(d.category ? { category: d.category } : {}),
          ...(d.courseType ? { courseType: d.courseType } : {}),
          ...(d.duration ? { duration: d.duration } : {}),
          ...(d.durationMonths !== undefined ? { durationMonths: d.durationMonths } : {}),
          ...(d.enableMonthlyIntake !== undefined ? { enableMonthlyIntake: d.enableMonthlyIntake } : {}),
          ...(d.intakeCapacity !== undefined ? { intakeCapacity: d.intakeCapacity } : {}),
          ...(d.defaultSchedule ? { defaultSchedule: d.defaultSchedule } : {}),
          ...(d.defaultMode ? { defaultMode: d.defaultMode } : {}),
          ...(d.imageUrl !== undefined ? { imageUrl: d.imageUrl } : {}),
          ...(d.eligibility !== undefined ? { eligibility: d.eligibility } : {}),
          ...(d.certificateEnabled !== undefined ? { certificateEnabled: d.certificateEnabled } : {}),
          ...(d.isPublicVisible !== undefined ? { isPublicVisible: d.isPublicVisible } : {}),
          ...(d.isActive !== undefined ? { isActive: d.isActive } : {}),
          ...(d.description !== undefined ? { description: d.description } : {}),
          ...(d.syllabus !== undefined ? { syllabus: d.syllabus } : {}),
          feeInPaise: nextFeeInPaise,
          originalFeeInPaise: nextOrigInPaise,
          discountInPaise: nextDiscountInPaise
        }
      });

      if (feeChanged) {
        // Record fee history cleanly without touching agreedFeeInPaise on already-enrolled students
        await tx.courseFeeHistory.create({
          data: {
            courseId: c.id,
            previousFeeInPaise: existing.feeInPaise,
            newFeeInPaise: nextFeeInPaise,
            originalFeeInPaise: nextOrigInPaise,
            discountInPaise: nextDiscountInPaise,
            effectiveFrom: d.effectiveFrom ? new Date(d.effectiveFrom) : new Date(),
            changedByUserId: req.auth?.userId,
            reason: d.feeChangeReason || "Admin fee revision"
          }
        });
      }
      return c;
    });

    emitSyncEvent({ type: "COURSE_UPDATED", entity: "course", entityId: updated.id });
    void auditAction({
      userId: req.auth?.userId,
      action: feeChanged ? "COURSE_FEE_AND_DETAILS_UPDATED" : "COURSE_UPDATED",
      portal: PortalType.ADMIN,
      ipAddress: req.ip,
      metadata: {
        courseId: updated.id,
        previousFeeInPaise: existing.feeInPaise,
        newFeeInPaise: updated.feeInPaise,
        isActive: updated.isActive,
        isPublicVisible: updated.isPublicVisible
      }
    });

    return res.json({ course: updated });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to update course" });
  }
});

adminAcademicRouter.get("/courses/:id/fee-history", adminOnly, async (req, res) => {
  try {
    const history = await prisma.courseFeeHistory.findMany({
      where: { courseId: String(req.params.id) },
      orderBy: { createdAt: "desc" }
    });
    return res.json({ history });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to load fee history" });
  }
});

adminAcademicRouter.post("/courses/:id/archive", adminOnly, async (req, res) => {
  try {
    const course = await prisma.course.update({
      where: { id: String(req.params.id) },
      data: { archivedAt: new Date(), isActive: false, isPublicVisible: false }
    });
    emitSyncEvent({ type: "COURSE_UPDATED", entity: "course", entityId: course.id });
    void auditAction({
      userId: req.auth?.userId,
      action: "COURSE_ARCHIVED",
      portal: PortalType.ADMIN,
      ipAddress: req.ip,
      metadata: { courseId: course.id, title: course.title }
    });
    return res.json({ course, message: "Course archived safely. Existing student enrollments & payments preserved." });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to archive course" });
  }
});

adminAcademicRouter.post("/courses/:id/restore", adminOnly, async (req, res) => {
  try {
    const course = await prisma.course.update({
      where: { id: String(req.params.id) },
      data: { archivedAt: null, isActive: true }
    });
    emitSyncEvent({ type: "COURSE_UPDATED", entity: "course", entityId: course.id });
    return res.json({ course, message: "Course restored cleanly." });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to restore course" });
  }
});

adminAcademicRouter.delete("/courses/:id", adminOnly, async (req, res) => {
  try {
    const courseId = String(req.params.id);
    const counts = await prisma.course.findUnique({
      where: { id: courseId },
      select: {
        id: true,
        title: true,
        _count: {
          select: {
            enrollments: true,
            batches: true,
            admissions: true,
            assignments: true,
            exams: true
          }
        }
      }
    });
    if (!counts) return res.status(404).json({ error: "Course not found" });

    const deps =
      counts._count.enrollments +
      counts._count.batches +
      counts._count.admissions +
      counts._count.assignments +
      counts._count.exams;

    if (deps > 0) {
      return res.status(409).json({
        error: `Cannot permanently delete "${counts.title}" because ${deps} dependent academic/financial records exist (${counts._count.enrollments} enrollments, ${counts._count.batches} batches, ${counts._count.admissions} admissions). Use Archive Course instead to protect historical data.`
      });
    }

    await prisma.course.delete({ where: { id: courseId } });
    emitSyncEvent({ type: "COURSE_UPDATED", entity: "course", entityId: courseId });
    void auditAction({
      userId: req.auth?.userId,
      action: "COURSE_PERMANENTLY_DELETED",
      portal: PortalType.ADMIN,
      ipAddress: req.ip,
      metadata: { courseId, title: counts.title }
    });
    return res.json({ ok: true, message: "Course permanently deleted." });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to delete course" });
  }
});

// ==========================================
// 2. LIVE BATCH MONITORING & SMART MANAGEMENT
// ==========================================
adminAcademicRouter.get("/batches/monthly-preview", adminOnly, async (req, res) => {
  try {
    const month = typeof req.query.month === "string" ? req.query.month : undefined;
    const day = req.query.day ? Number(req.query.day) : undefined;
    const preview = await previewMonthlyBatches(month, day);
    return res.json(preview);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to preview monthly batches" });
  }
});

adminAcademicRouter.post("/batches/generate-monthly", adminOnly, async (req, res) => {
  try {
    const parsed = z
      .object({
        monthLabel: z.string().optional(),
        dayOverride: z.number().int().min(1).max(28).optional(),
        exceptionNote: z.string().optional()
      })
      .safeParse(req.body || {});
    if (!parsed.success) return res.status(400).json({ error: "Invalid generation parameters" });

    const result = await generateMonthlyBatches({
      monthLabel: parsed.data.monthLabel,
      dayOverride: parsed.data.dayOverride,
      exceptionNote: parsed.data.exceptionNote,
      actorUserId: req.auth?.userId
    });
    emitSyncEvent({ type: "BATCH_UPDATED", entity: "batch" });
    return res.status(201).json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to generate monthly batches" });
  }
});

adminAcademicRouter.get("/batches/monitoring", async (req, res) => {
  try {
    const courseId = typeof req.query.courseId === "string" ? req.query.courseId : "";
    const monthFilter = typeof req.query.month === "string" ? req.query.month : "";
    const yearFilter = typeof req.query.year === "string" ? req.query.year : "";
    const statusFilter = typeof req.query.status === "string" ? req.query.status : "";
    const teacherId = typeof req.query.teacherId === "string" ? req.query.teacherId : "";
    const availability = typeof req.query.availability === "string" ? req.query.availability.toLowerCase() : "all";

    const where: any = { archivedAt: null };
    if (courseId) where.courseId = courseId;
    if (statusFilter) where.status = statusFilter;
    if (monthFilter) where.intakeMonth = { endsWith: `-${monthFilter.padStart(2, "0")}` };
    if (yearFilter) {
      where.intakeMonth = monthFilter
        ? `${yearFilter}-${monthFilter.padStart(2, "0")}`
        : { startsWith: `${yearFilter}-` };
    }
    if (teacherId) {
      where.teacherAllocations = { some: { teacherId } };
    }

    const [rawBatches, pendingByCourseOrBatch] = await Promise.all([
      prisma.batch.findMany({
        where,
        orderBy: [{ course: { title: "asc" } }, { intakeMonth: "desc" }, { batchSequence: "asc" }, { startDate: "desc" }],
        include: {
          course: { select: { id: true, code: true, title: true, category: true, courseType: true, intakeCapacity: true } },
          teacherAllocations: {
            include: { teacher: { include: { user: { select: { fullName: true, email: true } } } } }
          },
          _count: {
            select: {
              enrollments: { where: { status: "ACTIVE" } },
              admissions: { where: { status: "PENDING_APPROVAL" } }
            }
          }
        }
      }),
      prisma.admission.groupBy({
        by: ["courseId"],
        where: { status: "PENDING_APPROVAL", batchId: null },
        _count: true
      })
    ]);

    const unassignedPendingByCourse = new Map(pendingByCourseOrBatch.map((p) => [p.courseId, p._count]));

    const enriched = rawBatches
      .map((b) => {
        const enrolledCount = b._count.enrollments;
        const availableSeats = Math.max(0, b.capacity - enrolledCount);
        const occupancyPercent = b.capacity > 0 ? Math.min(100, Math.round((enrolledCount / b.capacity) * 100)) : 0;
        const derivedFull = enrolledCount >= b.capacity || b.status === "FULL";
        return {
          id: b.id,
          code: b.code,
          name: b.name,
          courseId: b.courseId,
          courseTitle: b.course.title,
          courseCode: b.course.code,
          courseCategory: b.course.category,
          intakeMonth: b.intakeMonth,
          batchSequence: b.batchSequence,
          startDate: b.startDate,
          endDate: b.endDate,
          schedule: b.schedule,
          mode: b.mode,
          status: derivedFull && !b.isPaused && ["OPEN", "ACTIVE"].includes(b.status) ? "FULL" : b.status,
          isPaused: b.isPaused,
          capacity: b.capacity,
          enrolledCount,
          availableSeats,
          occupancyPercent,
          pendingAdmissions: b._count.admissions + (unassignedPendingByCourse.get(b.courseId) || 0),
          assignedTeachers: b.teacherAllocations.map((ta) => ({
            id: ta.teacherId,
            fullName: ta.teacher.user.fullName,
            designation: ta.designation,
            approved: ta.approved
          }))
        };
      })
      .filter((b) => {
        if (availability === "full") return b.availableSeats === 0 || b.status === "FULL";
        if (availability === "available") return b.availableSeats > 0 && !b.isPaused && !["CANCELLED", "CLOSED", "FULL"].includes(b.status);
        return true;
      });

    // Grouped course summary
    const groupedMap = new Map<string, any>();
    for (const b of enriched) {
      if (!groupedMap.has(b.courseId)) {
        groupedMap.set(b.courseId, {
          courseId: b.courseId,
          courseTitle: b.courseTitle,
          courseCode: b.courseCode,
          totalEnrolled: 0,
          totalCapacity: 0,
          availableSeats: 0,
          batches: []
        });
      }
      const g = groupedMap.get(b.courseId);
      g.totalEnrolled += b.enrolledCount;
      g.totalCapacity += b.capacity;
      g.availableSeats += b.availableSeats;
      g.batches.push(b);
    }

    return res.json({
      batches: enriched,
      groupedByCourse: Array.from(groupedMap.values()),
      summary: {
        totalBatches: enriched.length,
        fullBatches: enriched.filter((b) => b.availableSeats === 0 || b.status === "FULL").length,
        openBatches: enriched.filter((b) => b.availableSeats > 0 && !b.isPaused && ["OPEN", "ACTIVE", "UPCOMING"].includes(b.status)).length,
        totalEnrolled: enriched.reduce((s, b) => s + b.enrolledCount, 0),
        totalCapacity: enriched.reduce((s, b) => s + b.capacity, 0),
        availableSeats: enriched.reduce((s, b) => s + b.availableSeats, 0)
      }
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to load live batch monitoring" });
  }
});

adminAcademicRouter.get("/batches", async (_req, res) => {
  try {
    const batches = await prisma.batch.findMany({
      where: { archivedAt: null },
      orderBy: [{ startDate: "desc" }, { batchSequence: "asc" }],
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

adminAcademicRouter.post("/batches", adminOnly, async (req, res) => {
  try {
    const parsed = z
      .object({
        courseId: z.string().uuid(),
        name: z.string().min(2).optional(),
        schedule: z.string().optional(),
        mode: z.enum(["ONLINE", "OFFLINE", "HYBRID"]).default("ONLINE"),
        capacity: z.number().int().min(1).max(500).optional(),
        intakeMonth: z.string().optional(),
        startDate: z.string().optional(),
        endDate: z.string().optional()
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid batch payload" });

    const d = parsed.data;
    const batch = await prisma.$transaction(async (tx) => {
      const course = await tx.course.findUnique({ where: { id: d.courseId } });
      if (!course || course.deletedAt || course.archivedAt) {
        throw new Error("Course not found or archived");
      }

      const { monthLabel } = parseMonthLabel(d.intakeMonth);
      const existingSeq = await tx.batch.findMany({
        where: { courseId: course.id, intakeMonth: monthLabel },
        select: { batchSequence: true }
      });
      const nextSeq = existingSeq.reduce((max, r) => Math.max(max, r.batchSequence || 1), 0) + 1;
      const identity = buildSequentialBatchIdentity({
        courseCode: course.code,
        courseTitle: course.title,
        intakeMonth: monthLabel,
        sequence: nextSeq,
        durationMonths: course.durationMonths || 3
      });

      const codeHit = await tx.batch.findUnique({ where: { code: identity.code }, select: { id: true } });
      const start = d.startDate ? new Date(d.startDate) : identity.startDate;
      const end = d.endDate ? new Date(d.endDate) : identity.endDate;

      return tx.batch.create({
        data: {
          courseId: course.id,
          name: d.name?.trim() || identity.name,
          code: codeHit ? `${identity.code}-${crypto.randomInt(10, 99)}` : identity.code,
          schedule: d.schedule || course.defaultSchedule || "Morning · 9:00 AM – 11:00 AM",
          mode: d.mode || course.defaultMode || "ONLINE",
          capacity: d.capacity || course.intakeCapacity || 50,
          intakeMonth: monthLabel,
          batchSequence: nextSeq,
          startDate: start,
          endDate: end,
          status: start <= new Date() ? "ACTIVE" : "OPEN"
        },
        include: { course: true }
      });
    });

    emitSyncEvent({ type: "BATCH_UPDATED", entity: "batch", entityId: batch.id });
    void auditAction({
      userId: req.auth?.userId,
      action: "BATCH_CREATED",
      portal: PortalType.ADMIN,
      ipAddress: req.ip,
      metadata: { batchId: batch.id, code: batch.code, name: batch.name, capacity: batch.capacity }
    });
    return res.status(201).json({ batch });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to create batch" });
  }
});

adminAcademicRouter.patch("/batches/:id", adminOnly, async (req, res) => {
  try {
    const parsed = z
      .object({
        name: z.string().min(2).optional(),
        schedule: z.string().optional(),
        mode: z.enum(["ONLINE", "OFFLINE", "HYBRID"]).optional(),
        capacity: z.number().int().min(1).max(500).optional(),
        startDate: z.string().optional(),
        endDate: z.string().optional(),
        status: z
          .enum(["OPEN", "FULL", "UPCOMING", "ACTIVE", "PAUSED", "CLOSED", "CANCELLED", "COMPLETED", "ARCHIVED"])
          .optional(),
        isPaused: z.boolean().optional(),
        exceptionNote: z.string().optional()
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid batch update payload" });

    const d = parsed.data;
    const batch = await prisma.$transaction(async (tx) => {
      const updated = await tx.batch.update({
        where: { id: String(req.params.id) },
        data: {
          ...(d.name ? { name: d.name } : {}),
          ...(d.schedule ? { schedule: d.schedule } : {}),
          ...(d.mode ? { mode: d.mode } : {}),
          ...(d.capacity !== undefined ? { capacity: d.capacity } : {}),
          ...(d.startDate ? { startDate: new Date(d.startDate) } : {}),
          ...(d.endDate ? { endDate: new Date(d.endDate) } : {}),
          ...(d.status ? { status: d.status } : {}),
          ...(d.status === "ARCHIVED" ? { archivedAt: new Date() } : {}),
          ...(d.isPaused !== undefined ? { isPaused: d.isPaused } : {}),
          ...(d.exceptionNote !== undefined ? { exceptionNote: d.exceptionNote } : {})
        },
        include: {
          course: true,
          enrollments: { where: { status: "ACTIVE" }, include: { student: true } },
          teacherAllocations: { include: { teacher: true } }
        }
      });

      if (d.capacity !== undefined) {
        await syncBatchCapacityStatus(tx, updated.id);
      }
      return updated;
    });

    const recipientUserIds = [
      ...batch.enrollments.map((e) => e.student.userId),
      ...batch.teacherAllocations.map((ta) => ta.teacher.userId)
    ];
    void notifyUsers(recipientUserIds, {
      title: `Batch Schedule / Status Updated: ${batch.name}`,
      message: `${batch.course.title} (${batch.name}) is now ${batch.status} · Schedule: ${batch.schedule}`,
      type: "BATCH"
    });

    emitSyncEvent({ type: "BATCH_UPDATED", entity: "batch", entityId: batch.id });
    void auditAction({
      userId: req.auth?.userId,
      action: "BATCH_UPDATED",
      portal: PortalType.ADMIN,
      ipAddress: req.ip,
      metadata: { batchId: batch.id, status: batch.status, capacity: batch.capacity }
    });

    return res.json({ batch });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to update batch" });
  }
});

// Enroll student(s) strictly respecting batch capacity (with optional smart overflow)
adminAcademicRouter.post("/batches/:batchId/enroll", adminOnly, async (req, res) => {
  try {
    const parsed = z
      .object({
        studentIds: z.array(z.string().uuid()).min(1),
        allowOverflow: z.boolean().default(false)
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "studentIds array required" });

    const targetBatch = await prisma.batch.findUnique({
      where: { id: String(req.params.batchId) },
      include: { course: true }
    });
    if (!targetBatch) return res.status(404).json({ error: "Batch not found" });

    const enrolledSummary: Array<{ userId: string; batchId: string; batchCode: string }> = [];

    for (const studentId of parsed.data.studentIds) {
      const student = await prisma.student.findUnique({ where: { id: studentId }, include: { user: true } });
      if (!student) continue;

      const placed = await prisma.$transaction(async (tx) => {
        const alloc = await allocateBatchForCourse(tx, {
          courseId: targetBatch.courseId,
          preferredBatchId: targetBatch.id,
          allowAutoOverflow: parsed.data.allowOverflow
        });
        await tx.enrollment.upsert({
          where: { studentId_courseId: { studentId, courseId: alloc.course.id } },
          update: { batchId: alloc.batch.id, status: "ACTIVE", agreedFeeInPaise: targetBatch.course.feeInPaise },
          create: {
            studentId,
            courseId: alloc.course.id,
            batchId: alloc.batch.id,
            status: "ACTIVE",
            agreedFeeInPaise: targetBatch.course.feeInPaise
          }
        });
        await tx.user.update({ where: { id: student.userId }, data: { status: "ACTIVE", emailVerified: true } });
        await syncBatchCapacityStatus(tx, alloc.batch.id, {
          autoCreateNextWhenFull: true,
          knownEnrolledAfterInsert: alloc.batch._count.enrollments + 1,
          knownCapacity: alloc.batch.capacity,
          knownStatus: alloc.batch.status
        });
        return alloc;
      }, { maxWait: 25000, timeout: 40000 });

      enrolledSummary.push({
        userId: student.userId,
        batchId: placed.batch.id,
        batchCode: placed.batch.code
      });
    }

    // Distribute published assignments across touched batches
    const uniqueBatchIds = Array.from(new Set(enrolledSummary.map((s) => s.batchId)));
    for (const bid of uniqueBatchIds) {
      const targets = await prisma.assignmentTarget.findMany({
        where: { batchId: bid, assignment: { status: "PUBLISHED" } }
      });
      for (const t of targets) {
        await distributePublishedAssignment(t.assignmentId, [bid]);
      }
    }

    void notifyUsers(
      enrolledSummary.map((s) => s.userId),
      {
        title: `Enrolled in ${targetBatch.course.title}`,
        message: `Your enrollment in ${targetBatch.course.title} is now ACTIVE.`,
        type: "ENROLLMENT",
        link: "/portals/student/dashboard"
      }
    );

    emitSyncEvent({ type: "STUDENT_ENROLLED", entity: "student" });
    emitSyncEvent({ type: "BATCH_UPDATED", entity: "batch", entityId: targetBatch.id });
    void auditAction({
      userId: req.auth?.userId,
      action: "BATCH_ENROLLMENT_UPDATED",
      portal: PortalType.ADMIN,
      ipAddress: req.ip,
      metadata: { requestedBatchId: targetBatch.id, count: enrolledSummary.length, placements: enrolledSummary }
    });

    return res.json({ ok: true, enrolledCount: enrolledSummary.length, placements: enrolledSummary });
  } catch (err: any) {
    const status = err?.message?.includes("FULL") || err?.message?.includes("inactive") ? 400 : 500;
    return res.status(status).json({ error: err?.message || "Failed to enroll students" });
  }
});

// AUTHORIZED STUDENT TRANSFER (TRANSACTIONAL, CAPACITY VALIDATED, FULL AUDIT TRAIL)
adminAcademicRouter.get("/transfers", adminOnly, async (_req, res) => {
  try {
    const transfers = await prisma.studentTransfer.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
      include: {
        student: { include: { user: { select: { fullName: true, email: true } } } },
        fromCourse: { select: { title: true, code: true } },
        toCourse: { select: { title: true, code: true } },
        fromBatch: { select: { code: true, name: true } },
        toBatch: { select: { code: true, name: true } }
      }
    });
    return res.json({ transfers });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to load transfer history" });
  }
});

adminAcademicRouter.post("/batches/transfer-student", adminOnly, async (req, res) => {
  try {
    const parsed = z
      .object({
        enrollmentId: z.string().uuid(),
        targetBatchId: z.string().uuid(),
        reason: z.string().max(300).optional()
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "enrollmentId and targetBatchId are required" });

    const { enrollmentId, targetBatchId, reason } = parsed.data;

    const result = await prisma.$transaction(async (tx) => {
      const enrollment = await tx.enrollment.findUnique({
        where: { id: enrollmentId },
        include: { student: { include: { user: true } }, batch: true, course: true }
      });
      if (!enrollment) throw new Error("Enrollment record not found");
      if (enrollment.batchId === targetBatchId) throw new Error("Student is already assigned to this batch.");

      // Lock destination batch course row for capacity consistency
      const locked = await tx.batch.findUnique({
        where: { id: targetBatchId },
        include: {
          course: true,
          _count: { select: { enrollments: { where: { status: "ACTIVE" } } } }
        }
      });
      if (!locked || locked.archivedAt) throw new Error("Target batch not found or archived");
      if (locked.isPaused || ["CANCELLED", "CLOSED"].includes(locked.status)) {
        throw new Error(`Target batch ${locked.code} is ${locked.status} and cannot receive transfers.`);
      }
      if (locked._count.enrollments >= locked.capacity) {
        if (locked.status !== "FULL") {
          await tx.batch.update({ where: { id: locked.id }, data: { status: "FULL" } });
        }
        throw new Error(`Target batch ${locked.code} is FULL (${locked._count.enrollments}/${locked.capacity}).`);
      }

      const previousBatchId = enrollment.batchId;
      const previousCourseId = enrollment.courseId;

      const updatedEnrollment = await tx.enrollment.update({
        where: { id: enrollment.id },
        data: { batchId: locked.id, courseId: locked.courseId }
      });

      const transferRecord = await tx.studentTransfer.create({
        data: {
          enrollmentId: enrollment.id,
          studentId: enrollment.studentId,
          fromCourseId: previousCourseId,
          fromBatchId: previousBatchId,
          toCourseId: locked.courseId,
          toBatchId: locked.id,
          reason: reason?.trim() || "Authorized Admin batch transfer",
          transferredByUserId: req.auth?.userId
        }
      });

      if (previousBatchId) await syncBatchCapacityStatus(tx, previousBatchId);
      await syncBatchCapacityStatus(tx, locked.id, { autoCreateNextWhenFull: true });

      return { enrollment, updatedEnrollment, transferRecord, targetBatch: locked, previousBatchId };
    });

    // Grant access to active published assignments in destination batch (historical submissions preserved)
    const activeTargets = await prisma.assignmentTarget.findMany({
      where: { batchId: result.targetBatch.id, assignment: { status: "PUBLISHED" } }
    });
    for (const t of activeTargets) {
      await distributePublishedAssignment(t.assignmentId, [result.targetBatch.id]);
    }

    void notifyUsers([result.enrollment.student.userId], {
      title: `Batch Transferred to ${result.targetBatch.name}`,
      message: `Your enrollment moved to ${result.targetBatch.course.title} (${result.targetBatch.code} · ${result.targetBatch.name}). All past submissions and attendance remain preserved.`,
      type: "ENROLLMENT"
    });

    emitSyncEvent({ type: "STUDENT_TRANSFERRED", entity: "student", entityId: result.enrollment.studentId });
    emitSyncEvent({ type: "BATCH_UPDATED", entity: "batch", entityId: result.targetBatch.id });
    if (result.previousBatchId) {
      emitSyncEvent({ type: "BATCH_UPDATED", entity: "batch", entityId: result.previousBatchId });
    }

    void auditAction({
      userId: req.auth?.userId,
      action: "STUDENT_BATCH_TRANSFERRED",
      portal: PortalType.ADMIN,
      ipAddress: req.ip,
      metadata: {
        transferId: result.transferRecord.id,
        enrollmentId: result.enrollment.id,
        fromBatchId: result.previousBatchId,
        toBatchId: result.targetBatch.id,
        reason: result.transferRecord.reason
      }
    });

    return res.json({
      enrollment: result.updatedEnrollment,
      transfer: result.transferRecord
    });
  } catch (err: any) {
    const isClientErr =
      err?.message?.includes("FULL") ||
      err?.message?.includes("already") ||
      err?.message?.includes("cannot receive");
    return res.status(isClientErr ? 400 : 500).json({ error: err?.message || "Batch transfer failed" });
  }
});
