import { Router } from "express";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { z } from "zod";
import { requireAuth, requireRole } from "../middleware/auth";

const prisma = new PrismaClient();
export const hrmRouter = Router();

hrmRouter.use(requireAuth, requireRole("HR_MANAGER", "SUPER_ADMIN"));

const createEmployeeSchema = z.object({
  fullName: z.string().min(2),
  email: z.string().email(),
  departmentId: z.string().uuid(),
  designationId: z.string().uuid(),
  allowCrm: z.boolean().default(false),
  allowHrm: z.boolean().default(false)
});

hrmRouter.get("/employees", async (_req, res) => {
  const employees = await prisma.employee.findMany({
    include: { user: { select: { id: true, email: true, fullName: true, status: true } }, department: true, designation: true }
  });
  res.json({ employees });
});

hrmRouter.post("/employees", async (req, res) => {
  const parsed = createEmployeeSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid employee payload" });

  const d = parsed.data;
  const employeeCode = `EMP-${crypto.randomInt(10000, 99999)}`;
  const tempHash = await bcrypt.hash(crypto.randomBytes(24).toString("hex"), 12);

  const created = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: { email: d.email.toLowerCase(), fullName: d.fullName, passwordHash: tempHash, status: "PENDING" }
    });
    const employee = await tx.employee.create({
      data: {
        userId: user.id,
        employeeCode,
        departmentId: d.departmentId,
        designationId: d.designationId,
        allowCrm: d.allowCrm,
        allowHrm: d.allowHrm
      }
    });
    await tx.auditLog.create({
      data: { userId: req.auth?.userId, action: "EMPLOYEE_CREATED", portal: "HRM", metadata: { employeeCode } }
    });
    return employee;
  });

  res.status(201).json({ employee: created, message: "Employee created. Activation invite queued." });
});

hrmRouter.patch("/employees/:id/deactivate", async (req, res) => {
  const emp = await prisma.employee.findUnique({ where: { id: req.params.id } });
  if (!emp) return res.status(404).json({ error: "Employee not found" });

  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id: emp.userId }, data: { status: "DEACTIVATED" } });
    await tx.session.updateMany({ where: { userId: emp.userId }, data: { revoked: true } });
    await tx.employee.update({ where: { id: emp.id }, data: { allowCrm: false, allowHrm: false } });
    await tx.auditLog.create({
      data: { userId: req.auth?.userId, action: "EMPLOYEE_DEACTIVATED", portal: "HRM", metadata: { employeeId: emp.id } }
    });
  });

  res.json({ ok: true, message: "Employee deactivated and all active sessions revoked." });
});
