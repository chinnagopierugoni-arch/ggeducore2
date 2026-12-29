import { Router } from "express";
import { requireAuth, requireRole } from "../middleware/auth";

export const crmRouter = Router();

crmRouter.use(requireAuth, requireRole("CRM_EXECUTIVE", "CRM_MANAGER", "SUPER_ADMIN"));

crmRouter.get("/dashboard", (req, res) => {
  res.json({
    employee: req.auth?.email,
    kpis: {
      assignedLeads: 64,
      newLeads: 14,
      interestedLeads: 22,
      convertedLeads: 11,
      callsCompleted: 48,
      monthlyIncentive: "₹18,500"
    }
  });
});

crmRouter.post("/leads", (req, res) => {
  const { name, email, mobile, source } = req.body;
  if (!name || !mobile) return res.status(400).json({ error: "Lead name and mobile are required" });
  res.status(201).json({ ok: true, lead: { name, email, mobile, source: source || "Website", status: "NEW" } });
});

crmRouter.post("/calls", (req, res) => {
  const { leadId, durationSeconds, notes, nextFollowUp } = req.body;
  if (!leadId) return res.status(400).json({ error: "leadId is required" });
  res.status(201).json({ ok: true, call: { leadId, durationSeconds, notes, nextFollowUp } });
});
