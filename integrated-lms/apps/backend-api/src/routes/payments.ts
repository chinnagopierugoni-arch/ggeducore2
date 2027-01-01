import { Router } from "express";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import nodemailer from "nodemailer";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { distributePublishedAssignment, notifyUsers } from "../lib/notify";
import { allocateBatchForCourse, syncBatchCapacityStatus } from "../lib/batchEngine";
import { emitSyncEvent } from "../lib/events";

export const paymentsRouter = Router();

const registerSchema = z.object({
  fullName: z.string().min(2).max(120),
  email: z.string().email(),
  mobile: z.string().min(10).max(15),
  dob: z.string(),
  qualification: z.string().min(2),
  college: z.string().min(2),
  courseId: z.string().uuid(),
  courseName: z.string().min(2).max(200).optional(),
  amountInPaise: z.number().int().positive().optional(),
  password: z.string().min(8),
  idempotencyKey: z.string().min(8)
});

async function sendEnrollmentEmailsInBackground(params: {
  studentName: string;
  studentEmail: string;
  studentMobile: string;
  courseTitle: string;
  amount: string;
  orderId: string;
}) {
  if (!process.env.SMTP_USER || !process.env.SMTP_PASS) return;

  try {
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST || "smtp.gmail.com",
      port: Number(process.env.SMTP_PORT || 587),
      secure: Number(process.env.SMTP_PORT || 587) === 465,
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
    });

    const adminEmail = process.env.ADMIN_EMAIL || "chinnagopierugoni@gmail.com";

    const results = await Promise.allSettled([
      transporter.sendMail({
        from: process.env.SMTP_USER,
        to: adminEmail,
        subject: `[GG Educore] New Paid Enrollment: ${params.studentName} (${params.amount})`,
        text: `New Paid Student Enrollment!\n\nStudent Name: ${params.studentName}\nEmail: ${params.studentEmail}\nMobile: ${params.studentMobile}\nCourse Selected: ${params.courseTitle}\nRate Paid: ${params.amount}\nOrder ID: ${params.orderId}\nStatus: PAID — Student account activated.`
      }),
      transporter.sendMail({
        from: process.env.SMTP_USER,
        to: params.studentEmail,
        subject: `Thanks for registering for ${params.courseTitle} — GG Educore`,
        text: `Hi ${params.studentName},\n\nThanks for registering for "${params.courseTitle}" from GG Educore!\n\nPayment Summary:\n- Course: ${params.courseTitle}\n- Amount Paid: ${params.amount}\n- Order ID: ${params.orderId}\n\nYour Student Portal Credentials:\n- Login URL: https://gg-educore.web.app/portals/student/login\n- Email: ${params.studentEmail}\n- Password: (the password you created during registration)\n\nWelcome to GG Educore!\n— GG Educore Team`
      })
    ]);

    for (const r of results) {
      if (r.status === "rejected") {
        console.error("Background enrollment email failed:", r.reason?.message || r.reason);
      }
    }
  } catch (err: any) {
    console.error("SMTP transporter setup failed:", err?.message || err);
  }
}

async function activateAndQueueEmails(orderId: string, courseTitleOverride?: string) {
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

  const courseTitle = courseTitleOverride || payment.enrollment.course?.title || "GG Educore Program";

  if (payment.status === "SUCCESS") {
    return { alreadyActivated: true, student, payment, courseTitle };
  }

  let allocatedBatchId: string | null = payment.enrollment.batchId;

  await prisma.$transaction(async (tx) => {
    const alloc = await allocateBatchForCourse(tx, {
      courseId: payment.enrollment.courseId,
      preferredBatchId: payment.enrollment.batchId,
      allowAutoOverflow: true
    });
    allocatedBatchId = alloc.batch.id;

    await tx.payment.update({ where: { id: payment.id }, data: { status: "SUCCESS" } });
    await tx.enrollment.update({
      where: { id: payment.enrollmentId },
      data: {
        status: "ACTIVE",
        batchId: allocatedBatchId,
        agreedFeeInPaise: payment.amountInPaise,
        enrolledAt: new Date()
      }
    });
    if (!student.studentCode) {
      await tx.student.update({
        where: { id: student.id },
        data: { studentCode: `STU-${crypto.randomInt(10000, 99999)}` }
      });
    }
    await tx.user.update({ where: { id: student.userId }, data: { status: "ACTIVE", emailVerified: true } });
    await tx.paymentEvent.create({
      data: { paymentId: payment.id, eventType: "CASHFREE_PAYMENT_SUCCESS", payload: { orderId, allocatedBatchId } }
    });

    await syncBatchCapacityStatus(tx, allocatedBatchId, {
      autoCreateNextWhenFull: true,
      knownEnrolledAfterInsert: alloc.batch._count.enrollments + 1,
      knownCapacity: alloc.batch.capacity,
      knownStatus: alloc.batch.status
    });
  }, { maxWait: 25000, timeout: 40000 });

  if (allocatedBatchId) {
    const activeTargets = await prisma.assignmentTarget.findMany({
      where: { batchId: allocatedBatchId, assignment: { status: "PUBLISHED" } }
    });
    for (const t of activeTargets) {
      await distributePublishedAssignment(t.assignmentId, [allocatedBatchId]);
    }
  }

  emitSyncEvent({ type: "PAYMENT_CONFIRMED", entity: "payment", entityId: payment.id, meta: { orderId } });
  emitSyncEvent({ type: "STUDENT_ENROLLED", entity: "student", entityId: student.id, meta: { batchId: allocatedBatchId } });
  emitSyncEvent({ type: "BATCH_UPDATED", entity: "batch", entityId: allocatedBatchId || undefined });

  void notifyUsers([student.userId], {
    title: `Enrollment Activated: ${courseTitle}`,
    message: `Your Cashfree payment for ${courseTitle} is confirmed. Welcome to GG EduCore!`,
    type: "PAYMENT",
    link: "/portals/student/dashboard"
  });

  const amount = `₹${(payment.amountInPaise / 100).toLocaleString("en-IN")}`;
  // Fire emails in background so /cashfree/verify returns immediately without SMTP timeouts
  void sendEnrollmentEmailsInBackground({
    studentName: student.user.fullName,
    studentEmail: student.user.email,
    studentMobile: student.mobile,
    courseTitle,
    amount,
    orderId
  });

  return { alreadyActivated: false, student, payment, courseTitle };
}

paymentsRouter.post("/register-student", async (req, res) => {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid registration data", details: parsed.error.flatten() });
    }

    const d = parsed.data;
    const course = await prisma.course.findFirst({
      where: { id: d.courseId, isActive: true, archivedAt: null, deletedAt: null }
    });
    if (!course) {
      return res.status(404).json({ error: "Selected course is inactive, archived, or unavailable for new admissions." });
    }

    // Always charge canonical server fee from central Course table
    const feePaise = course.feeInPaise;
    const passwordHash = await bcrypt.hash(d.password, 10);
    const newOrderId = `order_${crypto.randomBytes(10).toString("hex")}`;
    const studentRole = await prisma.role.upsert({
      where: { name: "STUDENT" },
      update: {},
      create: { name: "STUDENT" }
    });

    const existingUser = await prisma.user.findUnique({
      where: { email: d.email.toLowerCase() },
      include: { student: true }
    });

    if (existingUser) {
      if (existingUser.status === "ACTIVE") {
        return res.status(409).json({ error: "An active account with this email already exists. Please sign in." });
      }
      await prisma.$transaction(async (tx) => {
        await tx.user.update({
          where: { id: existingUser.id },
          data: { fullName: d.fullName, passwordHash }
        });
        await tx.userRole.upsert({
          where: { userId_roleId: { userId: existingUser.id, roleId: studentRole.id } },
          update: {},
          create: { userId: existingUser.id, roleId: studentRole.id }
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

    const result = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: d.email.toLowerCase(),
          passwordHash,
          fullName: d.fullName,
          status: "PENDING"
        }
      });
      await tx.userRole.create({ data: { userId: user.id, roleId: studentRole.id } });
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

    return res.status(201).json({
      orderId: result.payment.razorpayOrderId,
      amountInPaise: result.payment.amountInPaise,
      enrollmentId: result.enrollment.id
    });
  } catch (err: any) {
    if (err?.code === "P2002") {
      return res.status(409).json({ error: "An account with this email already exists." });
    }
    console.error("register-student error:", err?.message || err);
    return res.status(500).json({ error: "Registration failed." });
  }
});

// Cashfree Payments: Create Order with return_url & exact rate
paymentsRouter.post("/cashfree/order", async (req, res) => {
  try {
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
    return res.status(cfRes.status).json(cfData);
  } catch (err: any) {
    console.error("cashfree/order error:", err?.message || err);
    return res.status(500).json({ error: "Failed to create Cashfree order." });
  }
});

// Cashfree Verify Endpoint (fast non-blocking verification + student fallback payload)
paymentsRouter.post("/cashfree/verify", async (req, res) => {
  try {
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

    const activated = await activateAndQueueEmails(orderId, courseName);
    return res.json({
      verified: true,
      order_status: "PAID",
      orderId,
      amount: cfOrder.order_amount,
      alreadyActivated: activated?.alreadyActivated || false,
      student: activated
        ? {
            fullName: activated.student.user.fullName,
            email: activated.student.user.email,
            mobile: activated.student.mobile,
            dob: activated.student.dob?.toISOString?.().slice(0, 10) || "",
            qualification: activated.student.qualification,
            college: activated.student.college
          }
        : null
    });
  } catch (err: any) {
    console.error("cashfree/verify error:", err?.message || err);
    return res.status(500).json({ verified: false, error: "Payment verification encountered an error." });
  }
});

// Cashfree Webhook (server-to-server backup activation + emails)
paymentsRouter.post("/cashfree/webhook", async (req, res) => {
  try {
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
      await activateAndQueueEmails(orderId, courseNote);
    }
    return res.json({ received: true });
  } catch (err: any) {
    console.error("cashfree/webhook error:", err?.message || err);
    return res.status(500).json({ error: "Webhook processing error" });
  }
});
