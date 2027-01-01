import { Router } from "express";
import jwt from "jsonwebtoken";
import { attachSseClient } from "../lib/events";
import type { AuthPayload } from "../middleware/auth";

export const eventsRouter = Router();
const ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || "dev_access_secret";

eventsRouter.get("/stream", (req, res) => {
  const token =
    req.cookies?.access_token ||
    req.headers.authorization?.replace("Bearer ", "") ||
    (typeof req.query.token === "string" ? req.query.token : "");

  const entitiesParam = typeof req.query.entities === "string" ? req.query.entities : "";
  const filterEntities = entitiesParam
    ? new Set(entitiesParam.split(",").map((s) => s.trim()).filter(Boolean))
    : undefined;

  // Allow public stream strictly for course/batch catalog updates; full streams require valid JWT
  if (token) {
    try {
      jwt.verify(token, ACCESS_SECRET) as AuthPayload;
      const detach = attachSseClient(res, filterEntities);
      req.on("close", detach);
      return;
    } catch {
      return res.status(401).json({ error: "Invalid sync stream token" });
    }
  }

  // Anonymous clients only receive non-sensitive catalog updates
  const publicEntities = new Set(["course", "batch"]);
  const detach = attachSseClient(res, publicEntities);
  req.on("close", detach);
});
