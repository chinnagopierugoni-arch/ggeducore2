import { Router } from "express";
import { prisma } from "../lib/prisma";
import { ADMIN_ROLES, requireRole } from "../middleware/auth";

export const adminSearchRouter = Router();
adminSearchRouter.use(requireRole(...ADMIN_ROLES));

/**
 * Fast, indexed, paginated Admin Global Search across Students, Teachers, Employees, Courses & Batches.
 */
adminSearchRouter.get("/", async (req, res) => {
  try {
    const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
    const type = typeof req.query.type === "string" ? req.query.type.toLowerCase() : "all";
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(25, Math.max(5, Number(req.query.limit) || 10));
    const skip = (page - 1) * limit;

    const wantAll = type === "all";

    const [students, teachers, employees, courses, batches] = await Promise.all([
      wantAll || type === "students"
        ? prisma.student.findMany({
            where: q
              ? {
                  OR: [
                    { studentCode: { contains: q, mode: "insensitive" } },
                    { mobile: { contains: q, mode: "insensitive" } },
                    { user: { fullName: { contains: q, mode: "insensitive" } } },
                    { user: { email: { contains: q, mode: "insensitive" } } },
                    { user: { accountCode: { contains: q, mode: "insensitive" } } }
                  ]
                }
              : undefined,
            skip: wantAll ? 0 : skip,
            take: limit,
            orderBy: { createdAt: "desc" },
            include: {
              user: { select: { id: true, fullName: true, email: true, status: true, accountCode: true } },
              enrollments: {
                take: 3,
                orderBy: { createdAt: "desc" },
                include: {
                  course: { select: { id: true, title: true, code: true } },
                  batch: {
                    select: {
                      id: true,
                      code: true,
                      name: true,
                      startDate: true,
                      teacherAllocations: {
                        where: { approved: true },
                        take: 2,
                        include: { teacher: { include: { user: { select: { fullName: true } } } } }
                      }
                    }
                  },
                  payments: { select: { status: true, amountInPaise: true }, take: 2 }
                }
              }
            }
          })
        : Promise.resolve([]),

      wantAll || type === "teachers"
        ? prisma.teacherProfile.findMany({
            where: q
              ? {
                  OR: [
                    { teacherCode: { contains: q, mode: "insensitive" } },
                    { specialization: { contains: q, mode: "insensitive" } },
                    { qualification: { contains: q, mode: "insensitive" } },
                    { user: { fullName: { contains: q, mode: "insensitive" } } },
                    { user: { email: { contains: q, mode: "insensitive" } } }
                  ]
                }
              : undefined,
            skip: wantAll ? 0 : skip,
            take: limit,
            orderBy: { createdAt: "desc" },
            include: {
              user: { select: { id: true, fullName: true, email: true, phone: true, status: true } },
              allocations: {
                include: {
                  course: { select: { id: true, title: true, code: true } },
                  batch: {
                    select: {
                      id: true,
                      name: true,
                      code: true,
                      status: true,
                      _count: { select: { enrollments: { where: { status: "ACTIVE" } } } }
                    }
                  }
                }
              }
            }
          })
        : Promise.resolve([]),

      wantAll || type === "employees"
        ? prisma.employee.findMany({
            where: q
              ? {
                  OR: [
                    { employeeCode: { contains: q, mode: "insensitive" } },
                    { department: { name: { contains: q, mode: "insensitive" } } },
                    { designation: { title: { contains: q, mode: "insensitive" } } },
                    { user: { fullName: { contains: q, mode: "insensitive" } } },
                    { user: { email: { contains: q, mode: "insensitive" } } }
                  ]
                }
              : undefined,
            skip: wantAll ? 0 : skip,
            take: limit,
            orderBy: { createdAt: "desc" },
            include: {
              user: { select: { id: true, fullName: true, email: true, phone: true, status: true } },
              department: { select: { name: true } },
              designation: { select: { title: true } }
            }
          })
        : Promise.resolve([]),

      wantAll || type === "courses"
        ? prisma.course.findMany({
            where: {
              deletedAt: null,
              ...(q
                ? {
                    OR: [
                      { title: { contains: q, mode: "insensitive" } },
                      { code: { contains: q, mode: "insensitive" } },
                      { category: { contains: q, mode: "insensitive" } },
                      { courseType: { contains: q, mode: "insensitive" } }
                    ]
                  }
                : {})
            },
            skip: wantAll ? 0 : skip,
            take: limit,
            orderBy: { title: "asc" },
            include: {
              batches: {
                where: { archivedAt: null },
                include: {
                  teacherAllocations: {
                    where: { approved: true },
                    include: { teacher: { include: { user: { select: { fullName: true } } } } }
                  },
                  _count: { select: { enrollments: { where: { status: "ACTIVE" } } } }
                }
              }
            }
          })
        : Promise.resolve([]),

      wantAll || type === "batches"
        ? prisma.batch.findMany({
            where: {
              archivedAt: null,
              ...(q
                ? {
                    OR: [
                      { code: { contains: q, mode: "insensitive" } },
                      { name: { contains: q, mode: "insensitive" } },
                      { intakeMonth: { contains: q, mode: "insensitive" } },
                      { course: { title: { contains: q, mode: "insensitive" } } }
                    ]
                  }
                : {})
            },
            skip: wantAll ? 0 : skip,
            take: limit,
            orderBy: { startDate: "desc" },
            include: {
              course: { select: { id: true, title: true, code: true, feeInPaise: true } },
              teacherAllocations: {
                where: { approved: true },
                include: { teacher: { include: { user: { select: { fullName: true, email: true } } } } }
              },
              _count: { select: { enrollments: { where: { status: "ACTIVE" } } } }
            }
          })
        : Promise.resolve([])
    ]);

    return res.json({
      query: q,
      page,
      limit,
      results: {
        students: students.map((s) => {
          const latestEnroll = s.enrollments[0] || null;
          const latestPayment = latestEnroll?.payments?.[0] || null;
          return {
            id: s.id,
            userId: s.userId,
            studentCode: s.studentCode || s.user.accountCode,
            fullName: s.user.fullName,
            email: s.user.email,
            mobile: s.mobile,
            status: s.user.status,
            courseTitle: latestEnroll?.course?.title || "No course enrolled",
            batchName: latestEnroll?.batch?.name || "Unassigned",
            batchCode: latestEnroll?.batch?.code || null,
            batchStartDate: latestEnroll?.batch?.startDate || null,
            admissionDate: latestEnroll?.enrolledAt || s.createdAt,
            assignedTeacher:
              latestEnroll?.batch?.teacherAllocations?.[0]?.teacher?.user?.fullName || "Unassigned",
            paymentStatus: latestPayment?.status || (latestEnroll ? "ACTIVE" : "NONE")
          };
        }),
        teachers: teachers.map((t) => ({
          id: t.id,
          userId: t.userId,
          teacherCode: t.teacherCode,
          fullName: t.user.fullName,
          email: t.user.email,
          mobile: t.user.phone,
          qualification: t.qualification,
          specialization: t.specialization,
          status: t.user.status,
          approvedByAdmin: t.approvedByAdmin,
          allocations: t.allocations.map((a) => ({
            id: a.id,
            courseTitle: a.course.title,
            batchName: a.batch.name,
            batchCode: a.batch.code,
            batchStatus: a.batch.status,
            studentsCount: a.batch._count.enrollments,
            approved: a.approved
          }))
        })),
        employees: employees.map((e) => ({
          id: e.id,
          userId: e.userId,
          employeeCode: e.employeeCode,
          fullName: e.user.fullName,
          email: e.user.email,
          mobile: e.user.phone,
          department: e.department.name,
          designation: e.designation.title,
          portalAccess: [
            e.allowAdmin && "ADMIN",
            e.allowHrm && "HRM",
            e.allowCrm && "CRM",
            e.allowTeacher && "TEACHER"
          ].filter(Boolean),
          status: e.user.status
        })),
        courses: courses.map((c) => {
          const totalCap = c.batches.reduce((s, b) => s + b.capacity, 0);
          const totalEnr = c.batches.reduce((s, b) => s + b._count.enrollments, 0);
          return {
            id: c.id,
            code: c.code,
            title: c.title,
            category: c.category,
            courseType: c.courseType,
            feeInRupees: Math.round(c.feeInPaise / 100),
            isActive: c.isActive,
            isPublicVisible: c.isPublicVisible,
            batchesCount: c.batches.length,
            totalEnrolled: totalEnr,
            availableSeats: Math.max(0, totalCap - totalEnr),
            batches: c.batches.map((b) => ({
              id: b.id,
              code: b.code,
              name: b.name,
              status: b.status,
              enrolled: b._count.enrollments,
              capacity: b.capacity,
              teachers: b.teacherAllocations.map((ta) => ta.teacher.user.fullName)
            }))
          };
        }),
        batches: batches.map((b) => ({
          id: b.id,
          code: b.code,
          name: b.name,
          intakeMonth: b.intakeMonth,
          status: b.status,
          courseTitle: b.course.title,
          courseCode: b.course.code,
          enrolled: b._count.enrollments,
          capacity: b.capacity,
          availableSeats: Math.max(0, b.capacity - b._count.enrollments),
          teachers: b.teacherAllocations.map((ta) => ta.teacher.user.fullName)
        }))
      }
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Global search failed" });
  }
});

// Full Student Profile Drawer
adminSearchRouter.get("/student/:studentId", async (req, res) => {
  try {
    const student = await prisma.student.findUnique({
      where: { id: String(req.params.studentId) },
      include: {
        user: { select: { id: true, email: true, fullName: true, phone: true, status: true, lastLoginAt: true, accountCode: true } },
        enrollments: {
          include: {
            course: true,
            batch: {
              include: {
                teacherAllocations: {
                  where: { approved: true },
                  include: { teacher: { include: { user: { select: { fullName: true, email: true } } } } }
                }
              }
            },
            payments: { orderBy: { createdAt: "desc" } },
            attendances: { orderBy: { sessionDate: "desc" }, take: 30 }
          }
        },
        submissions: {
          include: { assignment: { select: { title: true, totalMarks: true } } },
          orderBy: { updatedAt: "desc" },
          take: 20
        },
        transfers: {
          orderBy: { createdAt: "desc" },
          include: {
            fromCourse: { select: { title: true } },
            toCourse: { select: { title: true } },
            fromBatch: { select: { code: true, name: true } },
            toBatch: { select: { code: true, name: true } }
          }
        }
      }
    });
    if (!student) return res.status(404).json({ error: "Student profile not found" });
    return res.json({ student });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to load student profile" });
  }
});

// Full Teacher Profile Drawer
adminSearchRouter.get("/teacher/:teacherId", async (req, res) => {
  try {
    const teacher = await prisma.teacherProfile.findUnique({
      where: { id: String(req.params.teacherId) },
      include: {
        user: { select: { id: true, email: true, fullName: true, phone: true, status: true, lastLoginAt: true } },
        employee: { include: { department: true, designation: true } },
        allocations: {
          orderBy: { createdAt: "desc" },
          include: {
            course: { select: { id: true, title: true, code: true } },
            batch: {
              include: {
                _count: { select: { enrollments: { where: { status: "ACTIVE" } } } }
              }
            }
          }
        },
        assignments: {
          orderBy: { createdAt: "desc" },
          take: 15,
          select: { id: true, title: true, status: true, dueDate: true, course: { select: { title: true } } }
        }
      }
    });
    if (!teacher) return res.status(404).json({ error: "Teacher profile not found" });
    return res.json({ teacher });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to load teacher profile" });
  }
});
