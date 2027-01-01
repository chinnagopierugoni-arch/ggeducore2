import { PortalType } from "@prisma/client";
import { prisma } from "./prisma";
import { auditAction, notifyUsers } from "./notify";

const ADMIN_ROLE_NAMES = ["SUPER_ADMIN", "INSTITUTION_ADMIN"];

export function getAsiaKolkataDateParts(date: Date = new Date()): {
  year: number;
  month: number;
  day: number;
  monthLabel: string;
} {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(date);

  const map: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== "literal") map[p.type] = p.value;
  }
  const year = Number(map.year);
  const month = Number(map.month);
  const day = Number(map.day);
  const monthLabel = `${map.year}-${map.month}`;
  return { year, month, day, monthLabel };
}

export function getDefaultIntakeMonth(now: Date = new Date()): string {
  const ist = getAsiaKolkataDateParts(now);
  // On or before the 5th of the current month -> generate current month intake; after 5th -> upcoming month
  if (ist.day <= 5) return ist.monthLabel;
  const nextMonth = ist.month === 12 ? 1 : ist.month + 1;
  const nextYear = ist.month === 12 ? ist.year + 1 : ist.year;
  return `${nextYear}-${String(nextMonth).padStart(2, "0")}`;
}

export function parseMonthLabel(monthLabel?: string): {
  year: number;
  month: number;
  monthLabel: string;
} {
  if (monthLabel && /^\d{4}-(0[1-9]|1[0-2])$/.test(monthLabel.trim())) {
    const [y, m] = monthLabel.trim().split("-").map(Number);
    return { year: y, month: m, monthLabel: `${y}-${String(m).padStart(2, "0")}` };
  }
  const fallback = getDefaultIntakeMonth();
  const [y, m] = fallback.split("-").map(Number);
  return { year: y, month: m, monthLabel: fallback };
}

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function buildStartAndEndDates(
  year: number,
  month: number,
  durationMonths: number,
  dayOfMonth: number = 5
): { startDate: Date; endDate: Date } {
  const safeDay = Math.max(1, Math.min(28, dayOfMonth));
  // 09:00 AM Asia/Kolkata == 03:30 UTC
  const startDate = new Date(Date.UTC(year, month - 1, safeDay, 3, 30, 0));
  const endDate = new Date(Date.UTC(year, month - 1 + Math.max(1, durationMonths), safeDay, 12, 30, 0));
  return { startDate, endDate };
}

export async function previewMonthlyBatches(monthLabelInput?: string, dayOverride?: number) {
  const { year, month, monthLabel } = parseMonthLabel(monthLabelInput);
  const targetDay = dayOverride && dayOverride >= 1 && dayOverride <= 28 ? dayOverride : 5;
  const monthName = MONTH_NAMES[month - 1];

  const courses = await prisma.course.findMany({
    where: { isActive: true, enableMonthlyIntake: true, archivedAt: null, deletedAt: null },
    orderBy: { title: "asc" },
    include: {
      batches: {
        where: { intakeMonth: monthLabel, batchSequence: 1, archivedAt: null },
        take: 1
      }
    }
  });

  const istToday = getAsiaKolkataDateParts();
  const isStarted =
    istToday.year > year ||
    (istToday.year === year && istToday.month > month) ||
    (istToday.year === year && istToday.month === month && istToday.day >= targetDay);

  return {
    monthLabel,
    intakeDay: targetDay,
    timezone: "Asia/Kolkata",
    willAutoActivate: isStarted,
    preview: courses.map((c) => {
      const existing = c.batches[0] || null;
      const prefix = (c.code || c.title.replace(/[^a-zA-Z0-9]/g, "").slice(0, 5) || "CRS").toUpperCase();
      const monthAbbr = monthName.toUpperCase();
      const yrShort = String(year).slice(-2);
      const { startDate, endDate } = buildStartAndEndDates(year, month, c.durationMonths || 3, targetDay);
      return {
        courseId: c.id,
        courseTitle: c.title,
        courseCode: c.code,
        durationMonths: c.durationMonths || 3,
        proposedBatchName: `${monthName} ${year} · Batch 01`,
        proposedCode: `${prefix}-${monthAbbr}${yrShort}-01`,
        startDate,
        endDate,
        capacity: c.intakeCapacity || 50,
        schedule: c.defaultSchedule || "Morning · 9:00 AM – 11:00 AM",
        mode: c.defaultMode || "ONLINE",
        alreadyExists: Boolean(existing),
        existingBatch: existing
          ? { id: existing.id, name: existing.name, code: existing.code, status: existing.status, startDate: existing.startDate }
          : null
      };
    })
  };
}

export async function generateMonthlyBatches(options?: {
  monthLabel?: string;
  dayOverride?: number;
  actorUserId?: string;
  exceptionNote?: string;
}) {
  const { monthLabel, intakeDay, willAutoActivate, preview } = await previewMonthlyBatches(
    options?.monthLabel,
    options?.dayOverride
  );

  const createdBatches: any[] = [];
  const skippedCourses: string[] = [];

  for (const item of preview) {
    if (item.alreadyExists) {
      skippedCourses.push(item.courseTitle);
      continue;
    }

    const batch = await prisma.batch.upsert({
      where: {
        courseId_intakeMonth_batchSequence: {
          courseId: item.courseId,
          intakeMonth: monthLabel,
          batchSequence: 1
        }
      },
      update: {},
      create: {
        courseId: item.courseId,
        name: item.proposedBatchName,
        code: item.proposedCode,
        schedule: item.schedule,
        mode: item.mode,
        capacity: item.capacity,
        intakeMonth: monthLabel,
        batchSequence: 1,
        startDate: item.startDate,
        endDate: item.endDate,
        exceptionNote: options?.exceptionNote || null,
        status: willAutoActivate ? "ACTIVE" : "OPEN"
      },
      include: { course: true }
    });
    createdBatches.push(batch);
  }

  // Activate any UPCOMING batches whose intake startDate has now arrived in Asia/Kolkata
  const now = new Date();
  const activated = await prisma.batch.updateMany({
    where: {
      status: "UPCOMING",
      isPaused: false,
      startDate: { lte: now }
    },
    data: { status: "ACTIVE" }
  });

  if (createdBatches.length > 0) {
    const admins = await prisma.user.findMany({
      where: { roles: { some: { role: { name: { in: ADMIN_ROLE_NAMES } } } } },
      select: { id: true }
    });
    await notifyUsers(
      admins.map((a) => a.id),
      {
        title: `Monthly Intake Batches Generated (${monthLabel})`,
        message: `${createdBatches.length} batch(es) scheduled for the ${intakeDay}th (${monthLabel}) in Asia/Kolkata timezone.`,
        type: "BATCH",
        link: "/portals/admin/dashboard"
      }
    );

    await auditAction({
      userId: options?.actorUserId || null,
      action: "MONTHLY_BATCHES_GENERATED",
      portal: PortalType.ADMIN,
      metadata: {
        monthLabel,
        intakeDay,
        createdCount: createdBatches.length,
        activatedCount: activated.count
      }
    });
  }

  return {
    monthLabel,
    intakeDay,
    createdCount: createdBatches.length,
    skippedCount: skippedCourses.length,
    activatedCount: activated.count,
    createdBatches
  };
}

let schedulerTimer: NodeJS.Timeout | null = null;

export function startMonthlyBatchScheduler(): void {
  if (schedulerTimer) return;
  const runTick = async () => {
    try {
      const ist = getAsiaKolkataDateParts();
      // Always maintain current month (on/after 5th) AND upcoming month on 5th cycle idempotently
      await generateMonthlyBatches({ monthLabel: ist.monthLabel });
      if (ist.day >= 25 || ist.day <= 5) {
        await generateMonthlyBatches({ monthLabel: getDefaultIntakeMonth() });
      }
    } catch (err: any) {
      console.error("Monthly batch scheduler tick warning:", err?.message || err);
    }
  };

  void runTick();
  schedulerTimer = setInterval(() => void runTick(), 12 * 60 * 60 * 1000);
  schedulerTimer.unref();
}
