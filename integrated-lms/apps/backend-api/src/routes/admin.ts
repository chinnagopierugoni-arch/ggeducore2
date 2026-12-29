import { Router } from "express";
import { PrismaClient } from "@prisma/client";
import { requireAuth, requireRole } from "../middleware/auth";

const prisma = new PrismaClient();
export const adminRouter = Router();

adminRouter.use(requireAuth, requireRole("SUPER_ADMIN"));

adminRouter.get("/overview", async (_req, res) => {
  const [students, employees, courses, activeEnrollments, successfulPayments] = await Promise.all([
    prisma.student.count(),
    prisma.employee.count(),
    prisma.course.count(),
    prisma.enrollment.count({ where: { status: "ACTIVE" } }),
    prisma.payment.count({ where: { status: "SUCCESS" } })
  ]);
  res.json({ students, employees, courses, activeEnrollments, successfulPayments });
});

adminRouter.get("/audit-logs", async (_req, res) => {
  const logs = await prisma.auditLog.findMany({
    orderBy: { createdAt: "desc" },
    take: 100,
    include: { user: { select: { email: true, fullName: true } } }
  });
  res.json({ logs });
});
