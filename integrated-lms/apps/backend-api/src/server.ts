import "dotenv/config";
import express from "express";
import helmet from "helmet";
import cors from "cors";
import cookieParser from "cookie-parser";
import rateLimit from "express-rate-limit";
import { authRouter } from "./routes/auth";
import { paymentsRouter } from "./routes/payments";
import { studentRouter } from "./routes/student";
import { teacherRouter } from "./routes/teacher";
import { hrmRouter } from "./routes/hrm";
import { crmRouter } from "./routes/crm";
import { adminRouter } from "./routes/admin";
import { notificationsRouter } from "./routes/notifications";
import { publicRouter } from "./routes/public";
import { eventsRouter } from "./routes/events";
import { ensureSystemDefaults } from "./lib/notify";
import { startMonthlyBatchScheduler } from "./lib/monthlyBatch";
import { ADMIN_ROLES, requireAuth } from "./middleware/auth";
import { prisma } from "./lib/prisma";

const app = express();
const PORT = process.env.PORT || 4000;

app.use(helmet());
app.use(
  cors({
    origin: [
      "https://gg-educore.web.app",
      "http://localhost:3000",
      "http://localhost:3001",
      "http://localhost:3002",
      "http://localhost:3003",
      "http://localhost:3004"
    ],
    credentials: true
  })
);
// 4MB payload ceiling for validated PDF/DOC/assignment attachments
app.use(express.json({ limit: "4mb" }));
app.use(cookieParser());
app.use(rateLimit({ windowMs: 15 * 60 * 1000, max: 500 }));

app.use("/api/v1/auth", authRouter);
app.use("/api/v1/payments", paymentsRouter);
app.use("/api/v1/student", studentRouter);
app.use("/api/v1/teacher", teacherRouter);
app.use("/api/v1/hrm", hrmRouter);
app.use("/api/v1/crm", crmRouter);
app.use("/api/v1/admin", adminRouter);
app.use("/api/v1/notifications", notificationsRouter);
app.use("/api/v1/public", publicRouter);
app.use("/api/v1/events", eventsRouter);

// RBAC-protected file download endpoint for teacher attachments & student submissions
app.get("/api/v1/files/assignment/:assignmentId", requireAuth, async (req, res) => {
  try {
    const a = await prisma.assignment.findUnique({
      where: { id: String(req.params.assignmentId) },
      include: { teacher: true }
    });
    if (!a || !a.attachmentData) return res.status(404).json({ error: "Attachment not found" });

    const isAdmin = req.auth!.roles.some((r) => ADMIN_ROLES.includes(r));
    const isOwnerTeacher = a.teacher.userId === req.auth!.userId;
    const student = await prisma.student.findUnique({ where: { userId: req.auth!.userId } });
    const hasSub = student
      ? await prisma.assignmentSubmission.findUnique({
          where: { assignmentId_studentId: { assignmentId: a.id, studentId: student.id } }
        })
      : null;

    if (!isAdmin && !isOwnerTeacher && !hasSub) {
      return res.status(403).json({ error: "Forbidden: no access to this assignment attachment" });
    }
    return res.json({ fileName: a.attachmentName, mime: a.attachmentMime, data: a.attachmentData });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to download attachment" });
  }
});

app.get("/api/v1/files/submission/:submissionId", requireAuth, async (req, res) => {
  try {
    const s = await prisma.assignmentSubmission.findUnique({
      where: { id: String(req.params.submissionId) },
      include: { assignment: { include: { teacher: true } }, student: true }
    });
    if (!s || !s.submittedFileData) return res.status(404).json({ error: "Submission file not found" });

    const isAdmin = req.auth!.roles.some((r) => ADMIN_ROLES.includes(r));
    const isOwnerStudent = s.student.userId === req.auth!.userId;
    const isOwnerTeacher = s.assignment.teacher.userId === req.auth!.userId;

    if (!isAdmin && !isOwnerStudent && !isOwnerTeacher) {
      return res.status(403).json({ error: "Forbidden: students cannot access other students' submissions" });
    }
    return res.json({ fileName: s.submittedFileName, mime: s.submittedFileMime, data: s.submittedFileData });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to download submission file" });
  }
});

app.get("/api/v1/files/material/:materialId", requireAuth, async (req, res) => {
  try {
    const m = await prisma.studyMaterial.findUnique({
      where: { id: String(req.params.materialId) },
      include: { teacher: true }
    });
    if (!m || !m.fileData) return res.status(404).json({ error: "Study material file not found" });

    const isAdmin = req.auth!.roles.some((r) => ADMIN_ROLES.includes(r));
    const isOwnerTeacher = m.teacher.userId === req.auth!.userId;
    const student = await prisma.student.findUnique({ where: { userId: req.auth!.userId } });
    const enrolled = student
      ? await prisma.enrollment.findFirst({
          where: { studentId: student.id, batchId: m.batchId, status: { in: ["ACTIVE", "COMPLETED"] } }
        })
      : null;

    if (!isAdmin && !isOwnerTeacher && !enrolled) {
      return res.status(403).json({ error: "Forbidden: no access to this batch study material" });
    }
    return res.json({ fileName: m.fileName, mime: m.fileMime, data: m.fileData });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to download study material" });
  }
});

app.get("/health", (_req, res) => res.json({ status: "ok", service: "gg-educore-backend" }));

ensureSystemDefaults().catch((err) => console.error("System defaults seed check failed:", err));
if (process.env.DISABLE_BATCH_SCHEDULER !== "true") {
  startMonthlyBatchScheduler();
}

app.listen(PORT, () => {
  console.log(`GG Educore centralized backend running on http://localhost:${PORT}`);
});
