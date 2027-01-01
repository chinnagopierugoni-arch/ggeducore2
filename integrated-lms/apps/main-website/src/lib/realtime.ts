"use client";

import { useEffect, useRef } from "react";
import { API_BASE, getPortalToken } from "./api";

export interface SyncEventMessage {
  type: string;
  entity: "course" | "batch" | "teacher" | "student" | "admission" | "user" | "payment";
  entityId?: string;
  at: string;
}

const CHANNEL_NAME = "gg_educore_sync";

export function broadcastLocalSync(entity: SyncEventMessage["entity"], type = "SYNC") {
  if (typeof window === "undefined") return;
  try {
    const ch = new BroadcastChannel(CHANNEL_NAME);
    ch.postMessage({ entity, type, at: new Date().toISOString() });
    ch.close();
  } catch {
    // ignore BroadcastChannel unsupported
  }
}

export function useRealtimeSync(
  portal: string | null,
  entities: Array<SyncEventMessage["entity"]>,
  onSync: (ev: SyncEventMessage) => void
) {
  const onSyncRef = useRef(onSync);
  onSyncRef.current = onSync;
  const entitiesKey = entities.join(",");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const entitySet = new Set(entities);
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleTrigger = (msg: SyncEventMessage) => {
      if (entitySet.size > 0 && !entitySet.has(msg.entity)) return;
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => onSyncRef.current(msg), 220);
    };

    // 1. Same-browser instant cross-tab / cross-portal BroadcastChannel
    let bc: BroadcastChannel | null = null;
    try {
      bc = new BroadcastChannel(CHANNEL_NAME);
      bc.onmessage = (e) => {
        if (e?.data?.entity) scheduleTrigger(e.data as SyncEventMessage);
      };
    } catch {
      // ignore
    }

    // 2. Backend SSE real-time stream (authenticated if portal token present, else public catalog stream)
    let es: EventSource | null = null;
    try {
      const token = portal ? getPortalToken(portal) : "";
      const qs = new URLSearchParams();
      if (token) qs.set("token", token);
      if (entitiesKey) qs.set("entities", entitiesKey);
      es = new EventSource(`${API_BASE}/events/stream?${qs.toString()}`);
      es.addEventListener("sync", (e: MessageEvent) => {
        try {
          const parsed = JSON.parse(e.data) as SyncEventMessage;
          scheduleTrigger(parsed);
        } catch {
          // ignore
        }
      });
    } catch {
      // SSE optional fallback
    }

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      bc?.close();
      es?.close();
    };
  }, [portal, entitiesKey]);
}
