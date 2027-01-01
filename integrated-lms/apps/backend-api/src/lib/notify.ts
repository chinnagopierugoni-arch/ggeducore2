import { PortalType } from "@prisma/client";
import { prisma } from "./prisma";

export const ALL_SYSTEM_ROLES = [
  { name: "SUPER_ADMIN", description: "Full system control, settings, permissions and audit logs" },
  { name: "INSTITUTION_ADMIN", description: "Institution academic, batch, course and admissions management" },
  { name: "CRM_MANAGER", description: "Lead pipeline management and admission approvals" },
  { name: "CRM_EXECUTIVE", description: "Enquiries, follow-ups, counselling and lead tracking" },
  { name: "HR_MANAGER", description: "Employee & teacher registration, leave approvals and payroll" },
  { name: "HR_EXECUTIVE", description: "Employee attendance, onboarding and HR records" },
  { name: "TEACHER", description: "Assigned courses, batches, assignments, evaluation and attendance" },
  { name: "STUDENT", description: "Enrolled courses, batch assignments, submissions and results" },
  { name: "FINANCE", description: "Fees, invoices, payments and revenue reports" }
];

let defaultsEnsured = false;
let ensurePromise: Promise<void> | null = null;

export async function ensureSystemDefaults() {
  if (defaultsEnsured) return;
  if (ensurePromise) return ensurePromise;

  ensurePromise = (async () => {
    try {
      await Promise.all([
        ...ALL_SYSTEM_ROLES.map((r) =>
          prisma.role.upsert({
            where: { name: r.name },
            update: { description: r.description },
            create: r
          })
        ),
        ...["Academics", "Admissions & CRM", "Human Resources", "Administration & Finance"].map((name) =>
          prisma.department.upsert({ where: { name }, update: {}, create: { name } })
        ),
        ...[
          "Instructor",
          "Senior Faculty",
          "CRM Executive",
          "CRM Manager",
          "HR Executive",
          "HR Manager",
          "Finance Officer",
          "System Administrator"
        ].map((title) => prisma.designation.upsert({ where: { title }, update: {}, create: { title } }))
      ]);
      defaultsEnsured = true;
    } finally {
      ensurePromise = null;
    }
  })();

  return ensurePromise;
}

export function auditAction(params: {
  userId?: string | null;
  action: string;
  portal?: PortalType;
  ipAddress?: string;
  metadata?: Record<string, any>;
}): Promise<void> {
  // Non-blocking audit dispatch so login and dashboard requests never stall on cross-region logging
  return prisma.auditLog
    .create({
      data: {
        userId: params.userId || null,
        action: params.action,
        portal: params.portal,
        ipAddress: params.ipAddress,
        metadata: params.metadata || undefined
      }
    })
    .then(() => undefined)
    .catch((err) => {
      console.error("Audit log insert failed:", err);
    });
}

export async function notifyUsers(
  userIds: string[],
  payload: { title: string; message: string; type?: string; link?: string }
) {
  const uniqueIds = Array.from(new Set(userIds.filter(Boolean)));
  if (uniqueIds.length === 0) return;

  try {
    await prisma.notification.createMany({
      data: uniqueIds.map((userId) => ({
        userId,
        title: payload.title,
        message: payload.message,
        type: payload.type || "INFO",
        link: payload.link
      }))
    });
  } catch (err) {
    console.error("Notification dispatch failed:", err);
  }
}

export async function distributePublishedAssignment(assignmentId: string, batchIds: string[]) {
  if (batchIds.length === 0) return { distributedCount: 0, studentUserIds: [] as string[] };

  const assignment = await prisma.assignment.findUnique({
    where: { id: assignmentId },
    include: { course: true }
  });
  if (!assignment) return { distributedCount: 0, studentUserIds: [] as string[] };

  const activeEnrollments = await prisma.enrollment.findMany({
    where: {
      batchId: { in: batchIds },
      status: "ACTIVE"
    },
    include: {
      student: { include: { user: { select: { id: true, status: true, deletedAt: true } } } }
    }
  });

  const eligible = activeEnrollments.filter(
    (e) => e.student.user.status === "ACTIVE" && !e.student.user.deletedAt
  );

  if (eligible.length > 0) {
    await prisma.assignmentSubmission.createMany({
      data: eligible.map((e) => ({
        assignmentId,
        studentId: e.studentId,
        enrollmentId: e.id,
        status: "NEW"
      })),
      skipDuplicates: true
    });

    await notifyUsers(
      eligible.map((e) => e.student.userId),
      {
        title: `New Assignment: ${assignment.title}`,
        message: `${assignment.course.title} · Due ${assignment.dueDate.toISOString().slice(0, 10)} (${assignment.totalMarks} marks)`,
        type: "ASSIGNMENT",
        link: "/portals/student/dashboard"
      }
    );
  }

  return {
    distributedCount: eligible.length,
    studentUserIds: eligible.map((e) => e.student.userId)
  };
}
