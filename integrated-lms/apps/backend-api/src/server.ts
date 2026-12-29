import "dotenv/config";
import express from "express";
import helmet from "helmet";
import cors from "cors";
import cookieParser from "cookie-parser";
import rateLimit from "express-rate-limit";
import { authRouter } from "./routes/auth";
import { paymentsRouter } from "./routes/payments";
import { studentRouter } from "./routes/student";
import { hrmRouter } from "./routes/hrm";
import { crmRouter } from "./routes/crm";
import { adminRouter } from "./routes/admin";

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
app.use(express.json({ limit: "32kb" }));
app.use(cookieParser());
app.use(rateLimit({ windowMs: 15 * 60 * 1000, max: 100 }));

app.use("/api/v1/auth", authRouter);
app.use("/api/v1/payments", paymentsRouter);
app.use("/api/v1/student", studentRouter);
app.use("/api/v1/hrm", hrmRouter);
app.use("/api/v1/crm", crmRouter);
app.use("/api/v1/admin", adminRouter);

app.get("/health", (_req, res) => res.json({ status: "ok", service: "gg-educore-backend" }));

app.listen(PORT, () => {
  console.log(`GG Educore centralized backend running on http://localhost:${PORT}`);
});
