import { EventEmitter } from "events";
import type { Response } from "express";
import { invalidateCachePrefix } from "./cache";

export interface PortalSyncEvent {
  type:
    | "COURSE_UPDATED"
    | "BATCH_UPDATED"
    | "TEACHER_UPDATED"
    | "STUDENT_ENROLLED"
    | "STUDENT_TRANSFERRED"
    | "ADMISSION_UPDATED"
    | "PAYMENT_CONFIRMED"
    | "USER_UPDATED";
  entity: "course" | "batch" | "teacher" | "student" | "admission" | "user" | "payment";
  entityId?: string;
  at: string;
  meta?: Record<string, unknown>;
}

const syncEmitter = new EventEmitter();
syncEmitter.setMaxListeners(500);

const CACHE_MAP: Record<PortalSyncEvent["entity"], string[]> = {
  course: ["public:", "crm:", "admin:", "ai:"],
  batch: ["public:", "crm:", "admin:", "ai:", "teacher:"],
  teacher: ["admin:", "teacher:", "hrm:", "ai:"],
  student: ["admin:", "crm:", "teacher:", "student:", "ai:"],
  admission: ["admin:", "crm:", "ai:"],
  user: ["admin:", "crm:", "hrm:", "teacher:", "student:"],
  payment: ["admin:", "student:", "ai:", "public:"]
};

export function emitSyncEvent(event: Omit<PortalSyncEvent, "at">): void {
  const fullEvent: PortalSyncEvent = {
    ...event,
    at: new Date().toISOString()
  };
  const prefixes = CACHE_MAP[event.entity] || ["admin:", "crm:", "public:"];
  invalidateCachePrefix(...prefixes);
  syncEmitter.emit("sync", fullEvent);
}

export function attachSseClient(res: Response, filterEntities?: Set<string>): () => void {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();

  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true, at: new Date().toISOString() })}\n\n`);

  const onEvent = (ev: PortalSyncEvent) => {
    if (filterEntities && filterEntities.size > 0 && !filterEntities.has(ev.entity)) return;
    res.write(`event: sync\ndata: ${JSON.stringify(ev)}\n\n`);
  };

  syncEmitter.on("sync", onEvent);

  const heartbeat = setInterval(() => {
    res.write(": ping\n\n");
  }, 25000);
  heartbeat.unref?.();

  return () => {
    clearInterval(heartbeat);
    syncEmitter.off("sync", onEvent);
  };
}
