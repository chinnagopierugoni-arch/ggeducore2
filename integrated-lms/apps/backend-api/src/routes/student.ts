import { Router } from "express";
import { requireAuth, requireRole } from "../middleware/auth";

export const studentRouter = Router();

studentRouter.use(requireAuth, requireRole("STUDENT", "SUPER_ADMIN"));

studentRouter.get("/dashboard", (req, res) => {
  res.json({
    student: req.auth?.email,
    kpis: {
      enrolledCourses: 2,
      completionPercent: 78,
      attendancePercent: 94,
      atsScore: 84,
      certificates: 1
    }
  });
});

studentRouter.post("/ats-score", (req, res) => {
  const text = String(req.body.resumeText || "").toLowerCase();
  const keywords = ["typescript", "react", "node.js", "postgresql", "docker", "aws", "python"];
  const matched = keywords.filter((k) => text.includes(k));
  const missing = keywords.filter((k) => !text.includes(k));
  const score = Math.min(100, Math.round((matched.length / keywords.length) * 100));
  res.json({ score, matched, missing });
});

studentRouter.post("/code/execute", async (req, res) => {
  const sandboxUrl = process.env.CODE_SANDBOX_URL;
  if (!sandboxUrl) {
    return res.status(503).json({
      error: "Isolated code execution sandbox is not configured (CODE_SANDBOX_URL). Untrusted code is never executed on the main server."
    });
  }
  const { language, code, stdin } = req.body;
  const response = await fetch(sandboxUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ language, code, stdin })
  });
  const result = await response.json();
  res.json(result);
});
