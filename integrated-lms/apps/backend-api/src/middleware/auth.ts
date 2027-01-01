import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { prisma } from "../lib/prisma";
import { invalidateCachePrefix } from "../lib/cache";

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

// Short 15s TTL auth cache prevents redundant 3-table DB auth joins during parallel tab/dashboard API calls
const authCache = new Map<string, { exp: number; roles: string[] }>();

export function invalidateAuthCache(userId?: string) {
  if (!userId) {
    authCache.clear();
    invalidateCachePrefix("me:");
  } else {
    authCache.delete(userId);
    invalidateCachePrefix(`me:${userId}`);
  }
}

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const token = req.cookies?.access_token || req.headers.authorization?.replace("Bearer ", "");
  if (!token) {
    return res.status(401).json({ error: "Authentication required" });
  }
  try {
    const payload = jwt.verify(token, ACCESS_SECRET) as AuthPayload;
    const now = Date.now();
    const cached = authCache.get(payload.userId);
    if (cached && cached.exp > now) {
      req.auth = { ...payload, roles: cached.roles };
      return next();
    }

    const user = await prisma.user.findUnique({
      where: { id: payload.userId },
      select: {
        id: true,
        status: true,
        deletedAt: true,
        roles: { select: { role: { select: { name: true } } } }
      }
    });
    if (!user || user.status !== "ACTIVE" || user.deletedAt) {
      authCache.delete(payload.userId);
      return res.status(401).json({ error: "Account is inactive or suspended" });
    }

    const dbRoles = user.roles.map((r) => r.role.name);
    const resolvedRoles = dbRoles.length > 0 ? dbRoles : payload.roles;
    authCache.set(payload.userId, { exp: now + 15000, roles: resolvedRoles });

    req.auth = {
      ...payload,
      roles: resolvedRoles
    };
    next();
  } catch {
    return res.status(401).json({ error: "Invalid or expired session" });
  }
}

export function requireRole(...allowedRoles: string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.auth) return res.status(401).json({ error: "Unauthorized" });
    const hasAccess = req.auth.roles.some((r) => allowedRoles.includes(r));
    if (!hasAccess) {
      return res.status(403).json({ error: "Insufficient permissions for this portal resource" });
    }
    next();
  };
}
