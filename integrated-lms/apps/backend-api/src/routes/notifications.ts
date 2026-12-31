import { Router } from "express";
import { prisma } from "../lib/prisma";
import { requireAuth } from "../middleware/auth";

export const notificationsRouter = Router();

notificationsRouter.use(requireAuth);

notificationsRouter.get("/", async (req, res) => {
  try {
    const items = await prisma.notification.findMany({
      where: { userId: req.auth!.userId },
      orderBy: { createdAt: "desc" },
      take: 40
    });
    const unreadCount = items.filter((n) => !n.isRead).length;
    return res.json({ unreadCount, notifications: items });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to load notifications" });
  }
});

notificationsRouter.patch("/:id/read", async (req, res) => {
  try {
    const updated = await prisma.notification.updateMany({
      where: { id: String(req.params.id), userId: req.auth!.userId },
      data: { isRead: true }
    });
    return res.json({ ok: true, updated: updated.count });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to mark notification read" });
  }
});

notificationsRouter.post("/read-all", async (req, res) => {
  try {
    await prisma.notification.updateMany({
      where: { userId: req.auth!.userId, isRead: false },
      data: { isRead: true }
    });
    return res.json({ ok: true });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to mark notifications read" });
  }
});
