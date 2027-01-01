import type { Prisma } from "@prisma/client";
import { parseMonthLabel, buildStartAndEndDates } from "./monthlyBatch";

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const ELIGIBLE_OPEN_STATUSES = ["OPEN", "ACTIVE", "UPCOMING"];

function makeCoursePrefix(code: string | null | undefined, title: string): string {
  const cleaned = (code || title.replace(/[^a-zA-Z0-9]/g, "")).toUpperCase().replace(/[^A-Z0-9]/g, "");
  return (cleaned.slice(0, 5) || "CRS").toUpperCase();
}

export function buildSequentialBatchIdentity(params: {
  courseCode?: string | null;
  courseTitle: string;
  intakeMonth?: string;
  sequence: number;
  durationMonths: number;
}) {
  const { year, month, monthLabel } = parseMonthLabel(params.intakeMonth);
  const monthAbbr = MONTH_NAMES[month - 1];
  const yrShort = String(year).slice(-2);
  const seqStr = String(params.sequence).padStart(2, "0");
  const prefix = makeCoursePrefix(params.courseCode, params.courseTitle);
  const { startDate, endDate } = buildStartAndEndDates(year, month, params.durationMonths || 3, 5);
  return {
    intakeMonth: monthLabel,
    batchSequence: params.sequence,
    name: `${monthAbbr} ${year} · Batch ${seqStr}`,
    code: `${prefix}-${monthAbbr.toUpperCase()}${yrShort}-${seqStr}`,
    startDate,
    endDate
  };
}

/**
 * Serializes per-course batch lookup/overflow inside an active Prisma transaction
 * using `SELECT ... FOR UPDATE` on the Course row so concurrent enrollments
 * can never overshoot batch capacity or generate duplicate sequential batches.
 */
export async function allocateBatchForCourse(
  tx: Prisma.TransactionClient,
  params: {
    courseId: string;
    preferredBatchId?: string | null;
    allowAutoOverflow?: boolean;
  }
) {
  const lockedCourses = await tx.$queryRaw<
    Array<{
      id: string;
      code: string | null;
      title: string;
      durationMonths: number;
      enableMonthlyIntake: boolean;
      intakeCapacity: number;
      defaultSchedule: string;
      defaultMode: string;
      isActive: boolean;
      archivedAt: Date | null;
      deletedAt: Date | null;
    }>
  >`
    SELECT id, "code", "title", "durationMonths", "enableMonthlyIntake", "intakeCapacity",
           "defaultSchedule", "defaultMode", "isActive", "archivedAt", "deletedAt"
    FROM "Course"
    WHERE id = ${params.courseId}
    FOR UPDATE
  `;

  const course = lockedCourses[0];
  if (!course || course.deletedAt || course.archivedAt || !course.isActive) {
    throw new Error("Course is inactive or archived and cannot accept new enrollments.");
  }

  // Gather active enrollment counts per batch inside the same transaction
  const allBatches = await tx.batch.findMany({
    where: {
      courseId: course.id,
      archivedAt: null
    },
    orderBy: [{ startDate: "asc" }, { intakeMonth: "asc" }, { batchSequence: "asc" }, { createdAt: "asc" }],
    include: {
      _count: {
        select: {
          enrollments: { where: { status: "ACTIVE" } }
        }
      }
    }
  });

  // 1. Check explicitly requested batch first if supplied
  if (params.preferredBatchId) {
    const preferred = allBatches.find((b) => b.id === params.preferredBatchId);
    if (!preferred) {
      throw new Error("Selected batch does not belong to this course.");
    }
    if (preferred.isPaused || !ELIGIBLE_OPEN_STATUSES.includes(preferred.status)) {
      if (!params.allowAutoOverflow) {
        throw new Error(`Batch ${preferred.code} is ${preferred.status} and cannot accept admissions.`);
      }
    } else if (preferred._count.enrollments < preferred.capacity) {
      return { course, batch: preferred, createdOverflowBatch: null as any };
    } else {
      // Mark full cleanly if needed
      if (preferred.status !== "FULL") {
        await tx.batch.update({ where: { id: preferred.id }, data: { status: "FULL" } });
      }
      if (!params.allowAutoOverflow) {
        throw new Error(`Batch ${preferred.code} is FULL (${preferred._count.enrollments}/${preferred.capacity}).`);
      }
    }
  }

  // 2. Automatically pick earliest OPEN/ACTIVE/UPCOMING non-paused batch with available seats
  const eligible = allBatches.find(
    (b) => !b.isPaused && ELIGIBLE_OPEN_STATUSES.includes(b.status) && b._count.enrollments < b.capacity
  );
  if (eligible) {
    return { course, batch: eligible, createdOverflowBatch: null as any };
  }

  // 3. No available batch exists yet (or all open batches reached capacity) -> open next sequential batch
  const latestWithMonth = [...allBatches]
    .reverse()
    .find((b) => Boolean(b.intakeMonth));
  const { monthLabel } = parseMonthLabel(latestWithMonth?.intakeMonth || undefined);
  const sameMonthBatches = allBatches.filter((b) => b.intakeMonth === monthLabel);
  const nextSeq = sameMonthBatches.reduce((max, b) => Math.max(max, b.batchSequence || 1), 0) + 1;

  const identity = buildSequentialBatchIdentity({
    courseCode: course.code,
    courseTitle: course.title,
    intakeMonth: monthLabel,
    sequence: nextSeq,
    durationMonths: course.durationMonths || 3
  });

  // Guard against any custom batch reusing the exact generated code
  const codeCollision = await tx.batch.findUnique({ where: { code: identity.code }, select: { id: true } });
  const finalCode = codeCollision ? `${identity.code}-${Date.now().toString().slice(-3)}` : identity.code;

  const now = new Date();
  const initialStatus = identity.startDate <= now ? "ACTIVE" : "OPEN";

  const overflowBatch = await tx.batch.create({
    data: {
      courseId: course.id,
      name: identity.name,
      code: finalCode,
      schedule: course.defaultSchedule || "Morning · 9:00 AM – 11:00 AM",
      mode: course.defaultMode || "ONLINE",
      capacity: Math.max(1, course.intakeCapacity || 50),
      intakeMonth: identity.intakeMonth,
      batchSequence: identity.batchSequence,
      startDate: identity.startDate,
      endDate: identity.endDate,
      status: initialStatus
    },
    include: {
      _count: {
        select: { enrollments: { where: { status: "ACTIVE" } } }
      }
    }
  });

  return { course, batch: overflowBatch, createdOverflowBatch: overflowBatch };
}

/**
 * Updates batch status to FULL when enrolled count >= capacity,
 * or re-opens a FULL batch if an authorized transfer freed a seat.
 * Also optionally pre-opens the next monthly batch if configured and no open seats remain.
 */
export async function syncBatchCapacityStatus(
  tx: Prisma.TransactionClient,
  batchId: string,
  options?: { autoCreateNextWhenFull?: boolean; knownEnrolledAfterInsert?: number; knownCapacity?: number; knownStatus?: string }
) {
  if (
    options?.knownEnrolledAfterInsert !== undefined &&
    options?.knownCapacity !== undefined &&
    options?.knownEnrolledAfterInsert < options.knownCapacity &&
    options.knownStatus !== "FULL"
  ) {
    return null;
  }

  const batch = await tx.batch.findUnique({
    where: { id: batchId },
    include: {
      course: true,
      _count: { select: { enrollments: { where: { status: "ACTIVE" } } } }
    }
  });
  if (!batch) return null;

  const enrolledCount = batch._count.enrollments;

  if (enrolledCount >= batch.capacity && ELIGIBLE_OPEN_STATUSES.includes(batch.status)) {
    const updated = await tx.batch.update({
      where: { id: batch.id },
      data: { status: "FULL" }
    });

    if (options?.autoCreateNextWhenFull && batch.course.enableMonthlyIntake && batch.course.isActive && !batch.course.archivedAt) {
      const otherOpen = await tx.batch.findFirst({
        where: {
          courseId: batch.courseId,
          id: { not: batch.id },
          isPaused: false,
          archivedAt: null,
          status: { in: ELIGIBLE_OPEN_STATUSES }
        }
      });
      if (!otherOpen) {
        const { monthLabel } = parseMonthLabel(batch.intakeMonth || undefined);
        const existingSeqs = await tx.batch.findMany({
          where: { courseId: batch.courseId, intakeMonth: monthLabel },
          select: { batchSequence: true }
        });
        const nextSeq = existingSeqs.reduce((m, r) => Math.max(m, r.batchSequence || 1), 0) + 1;
        const identity = buildSequentialBatchIdentity({
          courseCode: batch.course.code,
          courseTitle: batch.course.title,
          intakeMonth: monthLabel,
          sequence: nextSeq,
          durationMonths: batch.course.durationMonths || 3
        });
        const codeExists = await tx.batch.findUnique({ where: { code: identity.code }, select: { id: true } });
        const finalCode = codeExists ? `${identity.code}-${Date.now().toString().slice(-3)}` : identity.code;
        await tx.batch.create({
          data: {
            courseId: batch.courseId,
            name: identity.name,
            code: finalCode,
            schedule: batch.schedule,
            mode: batch.mode,
            capacity: batch.course.intakeCapacity || batch.capacity,
            intakeMonth: identity.intakeMonth,
            batchSequence: identity.batchSequence,
            startDate: identity.startDate,
            endDate: identity.endDate,
            status: identity.startDate <= new Date() ? "ACTIVE" : "OPEN"
          }
        });
      }
    }
    return updated;
  }

  if (enrolledCount < batch.capacity && batch.status === "FULL" && !batch.isPaused) {
    return tx.batch.update({
      where: { id: batch.id },
      data: { status: batch.startDate <= new Date() ? "ACTIVE" : "OPEN" }
    });
  }

  return batch;
}
