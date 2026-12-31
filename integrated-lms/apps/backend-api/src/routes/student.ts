import { Router } from "express";
import { PortalType, SubmissionStatus } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { validateAttachmentPayload } from "../lib/fileValidation";
import { auditAction, notifyUsers } from "../lib/notify";
import { ADMIN_ROLES, requireAuth, requireRole } from "../middleware/auth";

export const studentRouter = Router();

studentRouter.use(requireAuth, requireRole("STUDENT", ...ADMIN_ROLES));

studentRouter.get("/dashboard", async (req, res) => {
  try {
    const student = await prisma.student.findUnique({
      where: { userId: req.auth!.userId },
      include: {
        user: { select: { id: true, accountCode: true, fullName: true, email: true, mustChangePassword: true } },
        enrollments: {
          where: { status: { in: ["ACTIVE", "COMPLETED"] } },
          include: {
            course: true,
            batch: {
              include: {
                timetableSlots: { orderBy: { createdAt: "asc" } },
                studyMaterials: {
                  orderBy: { createdAt: "desc" },
                  include: { teacher: { include: { user: { select: { fullName: true } } } } }
                },
                teacherAllocations: {
                  where: { approved: true },
                  include: { teacher: { include: { user: { select: { fullName: true, email: true } } } } }
                }
              }
            },
            payments: { orderBy: { createdAt: "desc" } },
            attendances: { orderBy: { sessionDate: "desc" } },
            examResults: { include: { exam: true }, orderBy: { publishedAt: "desc" } }
          }
        },
        submissions: {
          where: { assignment: { status: "PUBLISHED" } },
          include: {
            assignment: {
              include: {
                course: true,
                teacher: { include: { user: { select: { fullName: true, email: true } } } }
              }
            },
            enrollment: { include: { batch: true } }
          },
          orderBy: { createdAt: "desc" }
        }
      }
    });

    if (!student) {
      return res.json({
        student: null,
        enrollments: [],
        assignments: [],
        attendanceSummary: { total: 0, present: 0, absent: 0, percentage: 0, records: [] },
        examResults: [],
        payments: [],
        kpis: { myCourses: 0, newAssignments: 0, pendingAssignments: 0, submittedAssignments: 0, evaluatedAssignments: 0, attendancePercent: 0 }
      });
    }

    const now = new Date();
    const activeEnrollmentIds = new Set(student.enrollments.filter((e) => e.status === "ACTIVE").map((e) => e.id));

    const assignments = student.submissions
      .filter((s) => activeEnrollmentIds.has(s.enrollmentId))
      .map((s) => {
        const effectiveStatus =
          (s.status === "NEW" || s.status === "PENDING") && s.assignment.dueDate < now ? "OVERDUE" : s.status;
        return {
          submissionId: s.id,
          assignmentId: s.assignmentId,
          title: s.assignment.title,
          topic: s.assignment.topic,
          instructions: s.assignment.instructions,
          courseId: s.assignment.courseId,
          courseTitle: s.assignment.course.title,
          batchName: s.enrollment.batch?.name || "Enrolled Track",
          teacherName: s.assignment.teacher.user.fullName,
          totalMarks: s.assignment.totalMarks,
          dueDate: s.assignment.dueDate,
          allowResubmission: s.assignment.allowResubmission,
          allowLate: s.assignment.allowLate,
          attachmentName: s.assignment.attachmentName,
          hasTeacherAttachment: Boolean(s.assignment.attachmentData),
          status: effectiveStatus,
          submissionText: s.submissionText,
          submittedFileName: s.submittedFileName,
          hasSubmittedFile: Boolean(s.submittedFileData),
          submittedAt: s.submittedAt,
          marks: s.marks,
          feedback: s.feedback,
          evaluatedAt: s.evaluatedAt
        };
      });

    const attRecords = student.enrollments.flatMap((e) =>
      e.attendances.map((a) => ({
        id: a.id,
        courseTitle: e.course.title,
        batchName: e.batch?.name || "",
        sessionTitle: a.sessionTitle,
        sessionDate: a.sessionDate,
        status: a.status
      }))
    );
    const presentCount = attRecords.filter((a) => a.status === "PRESENT" || a.status === "LATE").length;
    const attendancePercent = attRecords.length > 0 ? Math.round((presentCount / attRecords.length) * 100) : 0;

    const examResults = student.enrollments.flatMap((e) =>
      e.examResults.map((r) => ({
        id: r.id,
        courseTitle: e.course.title,
        examTitle: r.exam.title,
        marks: r.marks,
        totalMarks: r.exam.totalMarks,
        grade: r.grade,
        remarks: r.remarks,
        publishedAt: r.publishedAt
      }))
    );

    const payments = student.enrollments.flatMap((e) =>
      e.payments.map((p) => ({
        id: p.id,
        orderId: p.razorpayOrderId,
        courseTitle: e.course.title,
        amountRupees: Math.round(p.amountInPaise / 100),
        status: p.status,
        createdAt: p.createdAt
      }))
    );

    const studyMaterials = student.enrollments
      .filter((e) => e.status === "ACTIVE" && e.batch)
      .flatMap((e) =>
        (e.batch?.studyMaterials || []).map((m) => ({
          id: m.id,
          title: m.title,
          description: m.description,
          materialType: m.materialType,
          resourceUrl: m.resourceUrl,
          fileName: m.fileName,
          hasFile: Boolean(m.fileData),
          courseTitle: e.course.title,
          batchName: e.batch?.name || "",
          teacherName: m.teacher.user.fullName,
          createdAt: m.createdAt
        }))
      );

    const timetableSlots = student.enrollments
      .filter((e) => e.status === "ACTIVE" && e.batch)
      .flatMap((e) =>
        (e.batch?.timetableSlots || []).map((t) => ({
          id: t.id,
          courseTitle: e.course.title,
          batchName: e.batch?.name || "",
          dayOfWeek: t.dayOfWeek,
          startTime: t.startTime,
          endTime: t.endTime,
          topic: t.topic,
          mode: t.mode,
          meetingUrl: t.meetingUrl,
          teacherName: t.teacherName
        }))
      );

    return res.json({
      student: {
        id: student.id,
        studentCode: student.studentCode,
        accountCode: student.user.accountCode || student.studentCode,
        fullName: student.user.fullName,
        email: student.user.email,
        mustChangePassword: student.user.mustChangePassword,
        mobile: student.mobile,
        qualification: student.qualification,
        college: student.college
      },
      enrollments: student.enrollments.map((e) => ({
        id: e.id,
        courseId: e.courseId,
        courseTitle: e.course.title,
        duration: e.course.duration,
        feeRupees: Math.round(e.course.feeInPaise / 100),
        batchId: e.batchId,
        batchName: e.batch?.name || null,
        batchCode: e.batch?.code || null,
        batchStartDate: e.batch?.startDate || null,
        batchEndDate: e.batch?.endDate || null,
        mode: e.batch?.mode || null,
        schedule: e.batch?.schedule || null,
        teachers: e.batch?.teacherAllocations.map((ta) => ta.teacher.user.fullName) || [],
        status: e.status
      })),
      assignments,
      studyMaterials,
      timetableSlots,
      attendanceSummary: {
        total: attRecords.length,
        present: presentCount,
        absent: attRecords.length - presentCount,
        percentage: attendancePercent,
        records: attRecords
      },
      examResults,
      payments,
      kpis: {
        myCourses: student.enrollments.length,
        newAssignments: assignments.filter((a) => a.status === "NEW").length,
        pendingAssignments: assignments.filter((a) => ["NEW", "PENDING", "OVERDUE", "RESUBMISSION_REQUIRED"].includes(a.status)).length,
        submittedAssignments: assignments.filter((a) => ["SUBMITTED", "LATE"].includes(a.status)).length,
        evaluatedAssignments: assignments.filter((a) => a.status === "EVALUATED").length,
        attendancePercent
      }
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to load student dashboard" });
  }
});

// STUDENT ASSIGNMENT SUBMISSION (ISOLATED PER INDIVIDUAL STUDENT)
studentRouter.post("/assignments/:assignmentId/submit", async (req, res) => {
  try {
    const parsed = z.object({
      submissionText: z.string().optional().nullable(),
      submittedFileName: z.string().optional().nullable(),
      submittedFileMime: z.string().optional().nullable(),
      submittedFileData: z.string().optional().nullable()
    }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid submission payload" });

    const d = parsed.data;
    if (!d.submissionText?.trim() && !d.submittedFileData) {
      return res.status(400).json({ error: "Please provide text notes or upload a submission file." });
    }

    const fileErr = validateAttachmentPayload(d.submittedFileName, d.submittedFileData);
    if (fileErr) return res.status(400).json({ error: fileErr });

    const student = await prisma.student.findUnique({ where: { userId: req.auth!.userId }, include: { user: true } });
    if (!student) return res.status(403).json({ error: "Student profile required" });

    const sub = await prisma.assignmentSubmission.findUnique({
      where: {
        assignmentId_studentId: {
          assignmentId: String(req.params.assignmentId),
          studentId: student.id
        }
      },
      include: {
        assignment: { include: { teacher: true } },
        enrollment: true
      }
    });

    if (!sub || sub.enrollment.status !== "ACTIVE") {
      return res.status(403).json({ error: "Forbidden: assignment is not assigned to your active enrollment." });
    }

    if (
      (sub.status === "SUBMITTED" || sub.status === "LATE" || sub.status === "EVALUATED") &&
      !sub.assignment.allowResubmission
    ) {
      return res.status(400).json({ error: "Assignment already submitted and resubmission is disabled." });
    }

    const now = new Date();
    const isLate = now > sub.assignment.dueDate;
    if (isLate && !sub.assignment.allowLate) {
      return res.status(400).json({ error: "Submission deadline has passed and late submissions are closed." });
    }

    const updated = await prisma.assignmentSubmission.update({
      where: { id: sub.id },
      data: {
        status: isLate ? SubmissionStatus.LATE : SubmissionStatus.SUBMITTED,
        submissionText: d.submissionText?.trim() || null,
        submittedFileName: d.submittedFileName || null,
        submittedFileMime: d.submittedFileMime || null,
        submittedFileData: d.submittedFileData || null,
        submittedAt: now
      }
    });

    await notifyUsers([sub.assignment.teacher.userId], {
      title: `Submission Received: ${sub.assignment.title}`,
      message: `${student.user.fullName} submitted their work (${isLate ? "Late" : "On time"}).`,
      type: "SUBMISSION",
      link: "/portals/teacher/dashboard"
    });

    await auditAction({
      userId: req.auth?.userId,
      action: "ASSIGNMENT_SUBMITTED",
      portal: PortalType.STUDENT,
      ipAddress: req.ip,
      metadata: { assignmentId: sub.assignmentId, submissionId: sub.id }
    });

    return res.json({
      submission: {
        id: updated.id,
        status: updated.status,
        submittedAt: updated.submittedAt,
        submittedFileName: updated.submittedFileName
      }
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to submit assignment" });
  }
});

// PROTECTED DOWNLOADS (ENFORCES STRICT STUDENT / TEACHER ISOLATION)
studentRouter.get("/files/assignment/:assignmentId", async (req, res) => {
  try {
    const isAdmin = req.auth!.roles.some((r) => ADMIN_ROLES.includes(r));
    const assignment = await prisma.assignment.findUnique({ where: { id: String(req.params.assignmentId) } });
    if (!assignment || !assignment.attachmentData) return res.status(404).json({ error: "Attachment not found" });

    if (!isAdmin) {
      const student = await prisma.student.findUnique({ where: { userId: req.auth!.userId } });
      const hasTarget = student
        ? await prisma.assignmentSubmission.findUnique({
            where: { assignmentId_studentId: { assignmentId: assignment.id, studentId: student.id } }
          })
        : null;
      if (!hasTarget) return res.status(403).json({ error: "Forbidden" });
    }

    return res.json({
      fileName: assignment.attachmentName,
      mime: assignment.attachmentMime,
      data: assignment.attachmentData
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to download attachment" });
  }
});

studentRouter.patch("/profile", async (req, res) => {
  try {
    const parsed = z
      .object({
        mobile: z.string().min(8).max(15).optional(),
        qualification: z.string().min(2).optional(),
        college: z.string().min(2).optional(),
        fullName: z.string().min(2).optional()
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid profile fields" });

    const student = await prisma.student.findUnique({ where: { userId: req.auth!.userId } });
    if (!student) return res.status(404).json({ error: "Student profile not found" });

    const d = parsed.data;
    if (d.fullName || d.mobile) {
      await prisma.user.update({
        where: { id: student.userId },
        data: {
          ...(d.fullName ? { fullName: d.fullName } : {}),
          ...(d.mobile ? { phone: d.mobile } : {})
        }
      });
    }
    const updated = await prisma.student.update({
      where: { id: student.id },
      data: {
        ...(d.mobile ? { mobile: d.mobile } : {}),
        ...(d.qualification ? { qualification: d.qualification } : {}),
        ...(d.college ? { college: d.college } : {})
      }
    });

    await auditAction({
      userId: req.auth?.userId,
      action: "STUDENT_PROFILE_UPDATED",
      portal: PortalType.STUDENT,
      ipAddress: req.ip
    });

    return res.json({ student: updated });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to update student profile" });
  }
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
