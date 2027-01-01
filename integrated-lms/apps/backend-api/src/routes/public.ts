import { Router } from "express";
import { prisma } from "../lib/prisma";
import { cached } from "../lib/cache";

export const publicRouter = Router();

/**
 * Public centrally-driven course & open batch catalog for Home, /courses, and /register checkout.
 * Cached for 30s and invalidated immediately whenever Admin edits courses/batches or students enroll.
 */
publicRouter.get("/courses", async (req, res) => {
  try {
    const q = typeof req.query.q === "string" ? req.query.q.trim().toLowerCase() : "";
    const category = typeof req.query.category === "string" ? req.query.category.trim() : "";
    const courseType = typeof req.query.courseType === "string" ? req.query.courseType.trim() : "";

    const allPublicCourses = await cached("public:courses:v1", 30_000, async () => {
      const courses = await prisma.course.findMany({
        where: {
          isActive: true,
          isPublicVisible: true,
          archivedAt: null,
          deletedAt: null
        },
        orderBy: [{ courseType: "asc" }, { category: "asc" }, { title: "asc" }],
        include: {
          batches: {
            where: {
              isPaused: false,
              archivedAt: null,
              status: { in: ["OPEN", "ACTIVE", "UPCOMING"] }
            },
            orderBy: [{ startDate: "asc" }, { batchSequence: "asc" }],
            include: {
              _count: { select: { enrollments: { where: { status: "ACTIVE" } } } }
            }
          },
          _count: { select: { enrollments: { where: { status: "ACTIVE" } } } }
        }
      });

      return courses.map((c) => {
        const openBatches = c.batches.filter((b) => b._count.enrollments < b.capacity);
        const totalAvailableSeats = openBatches.reduce(
          (sum, b) => sum + Math.max(0, b.capacity - b._count.enrollments),
          0
        );
        const nextBatch = openBatches[0] || c.batches[0] || null;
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
          defaultMode: c.defaultMode,
          defaultSchedule: c.defaultSchedule,
          intakeCapacity: c.intakeCapacity,
          enableMonthlyIntake: c.enableMonthlyIntake,
          eligibility: c.eligibility,
          certificateEnabled: c.certificateEnabled,
          imageUrl: c.imageUrl,
          enrolledStudents: c._count.enrollments,
          availableSeats: totalAvailableSeats,
          openBatchesCount: openBatches.length,
          nextBatch: nextBatch
            ? {
                id: nextBatch.id,
                code: nextBatch.code,
                name: nextBatch.name,
                startDate: nextBatch.startDate,
                capacity: nextBatch.capacity,
                enrolled: nextBatch._count.enrollments,
                availableSeats: Math.max(0, nextBatch.capacity - nextBatch._count.enrollments)
              }
            : null
        };
      });
    });

    const filtered = allPublicCourses.filter((c) => {
      if (category && category !== "All" && c.category !== category) return false;
      if (courseType && courseType !== "All" && c.courseType !== courseType) return false;
      if (
        q &&
        !c.title.toLowerCase().includes(q) &&
        !c.category.toLowerCase().includes(q) &&
        !(c.code || "").toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    return res.json({ courses: filtered, total: filtered.length });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to load public courses" });
  }
});
