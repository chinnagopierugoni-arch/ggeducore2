import { Router } from "express";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import nodemailer from "nodemailer";
import { z } from "zod";

const prisma = new PrismaClient();
export const paymentsRouter = Router();

const RAZORPAY_SECRET = process.env.RAZORPAY_KEY_SECRET || "dev_rzp_secret";
const WEBHOOK_SECRET = process.env.RAZORPAY_WEBHOOK_SECRET || "dev_webhook_secret";

const registerSchema = z.object({
  fullName: z.string().min(2).max(120),
  email: z.string().email(),
  mobile: z.string().min(10).max(15),
  dob: z.string(),
  qualification: z.string().min(2),
  college: z.string().min(2),
  courseId: z.string().uuid(),
  password: z.string().min(8),
  idempotencyKey: z.string().min(8)
});

paymentsRouter.post("/register-student", async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid registration data", details: parsed.error.flatten() });
  }

  const d = parsed.data;
  const existingUser = await prisma.user.findUnique({
    where: { email: d.email.toLowerCase() },
    include: { student: true }
  });
  if (existingUser) {
    if (existingUser.status === "ACTIVE") {
      return res.status(409).json({ error: "An active account with this email already exists. Please sign in." });
    }
    // If PENDING (payment not completed yet), allow retrying Cashfree checkout
    const pendingOrderId = `order_${crypto.randomBytes(10).toString("hex")}`;
    return res.status(200).json({
      orderId: pendingOrderId,
      amountInPaise: course.feeInPaise,
      status: "PENDING_RETRY"
    });
  }
  if (existingPayment) {
    return res.json({ orderId: existingPayment.razorpayOrderId, amountInPaise: existingPayment.amountInPaise });
  }

  const course = await prisma.course.findUnique({ where: { id: d.courseId, isActive: true } });
  if (!course) return res.status(404).json({ error: "Course not found" });

  const passwordHash = await bcrypt.hash(d.password, 12);
  const razorpayOrderId = `order_${crypto.randomBytes(10).toString("hex")}`;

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
          razorpayOrderId,
          idempotencyKey: d.idempotencyKey,
          amountInPaise: course.feeInPaise,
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

paymentsRouter.post("/razorpay/verify", async (req, res) => {
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;
  const expected = crypto
    .createHmac("sha256", RAZORPAY_SECRET)
    .update(`${razorpay_order_id}|${razorpay_payment_id}`)
    .digest("hex");

  if (!razorpay_signature || !crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(String(razorpay_signature)))) {
    return res.status(400).json({ error: "Invalid payment signature" });
  }

  const payment = await prisma.payment.findUnique({
    where: { razorpayOrderId: razorpay_order_id },
    include: { enrollment: true }
  });
  if (!payment) return res.status(404).json({ error: "Order not found" });
  if (payment.status === "SUCCESS") return res.json({ ok: true, status: "ALREADY_ACTIVATED" });

  await prisma.$transaction(async (tx) => {
    await tx.payment.update({
      where: { id: payment.id },
      data: { status: "SUCCESS", razorpayPaymentId: razorpay_payment_id }
    });
    await tx.enrollment.update({
      where: { id: payment.enrollmentId },
      data: { status: "ACTIVE" }
    });
    const student = await tx.student.findUnique({ where: { id: payment.enrollment.studentId } });
    if (student) {
      await tx.user.update({ where: { id: student.userId }, data: { status: "ACTIVE", emailVerified: true } });
    }
    await tx.paymentEvent.create({
      data: { paymentId: payment.id, eventType: "PAYMENT_VERIFIED", payload: req.body }
    });
  });

  res.json({ ok: true, message: "Payment verified and Student Portal activated." });
});

paymentsRouter.post("/razorpay/webhook", async (req, res) => {
  const sig = req.headers["x-razorpay-signature"];
  const expected = crypto.createHmac("sha256", WEBHOOK_SECRET).update(JSON.stringify(req.body)).digest("hex");
  if (!sig || sig !== expected) return res.status(400).json({ error: "Invalid webhook signature" });
  res.json({ received: true });
});

// Cashfree Payments: Create Order & Webhook Verification
paymentsRouter.post("/cashfree/order", async (req, res) => {
  const { orderId, amountInPaise, customerName, customerEmail, customerPhone } = req.body;
  if (!orderId || !amountInPaise || !customerEmail) {
    return res.status(400).json({ error: "orderId, amountInPaise, and customerEmail are required" });
  }
  const appId = process.env.CASHFREE_APP_ID;
  const secretKey = process.env.CASHFREE_SECRET_KEY;
  const envUrl = process.env.CASHFREE_ENV === "PROD"
    ? "https://api.cashfree.com/pg/orders"
    : "https://sandbox.cashfree.com/pg/orders";

  if (!appId || !secretKey) {
    return res.json({
      gateway: "CASHFREE",
      cfOrderId: `cf_${orderId}`,
      paymentSessionId: `session_${crypto.randomBytes(8).toString("hex")}`,
      mode: "sandbox_placeholder"
    });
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
  if (orderId && paymentStatus === "SUCCESS") {
    const payment = await prisma.payment.findUnique({
      where: { razorpayOrderId: orderId },
      include: { enrollment: { include: { course: true } } }
    });
    if (payment && payment.status !== "SUCCESS") {
      const student = await prisma.student.findUnique({
        where: { id: payment.enrollment.studentId },
        include: { user: true }
      });
      await prisma.$transaction(async (tx) => {
        await tx.payment.update({ where: { id: payment.id }, data: { status: "SUCCESS" } });
        await tx.enrollment.update({ where: { id: payment.enrollmentId }, data: { status: "ACTIVE" } });
        if (student) {
          await tx.user.update({ where: { id: student.userId }, data: { status: "ACTIVE", emailVerified: true } });
        }
      });

      if (student && process.env.SMTP_USER && process.env.SMTP_PASS) {
        const transporter = nodemailer.createTransport({
          host: process.env.SMTP_HOST || "smtp.gmail.com",
          port: Number(process.env.SMTP_PORT || 587),
          secure: false,
          auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
        });
        const adminEmail = process.env.ADMIN_EMAIL || "chinnagopierugoni@gmail.com";
        const courseTitle = payment.enrollment.course?.title || "GG Educore Program";
        const amount = `₹${(payment.amountInPaise / 100).toLocaleString("en-IN")}`;

        await transporter.sendMail({
          from: process.env.SMTP_USER,
          to: adminEmail,
          subject: `[GG Educore] Payment Confirmed: ${student.user.fullName}`,
          text: `Student: ${student.user.fullName}\nEmail: ${student.user.email}\nCourse: ${courseTitle}\nAmount Paid: ${amount}\nOrder ID: ${orderId}\nStatus: Payment OK — Student account activated.`
        });

        await transporter.sendMail({
          from: process.env.SMTP_USER,
          to: student.user.email,
          subject: "GG Educore: Payment Confirmed — You Can Now Log In",
          text: `Hi ${student.user.fullName},\n\nYour payment of ${amount} for ${courseTitle} is confirmed!\nYou can now log in to your Student Portal at https://gg-educore.web.app/portals/student/login\n\n— GG Educore`
        });
      }
    }
  }
  res.json({ received: true });
});
