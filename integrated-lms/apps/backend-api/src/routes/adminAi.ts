import { Router } from "express";
import { prisma } from "../lib/prisma";
import { cached } from "../lib/cache";
import { ADMIN_ROLES, requireRole } from "../middleware/auth";

export const adminAiRouter = Router();

// Strictly gated: only Super Admin / Institution Admin can view institutional AI analytics (CRM/HRM excluded)
adminAiRouter.use(requireRole(...ADMIN_ROLES));

adminAiRouter.get("/", async (_req, res) => {
  try {
    const insights = await cached("ai:insights:v1", 20_000, async () => {
      const now = new Date();
      const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      const sixtyDaysAgo = new Date(now.getTime() - 60 * 24 * 60 * 60 * 1000);

      const [
        courses,
        batches,
        leads,
        admissions,
        enrollments,
        payments,
        submissions,
        attendances,
        teachers
      ] = await Promise.all([
        prisma.course.findMany({
          where: { deletedAt: null, archivedAt: null },
          select: {
            id: true,
            code: true,
            title: true,
            category: true,
            courseType: true,
            feeInPaise: true,
            intakeCapacity: true,
            isActive: true
          }
        }),
        prisma.batch.findMany({
          where: { archivedAt: null },
          include: {
            course: { select: { id: true, title: true, code: true, intakeCapacity: true } },
            _count: { select: { enrollments: { where: { status: "ACTIVE" } } } }
          }
        }),
        prisma.crmLead.findMany({
          select: { id: true, stage: true, interestedCourseId: true, createdAt: true }
        }),
        prisma.admission.findMany({
          select: { id: true, courseId: true, status: true, createdAt: true }
        }),
        prisma.enrollment.findMany({
          where: { status: { in: ["ACTIVE", "COMPLETED"] } },
          select: {
            id: true,
            studentId: true,
            courseId: true,
            batchId: true,
            status: true,
            student: {
              select: {
                id: true,
                studentCode: true,
                user: { select: { fullName: true, email: true } }
              }
            },
            course: { select: { title: true } },
            batch: { select: { id: true, name: true, code: true } }
          }
        }),
        prisma.payment.findMany({
          where: { status: "SUCCESS" },
          select: {
            amountInPaise: true,
            enrollment: { select: { courseId: true } }
          }
        }),
        prisma.assignmentSubmission.findMany({
          where: { assignment: { status: "PUBLISHED" } },
          select: {
            id: true,
            studentId: true,
            enrollmentId: true,
            status: true,
            marks: true,
            assignment: { select: { teacherId: true, totalMarks: true, dueDate: true } }
          }
        }),
        prisma.studentAttendance.findMany({
          select: { enrollmentId: true, status: true }
        }),
        prisma.teacherProfile.findMany({
          select: {
            id: true,
            teacherCode: true,
            specialization: true,
            user: { select: { fullName: true, email: true, status: true } },
            allocations: {
              where: { approved: true },
              select: {
                batchId: true,
                course: { select: { title: true } },
                batch: {
                  select: {
                    name: true,
                    code: true,
                    _count: { select: { enrollments: { where: { status: "ACTIVE" } } } }
                  }
                }
              }
            }
          }
        })
      ]);

      // A. Admission Forecasting (historical trend + pipeline conversion)
      const totalLeads = leads.length;
      const convertedLeads = leads.filter((l) => l.stage === "ADMITTED").length;
      const historicalConvRate = totalLeads > 0 ? convertedLeads / totalLeads : 0;

      const admLast30 = admissions.filter((a) => a.createdAt >= thirtyDaysAgo).length;
      const admPrev30 = admissions.filter((a) => a.createdAt >= sixtyDaysAgo && a.createdAt < thirtyDaysAgo).length;
      const activePipelineLeads = leads.filter(
        (l) => !["ADMITTED", "LOST", "NOT_INTERESTED"].includes(l.stage)
      ).length;

      const sampleSize = admissions.length + enrollments.length + totalLeads;
      const forecastConfidence =
        sampleSize >= 30 ? "HIGH" : sampleSize >= 10 ? "MODERATE" : "LOW_CONFIDENCE_LIMITED_HISTORY";

      const projectedNextMonthAdmissions =
        sampleSize === 0
          ? 0
          : Math.round(
              admLast30 * (admPrev30 > 0 ? Math.min(1.5, Math.max(0.7, admLast30 / admPrev30)) : 1) +
                activePipelineLeads * Math.max(0.15, historicalConvRate)
            );

      // B. Course Performance & Demand Forecasting
      const revenueByCourse = new Map<string, number>();
      for (const p of payments) {
        const cid = p.enrollment.courseId;
        revenueByCourse.set(cid, (revenueByCourse.get(cid) || 0) + p.amountInPaise);
      }

      const coursePerformance = courses.map((c) => {
        const courseEnrolls = enrollments.filter((e) => e.courseId === c.id);
        const completed = courseEnrolls.filter((e) => e.status === "COMPLETED").length;
        const courseLeads = leads.filter((l) => l.interestedCourseId === c.id);
        const courseOpenLeads = courseLeads.filter(
          (l) => !["ADMITTED", "LOST", "NOT_INTERESTED"].includes(l.stage)
        ).length;
        const courseAdmittedLeads = courseLeads.filter((l) => l.stage === "ADMITTED").length;
        const courseBatches = batches.filter((b) => b.courseId === c.id);
        const totalCap = courseBatches.reduce((s, b) => s + b.capacity, 0);
        const totalEnrolled = courseEnrolls.length;
        const occupancyPct = totalCap > 0 ? Math.round((totalEnrolled / totalCap) * 100) : 0;
        const conversionPct =
          courseLeads.length > 0 ? Math.round((courseAdmittedLeads / courseLeads.length) * 100) : 0;
        const revenueInr = Math.round((revenueByCourse.get(c.id) || 0) / 100);
        const projectedDemand = Math.round(
          courseOpenLeads * Math.max(0.2, historicalConvRate || 0.25) +
            admissions.filter((a) => a.courseId === c.id && a.createdAt >= thirtyDaysAgo).length
        );

        return {
          courseId: c.id,
          code: c.code,
          title: c.title,
          category: c.category,
          isActive: c.isActive,
          enrolledCount: totalEnrolled,
          completedCount: completed,
          completionRatePct: totalEnrolled > 0 ? Math.round((completed / totalEnrolled) * 100) : 0,
          activeBatchesCount: courseBatches.length,
          occupancyPct,
          openLeads: courseOpenLeads,
          conversionPct,
          revenueInr,
          projectedNextMonthDemand: projectedDemand
        };
      });

      const mostEnrolledCourses = [...coursePerformance]
        .sort((a, b) => b.enrolledCount - a.enrolledCount || b.revenueInr - a.revenueInr)
        .slice(0, 6);
      const leastEnrolledActiveCourses = [...coursePerformance]
        .filter((c) => c.isActive)
        .sort((a, b) => a.enrolledCount - b.enrolledCount)
        .slice(0, 6);

      // C. Batch Capacity Alerts (advisory only — never auto-created)
      const capacityAlerts: Array<{
        batchId: string;
        batchCode: string;
        batchName: string;
        courseId: string;
        courseTitle: string;
        enrolled: number;
        capacity: number;
        occupancyPct: number;
        openPipelineLeads: number;
        severity: "CRITICAL" | "WARNING" | "INFO";
        advisoryMessage: string;
      }> = [];

      for (const b of batches) {
        if (b.isPaused || ["CANCELLED", "CLOSED"].includes(b.status)) continue;
        const enrolled = b._count.enrollments;
        const occ = b.capacity > 0 ? Math.round((enrolled / b.capacity) * 100) : 0;
        const courseOpenLeads = leads.filter(
          (l) => l.interestedCourseId === b.courseId && !["ADMITTED", "LOST", "NOT_INTERESTED"].includes(l.stage)
        ).length;

        if (occ >= 100) {
          capacityAlerts.push({
            batchId: b.id,
            batchCode: b.code,
            batchName: b.name,
            courseId: b.courseId,
            courseTitle: b.course.title,
            enrolled,
            capacity: b.capacity,
            occupancyPct: occ,
            openPipelineLeads: courseOpenLeads,
            severity: "CRITICAL",
            advisoryMessage: `${b.course.title} (${b.code}) reached 100% capacity (${enrolled}/${b.capacity}). Verify or prepare next overflow batch.`
          });
        } else if (occ >= 75 || (enrolled + courseOpenLeads >= b.capacity && courseOpenLeads > 0)) {
          capacityAlerts.push({
            batchId: b.id,
            batchCode: b.code,
            batchName: b.name,
            courseId: b.courseId,
            courseTitle: b.course.title,
            enrolled,
            capacity: b.capacity,
            occupancyPct: occ,
            openPipelineLeads: courseOpenLeads,
            severity: "WARNING",
            advisoryMessage: `${b.course.title} (${b.code}) is at ${enrolled}/${b.capacity} (${occ}%) with ${courseOpenLeads} active CRM leads — consider preparing another batch.`
          });
        }
      }

      // D. Student Academic Risk Insights (attendance < 75%, overdue/pending assignments, low marks < 50%)
      const attByEnrollment = new Map<string, { total: number; present: number }>();
      for (const a of attendances) {
        const cur = attByEnrollment.get(a.enrollmentId) || { total: 0, present: 0 };
        cur.total += 1;
        if (a.status === "PRESENT" || a.status === "LATE") cur.present += 1;
        attByEnrollment.set(a.enrollmentId, cur);
      }

      const subByEnrollment = new Map<
        string,
        { pendingOrOverdue: number; overdueCount: number; scoreSum: number; maxSum: number }
      >();
      for (const s of submissions) {
        const cur = subByEnrollment.get(s.enrollmentId) || {
          pendingOrOverdue: 0,
          overdueCount: 0,
          scoreSum: 0,
          maxSum: 0
        };
        const isOverdue =
          s.status === "OVERDUE" || ((s.status === "NEW" || s.status === "PENDING") && s.assignment.dueDate < now);
        if (["NEW", "PENDING", "OVERDUE", "RESUBMISSION_REQUIRED"].includes(s.status)) {
          cur.pendingOrOverdue += 1;
        }
        if (isOverdue) cur.overdueCount += 1;
        if (typeof s.marks === "number" && s.assignment.totalMarks > 0) {
          cur.scoreSum += s.marks;
          cur.maxSum += s.assignment.totalMarks;
        }
        subByEnrollment.set(s.enrollmentId, cur);
      }

      const studentInsights: Array<{
        studentId: string;
        studentCode: string | null;
        fullName: string;
        email: string;
        courseTitle: string;
        batchCode: string | null;
        attendancePct: number | null;
        pendingAssignments: number;
        overdueAssignments: number;
        averageScorePct: number | null;
        riskFlags: string[];
      }> = [];

      for (const e of enrollments) {
        const att = attByEnrollment.get(e.id);
        const sub = subByEnrollment.get(e.id);
        const attPct = att && att.total > 0 ? Math.round((att.present / att.total) * 100) : null;
        const avgScorePct = sub && sub.maxSum > 0 ? Math.round((sub.scoreSum / sub.maxSum) * 100) : null;
        const flags: string[] = [];

        if (attPct !== null && attPct < 75) flags.push(`Low Attendance (${attPct}%)`);
        if (sub && sub.overdueCount > 0) flags.push(`${sub.overdueCount} Overdue Assignment(s)`);
        else if (sub && sub.pendingOrOverdue >= 2) flags.push(`${sub.pendingOrOverdue} Pending Assignments`);
        if (avgScorePct !== null && avgScorePct < 50) flags.push(`Low Eval Score (${avgScorePct}%)`);

        if (flags.length > 0) {
          studentInsights.push({
            studentId: e.studentId,
            studentCode: e.student.studentCode,
            fullName: e.student.user.fullName,
            email: e.student.user.email,
            courseTitle: e.course.title,
            batchCode: e.batch?.code || null,
            attendancePct: attPct,
            pendingAssignments: sub?.pendingOrOverdue || 0,
            overdueAssignments: sub?.overdueCount || 0,
            averageScorePct: avgScorePct,
            riskFlags: flags
          });
        }
      }

      // E. Teacher Insights (workload, batch reach, pending evaluations)
      const teacherInsights = teachers.map((t) => {
        const assignedBatches = t.allocations.length;
        const assignedStudents = t.allocations.reduce((sum, al) => sum + al.batch._count.enrollments, 0);
        const tSubs = submissions.filter((s) => s.assignment.teacherId === t.id);
        const awaitingEval = tSubs.filter((s) => ["SUBMITTED", "LATE"].includes(s.status)).length;
        const evaluated = tSubs.filter((s) => s.status === "EVALUATED").length;
        const totalTurnedIn = awaitingEval + evaluated;
        return {
          teacherId: t.id,
          teacherCode: t.teacherCode,
          fullName: t.user.fullName,
          email: t.user.email,
          status: t.user.status,
          specialization: t.specialization,
          assignedBatches,
          assignedStudents,
          awaitingEvaluation: awaitingEval,
          evaluatedSubmissions: evaluated,
          evaluationCompletionPct: totalTurnedIn > 0 ? Math.round((evaluated / totalTurnedIn) * 100) : 100
        };
      });

      return {
        generatedAt: now.toISOString(),
        dataSufficiency: {
          sampleSize,
          confidence: forecastConfidence,
          note:
            forecastConfidence === "LOW_CONFIDENCE_LIMITED_HISTORY"
              ? "Limited historical volume in DB: showing live descriptive metrics and conservative pipeline estimates (predictions are low-confidence until >= 10–30 records exist)."
              : "Computed directly from live Neon PostgreSQL historical admissions, enrollments, attendance, and submission telemetry."
        },
        admissionForecasting: {
          admissionsLast30Days: admLast30,
          admissionsPrev30Days: admPrev30,
          activePipelineLeads,
          historicalConversionRatePct: Math.round(historicalConvRate * 100),
          projectedNextMonthAdmissions,
          confidence: forecastConfidence
        },
        capacityAlerts,
        coursePerformance: {
          mostEnrolled: mostEnrolledCourses,
          leastEnrolledActive: leastEnrolledActiveCourses,
          all: coursePerformance
        },
        studentInsights: studentInsights.slice(0, 50),
        teacherInsights
      };
    });

    return res.json(insights);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to generate AI insights" });
  }
});
