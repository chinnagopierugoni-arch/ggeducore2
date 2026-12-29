import { Router } from "express";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import nodemailer from "nodemailer";
import { z } from "zod";

const prisma = new PrismaClient();
export const paymentsRouter = Router();

const ALLOWED_AMOUNTS_PAISE = [100, 599900, 3700000];

const registerSchema = z.object({
  fullName: z.string().min(2).max(120),
  email: z.string().email(),
  mobile: z.string().min(10).max(15),
  dob: z.string(),
  qualification: z.string().min(2),
  college: z.string().min(2),
  courseId: z.string().uuid(),
  courseName: z.string().min(2).max(200).optional(),
  amountInPaise: z.number().int().refine((v) => ALLOWED_AMOUNTS_PAISE.includes(v)).optional(),
  password: z.string().min(8),
  idempotencyKey: z.string().min(8)
});

async function activateAndSendEmails(orderId: string, courseTitleOverride?: string) {
  const payment = await prisma.payment.findUnique({
    where: { razorpayOrderId: orderId },
    include: { enrollment: { include: { course: true } } }
  });
  if (!payment) return null;

  const student = await prisma.student.findUnique({
    where: { id: payment.enrollment.studentId },
    include: { user: true }
  });
  if (!student) return null;

  if (payment.status === "SUCCESS") {
    return { alreadyActivated: true, student, payment };
  }

  await prisma.$transaction(async (tx) => {
    await tx.payment.update({ where: { id: payment.id }, data: { status: "SUCCESS" } });
    await tx.enrollment.update({ where: { id: payment.enrollmentId }, data: { status: "ACTIVE" } });
    await tx.user.update({ where: { id: student.userId }, data: { status: "ACTIVE", emailVerified: true } });
    await tx.paymentEvent.create({
      data: { paymentId: payment.id, eventType: "CASHFREE_PAYMENT_SUCCESS", payload: { orderId } }
    });
  });

  if (process.env.SMTP_USER && process.env.SMTP_PASS) {
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST || "smtp.gmail.com",
      port: Number(process.env.SMTP_PORT || 587),
      secure: false,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
    });
    const adminEmail = process.env.ADMIN_EMAIL || "chinnagopierugoni@gmail.com";
    const courseTitle = courseTitleOverride || payment.enrollment.course?.title || "GG Educore Program";
    const amount = `₹${(payment.amountInPaise / 100).toLocaleString("en-IN")}`;

    await transporter.sendMail({
      from: process.env.SMTP_USER,
      to: adminEmail,
      subject: `[GG Educore] New Paid Enrollment: ${student.user.fullName} (${amount})`,
      text: `New Paid Student Enrollment!\n\nStudent Name: ${student.user.fullName}\nEmail: ${student.user.email}\nMobile: ${student.mobile}\nCourse Selected: ${courseTitle}\nRate Paid: ${amount}\nOrder ID: ${orderId}\nStatus: PAID — Student account activated.`
    });

    await transporter.sendMail({
      from: process.env.SMTP_USER,
      to: student.user.email,
      subject: `Thanks for registering for ${courseTitle} — GG Educore`,
      text: `Hi ${student.user.fullName},\n\nThanks for registering for "${courseTitle}" from GG Educore!\n\nPayment Summary:\n- Course: ${courseTitle}\n- Amount Paid: ${amount}\n- Order ID: ${orderId}\n\nYour Student Portal Credentials:\n- Login URL: https://gg-educore.web.app/portals/student/login\n- Email: ${student.user.email}\n- Password: (the password you created during registration)\n\nWelcome to GG Educore!\n— GG Educore Team`
    });
  }

  return { alreadyActivated: false, student, payment };
}

paymentsRouter.post("/register-student", async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid registration data", details: parsed.error.flatten() });
  }

  const d = parsed.data;
  const course = await prisma.course.findUnique({ where: { id: d.courseId, isActive: true } });
  if (!course) return res.status(404).json({ error: "Course not found" });

  const feePaise = d.amountInPaise || course.feeInPaise;
  const passwordHash = await bcrypt.hash(d.password, 12);
  const newOrderId = `order_${crypto.randomBytes(10).toString("hex")}`;

  const existingUser = await prisma.user.findUnique({
    where: { email: d.email.toLowerCase() },
    include: { student: true }
  });

  if (existingUser) {
    if (existingUser.status === "ACTIVE") {
      return res.status(409).json({ error: "An active account with this email already exists. Please sign in." });
    }
    // Update pending user & create a fresh pending payment order with exact selected rate
    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: existingUser.id },
        data: { fullName: d.fullName, passwordHash }
      });
      if (existingUser.student) {
        const enrollment = await tx.enrollment.upsert({
          where: { studentId_courseId: { studentId: existingUser.student.id, courseId: course.id } },
          update: { status: "PENDING" },
          create: { studentId: existingUser.student.id, courseId: course.id, status: "PENDING" }
        });
        await tx.payment.create({
          data: {
            enrollmentId: enrollment.id,
            razorpayOrderId: newOrderId,
            idempotencyKey: d.idempotencyKey,
            amountInPaise: feePaise,
            status: "CREATED"
          }
        });
      }
    });
    return res.status(200).json({ orderId: newOrderId, amountInPaise: feePaise, status: "PENDING_RETRY" });
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: d.email.toLowerCase(),
          passwordHash,
          fullName: d.fullName,
          status: "PENDING"
        }
      });
      const student = await tx.student.create({
        data: {
          userId: user.id,
          mobile: d.mobile,
          dob: new Date(d.dob),
          qualification: d.qualification,
          college: d.college
        }
      });
      const enrollment = await tx.enrollment.create({
        data: { studentId: student.id, courseId: course.id, status: "PENDING" }
      });
      const payment = await tx.payment.create({
        data: {
          enrollmentId: enrollment.id,
          razorpayOrderId: newOrderId,
          idempotencyKey: d.idempotencyKey,
          amountInPaise: feePaise,
          status: "CREATED"
        }
      });
      return { payment, enrollment };
    });

    res.status(201).json({
      orderId: result.payment.razorpayOrderId,
      amountInPaise: result.payment.amountInPaise,
      enrollmentId: result.enrollment.id
    });
  } catch (err: any) {
    if (err?.code === "P2002") {
      return res.status(409).json({ error: "An account with this email already exists." });
    }
    return res.status(500).json({ error: "Registration failed." });
  }
});

// Cashfree Payments: Create Order with return_url & exact rate
paymentsRouter.post("/cashfree/order", async (req, res) => {
  const { orderId, amountInPaise, customerName, customerEmail, customerPhone, courseName } = req.body;
  if (!orderId || !amountInPaise || !customerEmail) {
    return res.status(400).json({ error: "orderId, amountInPaise, and customerEmail are required" });
  }
  const appId = process.env.CASHFREE_APP_ID;
  const secretKey = process.env.CASHFREE_SECRET_KEY;
  const envUrl = process.env.CASHFREE_ENV === "PROD"
    ? "https://api.cashfree.com/pg/orders"
    : "https://sandbox.cashfree.com/pg/orders";

  if (!appId || !secretKey) {
    return res.status(500).json({ error: "Cashfree credentials are not configured on server." });
  }

  const cfRes = await fetch(envUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-version": "2023-08-01",
      "x-client-id": appId,
      "x-client-secret": secretKey
    },
    body: JSON.stringify({
      order_id: orderId,
      order_amount: Number(amountInPaise) / 100,
      order_currency: "INR",
      order_note: courseName || "GG Educore Enrollment",
      order_meta: {
        return_url: `https://gg-educore.web.app/register?order_id={order_id}`
      },
      customer_details: {
        customer_id: customerEmail.replace(/[^a-zA-Z0-9_-]/g, "_"),
        customer_name: customerName || "Student",
        customer_email: customerEmail,
        customer_phone: customerPhone || "9999999999"
      }
    })
  });
  const cfData = await cfRes.json();
  res.status(cfRes.status).json(cfData);
});

// Cashfree Verify Endpoint (called on return_url; checks Cashfree directly before activating & sending emails)
paymentsRouter.post("/cashfree/verify", async (req, res) => {
  const { orderId, courseName } = req.body;
  if (!orderId) return res.status(400).json({ error: "orderId is required" });

  const appId = process.env.CASHFREE_APP_ID;
  const secretKey = process.env.CASHFREE_SECRET_KEY;
  const baseUrl = process.env.CASHFREE_ENV === "PROD"
    ? "https://api.cashfree.com/pg/orders"
    : "https://sandbox.cashfree.com/pg/orders";

  if (!appId || !secretKey) {
    return res.status(500).json({ error: "Cashfree credentials not configured." });
  }

  const cfRes = await fetch(`${baseUrl}/${encodeURIComponent(orderId)}`, {
    headers: {
      "x-api-version": "2023-08-01",
      "x-client-id": appId,
      "x-client-secret": secretKey
    }
  });
  const cfOrder = await cfRes.json();

  if (cfOrder.order_status !== "PAID") {
    return res.status(402).json({
      verified: false,
      order_status: cfOrder.order_status || "PENDING",
      error: "Payment not completed yet."
    });
  }

  const activated = await activateAndSendEmails(orderId, courseName);
  res.json({
    verified: true,
    order_status: "PAID",
    orderId,
    amount: cfOrder.order_amount,
    alreadyActivated: activated?.alreadyActivated || false
  });
});

// Cashfree Webhook (server-to-server backup activation + emails)
paymentsRouter.post("/cashfree/webhook", async (req, res) => {
  const timestamp = req.headers["x-webhook-timestamp"];
  const sig = req.headers["x-webhook-signature"];
  const secretKey = process.env.CASHFREE_SECRET_KEY || "dev_cashfree_secret";
  const expected = crypto
    .createHmac("sha256", secretKey)
    .update(`${timestamp}${JSON.stringify(req.body)}`)
    .digest("base64");
  if (!sig || sig !== expected) return res.status(400).json({ error: "Invalid Cashfree webhook signature" });

  const orderId = req.body?.data?.order?.order_id;
  const paymentStatus = req.body?.data?.payment?.payment_status;
  const courseNote = req.body?.data?.order?.order_note;
  if (orderId && paymentStatus === "SUCCESS") {
    await activateAndSendEmails(orderId, courseNote);
  }
  res.json({ received: true });
});
