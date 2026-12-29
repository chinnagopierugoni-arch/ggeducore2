import { Router } from "express";
import { PrismaClient, PortalType } from "@prisma/client";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import { z } from "zod";
import { requireAuth } from "../middleware/auth";

const prisma = new PrismaClient();
export const authRouter = Router();

const ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || "dev_access_secret";
const REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || "dev_refresh_secret";

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  portal: z.enum(["STUDENT", "CRM", "HRM", "ADMIN"])
});

authRouter.post("/login", async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid credentials format" });
  }

  const { email, password, portal } = parsed.data;
  const user = await prisma.user.findUnique({
    where: { email: email.toLowerCase() },
    include: { roles: { include: { role: true } }, employee: true, student: true }
  });

  if (!user || user.status !== "ACTIVE" || user.deletedAt) {
    return res.status(401).json({ error: "Invalid credentials or inactive account" });
  }

  const validPassword = await bcrypt.compare(password, user.passwordHash);
  if (!validPassword) {
    return res.status(401).json({ error: "Invalid credentials" });
  }

  const roleNames = user.roles.map((ur) => ur.role.name);

  // Portal-specific authorization check
  if (portal === "CRM" && !user.employee?.allowCrm && !roleNames.includes("SUPER_ADMIN")) {
    return res.status(403).json({ error: "CRM portal access not authorized" });
  }
  if (portal === "HRM" && !user.employee?.allowHrm && !roleNames.includes("SUPER_ADMIN")) {
    return res.status(403).json({ error: "HRM portal access not authorized" });
  }
  if (portal === "ADMIN" && !roleNames.includes("SUPER_ADMIN")) {
    return res.status(403).json({ error: "Super Admin access required" });
  }
  if (portal === "STUDENT" && !user.student && !roleNames.includes("SUPER_ADMIN")) {
    return res.status(403).json({ error: "Student account required" });
  }

  const accessToken = jwt.sign(
    { userId: user.id, email: user.email, roles: roleNames, portal },
    ACCESS_SECRET,
    { expiresIn: "15m" }
  );

  const refreshToken = crypto.randomBytes(48).toString("hex");
  await prisma.session.create({
    data: {
      userId: user.id,
      refreshToken,
      portal: portal as PortalType,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
    }
  });

  await prisma.auditLog.create({
    data: { userId: user.id, action: "LOGIN_SUCCESS", portal: portal as PortalType, ipAddress: req.ip }
  });

  res.cookie("access_token", accessToken, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" });
  res.cookie("refresh_token", refreshToken, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" });

  res.json({
    user: { id: user.id, email: user.email, fullName: user.fullName, roles: roleNames, portal }
  });
});

authRouter.post("/logout", requireAuth, async (req, res) => {
  const refreshToken = req.cookies?.refresh_token;
  if (refreshToken) {
    await prisma.session.updateMany({ where: { refreshToken }, data: { revoked: true } });
  }
  res.clearCookie("access_token");
  res.clearCookie("refresh_token");
  res.json({ ok: true });
});

authRouter.get("/me", requireAuth, (req, res) => {
  res.json({ user: req.auth });
});
