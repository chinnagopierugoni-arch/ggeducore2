import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { prisma } from "../lib/prisma";

export type AuthPortal = "STUDENT" | "CRM" | "HRM" | "TEACHER" | "ADMIN";

export interface AuthPayload {
  userId: string;
  email: string;
  roles: string[];
  portal: AuthPortal;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthPayload;
    }
  }
}

const ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || "dev_access_secret";

export const ADMIN_ROLES = ["SUPER_ADMIN", "INSTITUTION_ADMIN"];

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const token = req.cookies?.access_token || req.headers.authorization?.replace("Bearer ", "");
  if (!token) {
    return res.status(401).json({ error: "Authentication required" });
  }
  try {
    const payload = jwt.verify(token, ACCESS_SECRET) as AuthPayload;
    // Verify live account status & roles from database so suspended/deactivated users are blocked immediately
    const user = await prisma.user.findUnique({
      where: { id: payload.userId },
      select: {
        id: true,
        email: true,
        status: true,
        deletedAt: true,
        roles: { include: { role: true } }
      }
    });
    if (!user || user.status !== "ACTIVE" || user.deletedAt) {
      return res.status(401).json({ error: "Account is inactive or suspended" });
    }
    const dbRoles = user.roles.map((r) => r.role.name);
    req.auth = {
      ...payload,
      roles: dbRoles.length > 0 ? dbRoles : payload.roles
    };
    next();
  } catch {
    return res.status(401).json({ error: "Invalid or expired session" });
  }
}

export function requireRole(...allowedRoles: string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.auth) return res.status(401).json({ error: "Unauthorized" });
    const hasRole = req.auth.roles.some((r) => allowedRoles.includes(r));
    if (!hasRole) {
      return res.status(403).json({ error: "Forbidden: insufficient permissions" });
    }
    next();
  };
}
