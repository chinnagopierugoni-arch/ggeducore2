import { Router } from "express";
import { AssignmentStatus, AttendanceStatus, PortalType, SubmissionStatus } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { validateAttachmentPayload } from "../lib/fileValidation";
import { auditAction, distributePublishedAssignment, notifyUsers } from "../lib/notify";
import { ADMIN_ROLES, requireAuth, requireRole } from "../middleware/auth";

export const teacherRouter = Router();

teacherRouter.use(requireAuth, requireRole("TEACHER", ...ADMIN_ROLES));

async function getTeacherForRequest(userId: string) {
  return prisma.teacherProfile.findUnique({
    where: { userId },
    include: {
      user: { select: { id: true, fullName: true, email: true } },
      allocations: {
        include: {
          course: true,
          batch: {
            include: {
              timetableSlots: { orderBy: { createdAt: "asc" } },
              enrollments: {
                where: { status: "ACTIVE" },
                include: {
                  student: {
                    include: { user: { select: { id: true, fullName: true, email: true, status: true } } }
                  }
                }
              }
            }
          }
        }
      }
    }
  });
}

teacherRouter.get("/dashboard", async (req, res) => {
  try {
    const teacher = await getTeacherForRequest(req.auth!.userId);
    if (!teacher) {
      return res.json({
        approvedByAdmin: false,
        teacher: null,
        kpis: { myCourses: 0, myBatches: 0, totalStudents: 0, activeAssignments: 0, pendingSubmissions: 0, evaluatedSubmissions: 0 },
        allocations: [],
        recentSubmissions: []
      });
    }

    const approvedAllocations = teacher.allocations.filter((a) => a.approved);
    const courseIds = new Set(approvedAllocations.map((a) => a.courseId));
    const studentIds = new Set<string>();
    for (const alloc of approvedAllocations) {
      for (const e of alloc.batch.enrollments) {
        if (e.student.user.status === "ACTIVE") studentIds.add(e.studentId);
      }
    }

    const assignments = await prisma.assignment.findMany({
      where: { teacherId: teacher.id },
      include: {
        course: true,
        targets: { include: { batch: true } },
        submissions: {
          include: {
            student: { include: { user: { select: { fullName: true, email: true } } } }
          },
          orderBy: { updatedAt: "desc" }
        }
      },
      orderBy: { createdAt: "desc" }
    });

    const allSubs = assignments.flatMap((a) => a.submissions);
    const recentSubmissions = allSubs
      .filter((s) => ["SUBMITTED", "LATE", "EVALUATED"].includes(s.status))
      .slice(0, 10)
      .map((s) => ({
        id: s.id,
        assignmentId: s.assignmentId,
        studentName: s.student.user.fullName,
        studentCode: s.student.studentCode,
        status: s.status,
        submittedAt: s.submittedAt,
        marks: s.marks
      }));

    return res.json({
      approvedByAdmin: teacher.approvedByAdmin,
      teacher: {
        id: teacher.id,
        teacherCode: teacher.teacherCode,
        fullName: teacher.user.fullName,
        email: teacher.user.email,
        specialization: teacher.specialization
      },
      kpis: {
        myCourses: courseIds.size,
        myBatches: approvedAllocations.length,
        totalStudents: studentIds.size,
        activeAssignments: assignments.filter((a) => a.status === "PUBLISHED").length,
        pendingSubmissions: allSubs.filter((s) => ["SUBMITTED", "LATE"].includes(s.status)).length,
        evaluatedSubmissions: allSubs.filter((s) => s.status === "EVALUATED").length
      },
      allocations: teacher.allocations.map((a) => ({
        id: a.id,
        approved: a.approved,
        designation: a.designation,
        subjectModule: a.subjectModule,
        startDate: a.startDate,
        endDate: a.endDate,
        timetableNote: a.timetableNote,
        courseId: a.courseId,
        courseTitle: a.course.title,
        courseDuration: a.course.duration,
        batchId: a.batchId,
        batchName: a.batch.name,
        batchCode: a.batch.code,
        batchStartDate: a.batch.startDate,
        batchEndDate: a.batch.endDate,
        batchStatus: a.batch.status,
        mode: a.batch.mode,
        schedule: a.batch.schedule,
        timetableSlots: a.approved ? a.batch.timetableSlots : [],
        studentsCount: a.batch.enrollments.length,
        students: a.approved
          ? a.batch.enrollments.map((e) => ({
              enrollmentId: e.id,
              studentId: e.studentId,
              studentCode: e.student.studentCode,
              fullName: e.student.user.fullName,
              email: e.student.user.email,
              mobile: e.student.mobile
            }))
          : []
      })),
      recentSubmissions
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to load teacher dashboard" });
  }
});

teacherRouter.get("/assignments", async (req, res) => {
  try {
    const teacher = await prisma.teacherProfile.findUnique({ where: { userId: req.auth!.userId } });
    if (!teacher) return res.json({ assignments: [] });

    const assignments = await prisma.assignment.findMany({
      where: { teacherId: teacher.id },
      orderBy: { createdAt: "desc" },
      include: {
        course: true,
        targets: { include: { batch: true } },
        submissions: true
      }
    });

    const now = new Date();
    return res.json({
      assignments: assignments.map((a) => ({
        id: a.id,
        title: a.title,
        topic: a.topic,
        instructions: a.instructions,
        courseId: a.courseId,
        courseTitle: a.course.title,
        attachmentName: a.attachmentName,
        hasAttachment: Boolean(a.attachmentData),
        totalMarks: a.totalMarks,
        issueDate: a.issueDate,
        dueDate: a.dueDate,
        allowResubmission: a.allowResubmission,
        allowLate: a.allowLate,
        status: a.status,
        publishedAt: a.publishedAt,
        batches: a.targets.map((t) => ({ id: t.batchId, name: t.batch.name })),
        stats: {
          totalStudents: a.submissions.length,
          submitted: a.submissions.filter((s) => ["SUBMITTED", "LATE", "EVALUATED"].includes(s.status)).length,
          pending: a.submissions.filter((s) => ["NEW", "PENDING"].includes(s.status) && a.dueDate >= now).length,
          overdue: a.submissions.filter((s) => ["NEW", "PENDING"].includes(s.status) && a.dueDate < now).length,
          evaluated: a.submissions.filter((s) => s.status === "EVALUATED").length
        }
      }))
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to load assignments" });
  }
});

const createAssignmentSchema = z.object({
  title: z.string().min(3).max(200),
  courseId: z.string().uuid(),
  batchIds: z.array(z.string().uuid()).min(1),
  topic: z.string().optional(),
  instructions: z.string().min(5),
  attachmentName: z.string().optional().nullable(),
  attachmentMime: z.string().optional().nullable(),
  attachmentData: z.string().optional().nullable(),
  totalMarks: z.number().int().min(1).max(1000).default(100),
  dueDate: z.string(),
  submissionFormat: z.string().default("FILE_AND_TEXT"),
  maxFileSizeMb: z.number().int().min(1).max(25).default(5),
  allowResubmission: z.boolean().default(false),
  allowLate: z.boolean().default(true),
  publishNow: z.boolean().default(true)
});

// ONE-TO-MANY ASSIGNMENT CREATION & BATCH DISTRIBUTION
teacherRouter.post("/assignments", async (req, res) => {
  try {
    const parsed = createAssignmentSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid assignment fields", details: parsed.error.flatten() });
    }
    const d = parsed.data;

    const fileErr = validateAttachmentPayload(d.attachmentName, d.attachmentData);
    if (fileErr) return res.status(400).json({ error: fileErr });

    const teacher = await prisma.teacherProfile.findUnique({
      where: { userId: req.auth!.userId },
      include: { allocations: true }
    });
    if (!teacher) return res.status(403).json({ error: "Teacher profile required" });

    // Security check: Teacher can ONLY create assignments for Admin-approved courses & batches!
    const approvedAllocations = teacher.allocations.filter((a) => a.approved && a.courseId === d.courseId);
    const approvedBatchIds = new Set(approvedAllocations.map((a) => a.batchId));
    const unauthorizedBatch = d.batchIds.find((bId) => !approvedBatchIds.has(bId));
    if (!teacher.approvedByAdmin || unauthorizedBatch) {
      return res.status(403).json({
        error: "Forbidden: You can only publish assignments for courses & batches approved for you by Admin."
      });
    }

    // Create EXACTLY ONE assignment master record + AssignmentTarget rows
    const assignment = await prisma.assignment.create({
      data: {
        teacherId: teacher.id,
        courseId: d.courseId,
        title: d.title,
        topic: d.topic,
        instructions: d.instructions,
        attachmentName: d.attachmentName || null,
        attachmentMime: d.attachmentMime || null,
        attachmentData: d.attachmentData || null,
        totalMarks: d.totalMarks,
        dueDate: new Date(d.dueDate),
        submissionFormat: d.submissionFormat,
        maxFileSizeMb: d.maxFileSizeMb,
        allowResubmission: d.allowResubmission,
        allowLate: d.allowLate,
        status: d.publishNow ? AssignmentStatus.PUBLISHED : AssignmentStatus.DRAFT,
        publishedAt: d.publishNow ? new Date() : null,
        targets: {
          create: d.batchIds.map((batchId) => ({ batchId, targetType: "BATCH" }))
        }
      },
      include: { targets: true, course: true }
    });

    let distributedCount = 0;
    if (d.publishNow) {
      const dist = await distributePublishedAssignment(assignment.id, d.batchIds);
      distributedCount = dist.distributedCount;
    }

    await auditAction({
      userId: req.auth?.userId,
      action: d.publishNow ? "ASSIGNMENT_PUBLISHED" : "ASSIGNMENT_DRAFT_CREATED",
      portal: PortalType.TEACHER,
      ipAddress: req.ip,
      metadata: { assignmentId: assignment.id, courseId: d.courseId, batchIds: d.batchIds, distributedCount }
    });

    return res.status(201).json({
      assignment: {
        id: assignment.id,
        title: assignment.title,
        status: assignment.status,
        courseTitle: assignment.course.title,
        dueDate: assignment.dueDate,
        totalMarks: assignment.totalMarks
      },
      distributedCount
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to create assignment" });
  }
});

teacherRouter.post("/assignments/:id/publish", async (req, res) => {
  try {
    const teacher = await prisma.teacherProfile.findUnique({ where: { userId: req.auth!.userId } });
    const assignment = await prisma.assignment.findUnique({
      where: { id: req.params.id },
      include: { targets: true }
    });
    if (!assignment) return res.status(404).json({ error: "Assignment not found" });
    if (!teacher || (assignment.teacherId !== teacher.id && !req.auth!.roles.some((r) => ADMIN_ROLES.includes(r)))) {
      return res.status(403).json({ error: "Forbidden: not your assignment" });
    }

    await prisma.assignment.update({
      where: { id: assignment.id },
      data: { status: "PUBLISHED", publishedAt: new Date() }
    });
    const dist = await distributePublishedAssignment(
      assignment.id,
      assignment.targets.map((t) => t.batchId)
    );
    return res.json({ ok: true, distributedCount: dist.distributedCount });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to publish assignment" });
  }
});

teacherRouter.get("/assignments/:id/submissions", async (req, res) => {
  try {
    const teacher = await prisma.teacherProfile.findUnique({ where: { userId: req.auth!.userId } });
    const isAdmin = req.auth!.roles.some((r) => ADMIN_ROLES.includes(r));

    const assignment = await prisma.assignment.findUnique({
      where: { id: req.params.id },
      include: {
        course: true,
        targets: { include: { batch: true } },
        submissions: {
          orderBy: { createdAt: "asc" },
          include: {
            student: { include: { user: { select: { id: true, fullName: true, email: true } } } },
            enrollment: { include: { batch: true } }
          }
        }
      }
    });
    if (!assignment) return res.status(404).json({ error: "Assignment not found" });
    if (!isAdmin && (!teacher || assignment.teacherId !== teacher.id)) {
      return res.status(403).json({ error: "Forbidden: you cannot access submissions for unassigned courses" });
    }

    const now = new Date();
    const submissions = assignment.submissions.map((s) => {
      const effectiveStatus =
        (s.status === "NEW" || s.status === "PENDING") && assignment.dueDate < now ? "OVERDUE" : s.status;
      return {
        id: s.id,
        studentId: s.studentId,
        studentCode: s.student.studentCode,
        studentName: s.student.user.fullName,
        studentEmail: s.student.user.email,
        batchName: s.enrollment.batch?.name || "",
        status: effectiveStatus,
        submissionText: s.submissionText,
        submittedFileName: s.submittedFileName,
        hasFile: Boolean(s.submittedFileData),
        submittedAt: s.submittedAt,
        marks: s.marks,
        feedback: s.feedback,
        evaluatedAt: s.evaluatedAt
      };
    });

    return res.json({
      assignment: {
        id: assignment.id,
        title: assignment.title,
        courseTitle: assignment.course.title,
        dueDate: assignment.dueDate,
        totalMarks: assignment.totalMarks,
        batches: assignment.targets.map((t) => t.batch.name)
      },
      summary: {
        totalAssigned: submissions.length,
        submitted: submissions.filter((s) => ["SUBMITTED", "LATE", "EVALUATED"].includes(s.status)).length,
        pending: submissions.filter((s) => ["NEW", "PENDING", "RESUBMISSION_REQUIRED"].includes(s.status)).length,
        late: submissions.filter((s) => s.status === "LATE").length,
        overdue: submissions.filter((s) => s.status === "OVERDUE").length,
        evaluated: submissions.filter((s) => s.status === "EVALUATED").length
      },
      submissions
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to fetch submissions" });
  }
});

teacherRouter.patch("/submissions/:submissionId/evaluate", async (req, res) => {
  try {
    const parsed = z.object({
      marks: z.number().int().min(0).optional(),
      feedback: z.string().min(1),
      requestResubmission: z.boolean().default(false)
    }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid evaluation payload" });

    const teacher = await prisma.teacherProfile.findUnique({ where: { userId: req.auth!.userId } });
    const isAdmin = req.auth!.roles.some((r) => ADMIN_ROLES.includes(r));

    const sub = await prisma.assignmentSubmission.findUnique({
      where: { id: req.params.submissionId },
      include: { assignment: { include: { course: true } }, student: true }
    });
    if (!sub) return res.status(404).json({ error: "Submission record not found" });
    if (!isAdmin && (!teacher || sub.assignment.teacherId !== teacher.id)) {
      return res.status(403).json({ error: "Forbidden: cannot evaluate another teacher's assignment" });
    }

    const d = parsed.data;
    if (!d.requestResubmission && (d.marks === undefined || d.marks > sub.assignment.totalMarks)) {
      return res.status(400).json({ error: `Marks must be between 0 and ${sub.assignment.totalMarks}` });
    }

    const updated = await prisma.assignmentSubmission.update({
      where: { id: sub.id },
      data: {
        marks: d.requestResubmission ? null : d.marks,
        feedback: d.feedback,
        status: d.requestResubmission ? SubmissionStatus.RESUBMISSION_REQUIRED : SubmissionStatus.EVALUATED,
        evaluatedByUserId: req.auth?.userId,
        evaluatedAt: new Date()
      }
    });

    await notifyUsers([sub.student.userId], {
      title: d.requestResubmission
        ? `Resubmission Requested: ${sub.assignment.title}`
        : `Assignment Evaluated: ${sub.assignment.title}`,
      message: d.requestResubmission
        ? `Feedback: ${d.feedback}`
        : `You scored ${d.marks}/${sub.assignment.totalMarks}. Feedback: ${d.feedback}`,
      type: "EVALUATION",
      link: "/portals/student/dashboard"
    });

    await auditAction({
      userId: req.auth?.userId,
      action: "ASSIGNMENT_SUBMISSION_EVALUATED",
      portal: PortalType.TEACHER,
      ipAddress: req.ip,
      metadata: { submissionId: sub.id, marks: d.marks, requestResubmission: d.requestResubmission }
    });

    return res.json({ submission: updated });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to evaluate submission" });
  }
});

// CLASS ATTENDANCE MARKING FOR AUTHORIZED BATCH
teacherRouter.post("/attendance/bulk", async (req, res) => {
  try {
    const parsed = z.object({
      batchId: z.string().uuid(),
      sessionTitle: z.string().min(2),
      records: z.array(
        z.object({
          enrollmentId: z.string().uuid(),
          status: z.enum(["PRESENT", "ABSENT", "LATE"])
        })
      ).min(1)
    }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid attendance payload" });

    const teacher = await prisma.teacherProfile.findUnique({ where: { userId: req.auth!.userId }, include: { allocations: true } });
    const isAdmin = req.auth!.roles.some((r) => ADMIN_ROLES.includes(r));
    const authorized = isAdmin || teacher?.allocations.some((a) => a.batchId === parsed.data.batchId && a.approved);
    if (!authorized) return res.status(403).json({ error: "Forbidden: batch not assigned to you" });

    for (const r of parsed.data.records) {
      await prisma.studentAttendance.upsert({
        where: {
          enrollmentId_batchId_sessionTitle: {
            enrollmentId: r.enrollmentId,
            batchId: parsed.data.batchId,
            sessionTitle: parsed.data.sessionTitle
          }
        },
        update: { status: r.status as AttendanceStatus, markedByUserId: req.auth?.userId },
        create: {
          enrollmentId: r.enrollmentId,
          batchId: parsed.data.batchId,
          sessionTitle: parsed.data.sessionTitle,
          status: r.status as AttendanceStatus,
          markedByUserId: req.auth?.userId
        }
      });
    }

    return res.json({ ok: true, markedCount: parsed.data.records.length });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to mark attendance" });
  }
});

// STUDY MATERIALS FOR ASSIGNED COURSE & BATCH
teacherRouter.get("/materials", async (req, res) => {
  try {
    const teacher = await prisma.teacherProfile.findUnique({ where: { userId: req.auth!.userId } });
    if (!teacher) return res.json({ materials: [] });
    const materials = await prisma.studyMaterial.findMany({
      where: { teacherId: teacher.id },
      orderBy: { createdAt: "desc" },
      include: { course: true, batch: true }
    });
    return res.json({
      materials: materials.map((m) => ({
        id: m.id,
        title: m.title,
        description: m.description,
        materialType: m.materialType,
        resourceUrl: m.resourceUrl,
        fileName: m.fileName,
        hasFile: Boolean(m.fileData),
        courseId: m.courseId,
        courseTitle: m.course.title,
        batchId: m.batchId,
        batchName: m.batch.name,
        createdAt: m.createdAt
      }))
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to fetch study materials" });
  }
});

teacherRouter.post("/materials", async (req, res) => {
  try {
    const parsed = z
      .object({
        courseId: z.string().uuid(),
        batchId: z.string().uuid(),
        title: z.string().min(2).max(200),
        description: z.string().optional(),
        materialType: z.enum(["NOTES", "PDF", "LINK", "VIDEO"]).default("NOTES"),
        resourceUrl: z.string().optional().nullable(),
        fileName: z.string().optional().nullable(),
        fileMime: z.string().optional().nullable(),
        fileData: z.string().optional().nullable()
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid study material payload" });

    const d = parsed.data;
    const fileErr = validateAttachmentPayload(d.fileName, d.fileData);
    if (fileErr) return res.status(400).json({ error: fileErr });

    const teacher = await prisma.teacherProfile.findUnique({
      where: { userId: req.auth!.userId },
      include: { allocations: true }
    });
    if (!teacher || !teacher.approvedByAdmin) {
      return res.status(403).json({ error: "Forbidden: active approved teacher profile required" });
    }
    const authorized = teacher.allocations.some(
      (a) => a.batchId === d.batchId && a.courseId === d.courseId && a.approved
    );
    if (!authorized) {
      return res.status(403).json({ error: "Forbidden: you can only upload materials for your assigned batch" });
    }

    const material = await prisma.studyMaterial.create({
      data: {
        courseId: d.courseId,
        batchId: d.batchId,
        teacherId: teacher.id,
        title: d.title,
        description: d.description,
        materialType: d.materialType,
        resourceUrl: d.resourceUrl || null,
        fileName: d.fileName || null,
        fileMime: d.fileMime || null,
        fileData: d.fileData || null
      },
      include: { course: true, batch: true }
    });

    const enrollments = await prisma.enrollment.findMany({
      where: { batchId: d.batchId, status: "ACTIVE" },
      include: { student: true }
    });
    await notifyUsers(
      enrollments.map((e) => e.student.userId),
      {
        title: `New Study Material: ${d.title}`,
        message: `${material.course.title} (${material.batch.name}) · ${d.materialType}`,
        type: "MATERIAL",
        link: "/portals/student/dashboard"
      }
    );

    await auditAction({
      userId: req.auth?.userId,
      action: "STUDY_MATERIAL_UPLOADED",
      portal: PortalType.TEACHER,
      ipAddress: req.ip,
      metadata: { materialId: material.id, batchId: d.batchId }
    });

    return res.status(201).json({ material: { id: material.id, title: material.title } });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to upload material" });
  }
});

teacherRouter.post("/timetable", async (req, res) => {
  try {
    const parsed = z
      .object({
        batchId: z.string().uuid(),
        dayOfWeek: z.string().min(2),
        startTime: z.string().min(2),
        endTime: z.string().min(2),
        topic: z.string().min(2),
        mode: z.string().default("ONLINE"),
        meetingUrl: z.string().optional()
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid timetable payload" });

    const teacher = await prisma.teacherProfile.findUnique({
      where: { userId: req.auth!.userId },
      include: { allocations: true, user: { select: { fullName: true } } }
    });
    const isAdmin = req.auth!.roles.some((r) => ADMIN_ROLES.includes(r));
    const authorized =
      isAdmin || teacher?.allocations.some((a) => a.batchId === parsed.data.batchId && a.approved);
    if (!authorized) return res.status(403).json({ error: "Forbidden: unauthorized batch" });

    const slot = await prisma.timetableSlot.create({
      data: {
        batchId: parsed.data.batchId,
        dayOfWeek: parsed.data.dayOfWeek,
        startTime: parsed.data.startTime,
        endTime: parsed.data.endTime,
        topic: parsed.data.topic,
        mode: parsed.data.mode,
        meetingUrl: parsed.data.meetingUrl || null,
        teacherName: teacher?.user.fullName || "Faculty"
      }
    });
    return res.status(201).json({ slot });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to create timetable slot" });
  }
});

// EXAM & MARKS MANAGEMENT FOR AUTHORIZED BATCH
teacherRouter.post("/exams", async (req, res) => {
  try {
    const parsed = z.object({
      courseId: z.string().uuid(),
      batchId: z.string().uuid(),
      title: z.string().min(2),
      totalMarks: z.number().int().min(1).default(100),
      examDate: z.string(),
      results: z.array(z.object({ enrollmentId: z.string().uuid(), studentId: z.string().uuid(), marks: z.number().int().min(0), remarks: z.string().optional() })).optional()
    }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid exam payload" });

    const d = parsed.data;
    const teacher = await prisma.teacherProfile.findUnique({ where: { userId: req.auth!.userId }, include: { allocations: true } });
    const isAdmin = req.auth!.roles.some((r) => ADMIN_ROLES.includes(r));
    const authorized = isAdmin || teacher?.allocations.some((a) => a.batchId === d.batchId && a.courseId === d.courseId && a.approved);
    if (!authorized) return res.status(403).json({ error: "Forbidden: unauthorized batch" });

    const exam = await prisma.exam.create({
      data: {
        courseId: d.courseId,
        batchId: d.batchId,
        title: d.title,
        totalMarks: d.totalMarks,
        examDate: new Date(d.examDate),
        createdByUserId: req.auth?.userId
      }
    });

    if (d.results?.length) {
      for (const r of d.results) {
        const pct = (r.marks / d.totalMarks) * 100;
        const grade = pct >= 90 ? "A+" : pct >= 75 ? "A" : pct >= 60 ? "B" : pct >= 40 ? "C" : "F";
        await prisma.examResult.upsert({
          where: { examId_studentId: { examId: exam.id, studentId: r.studentId } },
          update: { marks: r.marks, grade, remarks: r.remarks },
          create: { examId: exam.id, studentId: r.studentId, enrollmentId: r.enrollmentId, marks: r.marks, grade, remarks: r.remarks }
        });
      }
    }

    return res.status(201).json({ exam });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to publish exam" });
  }
});

// Scoped Student Academic Support Insights ONLY for this teacher's approved batches
teacherRouter.get("/student-insights", async (req, res) => {
  try {
    const teacher = await prisma.teacherProfile.findUnique({
      where: { userId: req.auth!.userId },
      include: {
        allocations: {
          where: { approved: true },
          select: {
            batchId: true,
            course: { select: { title: true } },
            batch: {
              select: {
                id: true,
                code: true,
                name: true,
                enrollments: {
                  where: { status: "ACTIVE" },
                  include: {
                    student: {
                      select: { id: true, studentCode: true, user: { select: { fullName: true, email: true } } }
                    },
                    attendances: { select: { status: true } },
                    submissions: {
                      where: { assignment: { status: "PUBLISHED" } },
                      select: { status: true, marks: true, assignment: { select: { totalMarks: true, dueDate: true } } }
                    }
                  }
                }
              }
            }
          }
        }
      }
    });
    if (!teacher) return res.json({ insights: [] });

    const now = new Date();
    const insights: any[] = [];
    for (const al of teacher.allocations) {
      for (const e of al.batch.enrollments) {
        const attTotal = e.attendances.length;
        const attPresent = e.attendances.filter((a) => a.status === "PRESENT" || a.status === "LATE").length;
        const attPct = attTotal > 0 ? Math.round((attPresent / attTotal) * 100) : null;
        const overdue = e.submissions.filter(
          (s) => s.status === "OVERDUE" || ((s.status === "NEW" || s.status === "PENDING") && s.assignment.dueDate < now)
        ).length;
        const pending = e.submissions.filter((s) => ["NEW", "PENDING", "OVERDUE"].includes(s.status)).length;
        const flags: string[] = [];
        if (attPct !== null && attPct < 75) flags.push(`Low Attendance (${attPct}%)`);
        if (overdue > 0) flags.push(`${overdue} Overdue Assignment(s)`);
        else if (pending >= 2) flags.push(`${pending} Pending Assignments`);

        if (flags.length > 0) {
          insights.push({
            studentId: e.studentId,
            studentCode: e.student.studentCode,
            fullName: e.student.user.fullName,
            email: e.student.user.email,
            courseTitle: al.course.title,
            batchCode: al.batch.code,
            attendancePct: attPct,
            pendingAssignments: pending,
            overdueAssignments: overdue,
            riskFlags: flags
          });
        }
      }
    }
    return res.json({ insights });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to load teacher student insights" });
  }
});
