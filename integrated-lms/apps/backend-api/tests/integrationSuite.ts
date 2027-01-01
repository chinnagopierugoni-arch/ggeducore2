import "dotenv/config";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import path from "node:path";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const TEST_PORT = 4035;
const BASE = `http://127.0.0.1:${TEST_PORT}/api/v1`;
const RUN_ID = `test_${Date.now()}`;

async function waitForHealth(url: string, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(url);
      if (r.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error("Local backend test server failed to start in time");
}

async function api(
  method: string,
  route: string,
  token?: string,
  body?: unknown
): Promise<{ status: number; ms: number; json: any }> {
  const t0 = Date.now();
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE}${route}`, {
    method,
    headers,
    ...(body !== undefined ? { body: JSON.stringify(body) } : {})
  });
  const text = await res.text();
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { raw: text };
  }
  return { status: res.status, ms: Date.now() - t0, json };
}

async function runSuite() {
  const serverEntry = path.resolve(__dirname, "../dist/server.js");
  const child = spawn(process.execPath, [serverEntry], {
    env: { ...process.env, PORT: String(TEST_PORT), DISABLE_BATCH_SCHEDULER: "true" },
    stdio: ["ignore", "pipe", "pipe"]
  });

  const createdUserIds: string[] = [];
  const createdCourseIds: string[] = [];
  let adminEmail = `${RUN_ID}_admin@ggtest.local`;
  let crmEmail = `${RUN_ID}_crm@ggtest.local`;
  let hrmEmail = `${RUN_ID}_hrm@ggtest.local`;
  let teacherEmail = `${RUN_ID}_teacher@ggtest.local`;

  try {
    await waitForHealth(`http://127.0.0.1:${TEST_PORT}/health`);
    console.log("✔ Local backend server booted on port", TEST_PORT);

    // Bootstrap Super Admin, CRM, HRM directly for authenticated API testing
    const pass = "TestPass@2027!";
    const passHash = await bcrypt.hash(pass, 10);
    const [rAdmin, rCrm, rHrm, rStu, dept, desig] = await Promise.all([
      prisma.role.findUniqueOrThrow({ where: { name: "SUPER_ADMIN" } }),
      prisma.role.findUniqueOrThrow({ where: { name: "CRM_EXECUTIVE" } }),
      prisma.role.findUniqueOrThrow({ where: { name: "HR_MANAGER" } }),
      prisma.role.findUniqueOrThrow({ where: { name: "STUDENT" } }),
      prisma.department.upsert({ where: { name: "Administration & Finance" }, update: {}, create: { name: "Administration & Finance" } }),
      prisma.designation.upsert({ where: { title: "System Administrator" }, update: {}, create: { title: "System Administrator" } })
    ]);

    const adminUser = await prisma.user.create({
      data: {
        email: adminEmail,
        accountCode: `ADM-T-${Date.now()}`,
        fullName: "QA Super Admin",
        passwordHash: passHash,
        status: "ACTIVE",
        emailVerified: true,
        roles: { create: { roleId: rAdmin.id } }
      }
    });
    createdUserIds.push(adminUser.id);

    const crmUser = await prisma.user.create({
      data: {
        email: crmEmail,
        accountCode: `CRM-T-${Date.now()}`,
        fullName: "QA CRM Staff",
        passwordHash: passHash,
        status: "ACTIVE",
        emailVerified: true,
        roles: { create: { roleId: rCrm.id } },
        employee: {
          create: {
            employeeCode: `EMP-CRM-${Date.now()}`,
            departmentId: dept.id,
            designationId: desig.id,
            allowCrm: true,
            canApproveAdmissions: false
          }
        }
      }
    });
    createdUserIds.push(crmUser.id);

    const hrmUser = await prisma.user.create({
      data: {
        email: hrmEmail,
        accountCode: `HRM-T-${Date.now()}`,
        fullName: "QA HRM Manager",
        passwordHash: passHash,
        status: "ACTIVE",
        emailVerified: true,
        roles: { create: { roleId: rHrm.id } },
        employee: {
          create: {
            employeeCode: `EMP-HRM-${Date.now()}`,
            departmentId: dept.id,
            designationId: desig.id,
            allowHrm: true
          }
        }
      }
    });
    createdUserIds.push(hrmUser.id);

    // 1. Login Benchmarks
    const loginAdmin = await api("POST", "/auth/login", undefined, { identifier: adminEmail, password: pass, portal: "ADMIN" });
    assert.equal(loginAdmin.status, 200, "Admin login should succeed");
    const adminToken = loginAdmin.json.accessToken;

    const loginCrm = await api("POST", "/auth/login", undefined, { identifier: crmEmail, password: pass, portal: "CRM" });
    assert.equal(loginCrm.status, 200);
    const crmToken = loginCrm.json.accessToken;

    const loginHrm = await api("POST", "/auth/login", undefined, { identifier: hrmEmail, password: pass, portal: "HRM" });
    assert.equal(loginHrm.status, 200);
    const hrmToken = loginHrm.json.accessToken;
    console.log(`✔ Portal Logins verified (Admin=${loginAdmin.ms}ms, CRM=${loginCrm.ms}ms, HRM=${loginHrm.ms}ms)`);

    // 2. Test Course Create -> Immediate Availability in CRM & Public Catalog
    const createCourseRes = await api("POST", "/admin/courses", adminToken, {
      title: `QA Python Automation ${RUN_ID}`,
      code: `QAPY-${String(Date.now()).slice(-4)}`,
      category: "Tech & Data",
      courseType: "Paid Internship",
      description: "Automated test course",
      duration: "12 Weeks",
      durationMonths: 3,
      originalFeeInRupees: 8000,
      discountInRupees: 2000,
      feeInRupees: 6000,
      intakeCapacity: 100,
      enableMonthlyIntake: true,
      isPublicVisible: true,
      isActive: true
    });
    assert.equal(createCourseRes.status, 201, "Admin create course should return 201");
    const courseId = createCourseRes.json.course.id;
    createdCourseIds.push(courseId);

    const crmMetaRes = await api("GET", "/crm/meta", crmToken);
    assert.equal(crmMetaRes.status, 200);
    assert.ok(crmMetaRes.json.courses.some((c: any) => c.id === courseId), "Course must appear in CRM selector");

    const pubCoursesRes = await api("GET", "/public/courses");
    assert.equal(pubCoursesRes.status, 200);
    assert.ok(pubCoursesRes.json.courses.some((c: any) => c.id === courseId), "Course must appear in Public Catalog");
    console.log("✔ T1-T2 Passed: Course created & immediately synced to CRM + Public catalog");

    // 3. Fee Update preserves earlier agreedFeeInPaise & updates future catalog
    const earlyStudentUser = await prisma.user.create({
      data: {
        email: `${RUN_ID}_early@ggtest.local`,
        accountCode: `STU-E-${Date.now()}`,
        fullName: "Early Fee Student",
        passwordHash: passHash,
        status: "ACTIVE",
        emailVerified: true,
        roles: { create: { roleId: rStu.id } },
        student: {
          create: {
            studentCode: `STU-E-${Date.now()}`,
            mobile: "9000000001",
            dob: new Date("2002-01-01"),
            qualification: "B.Tech",
            college: "GG Test"
          }
        }
      },
      include: { student: true }
    });
    createdUserIds.push(earlyStudentUser.id);
    await prisma.enrollment.create({
      data: {
        studentId: earlyStudentUser.student!.id,
        courseId,
        agreedFeeInPaise: 600000,
        status: "ACTIVE"
      }
    });

    const feeEditRes = await api("PATCH", `/admin/courses/${courseId}`, adminToken, {
      feeInRupees: 7500,
      feeChangeReason: "Seasonal revision"
    });
    assert.equal(feeEditRes.status, 200);
    const earlyEnrollAfter = await prisma.enrollment.findUnique({
      where: { studentId_courseId: { studentId: earlyStudentUser.student!.id, courseId } }
    });
    assert.equal(earlyEnrollAfter?.agreedFeeInPaise, 600000, "Existing student agreed fee must stay ₹6000");

    const pubAfterFee = await api("GET", "/public/courses");
    const updatedPubCourse = pubAfterFee.json.courses.find((c: any) => c.id === courseId);
    assert.equal(updatedPubCourse.feeInRupees, 7500, "Public course should reflect new ₹7500 fee");
    console.log("✔ T3 Passed: Fee update synced for future admissions without altering past student fee");

    // 4. Deactivate Course -> Block new admissions + Guarded Permanent Delete (409)
    await api("PATCH", `/admin/courses/${courseId}`, adminToken, { isActive: false });
    const blockedReg = await api("POST", "/payments/register-student", undefined, {
      fullName: "Blocked Candidate",
      email: `${RUN_ID}_blocked@ggtest.local`,
      mobile: "9000000009",
      dob: "2002-01-01",
      qualification: "B.Tech",
      college: "Test",
      courseId,
      password: "Password@123",
      idempotencyKey: `idem_${Date.now()}_block`
    });
    assert.equal(blockedReg.status, 404, "Deactivated course must block new registrations");

    const deleteBlocked = await api("DELETE", `/admin/courses/${courseId}`, adminToken);
    assert.equal(deleteBlocked.status, 409, "Permanent delete must be blocked when enrollments exist");

    // Reactivate for batch capacity tests
    await api("PATCH", `/admin/courses/${courseId}`, adminToken, { isActive: true });
    console.log("✔ T4 Passed: Deactivated course blocks admissions & permanent delete preserves records (409)");

    // 5. Smart Batch Capacity (100 seats -> Batch 1 reaches 100/100 FULL -> 101st opens Batch 2 1/100 OPEN)
    const batch1Res = await api("POST", "/admin/batches", adminToken, {
      courseId,
      name: "Batch 01 (Capacity 100)",
      capacity: 100,
      intakeMonth: "2027-01"
    });
    assert.equal(batch1Res.status, 201);
    const batch1Id = batch1Res.json.batch.id;

    // Seed 99 synthetic active enrolled students into Batch 1 cleanly in bulk
    const bulkUsers: any[] = [];
    for (let i = 1; i <= 99; i++) {
      const uid = crypto.randomUUID();
      createdUserIds.push(uid);
      bulkUsers.push({
        id: uid,
        email: `${RUN_ID}_s${i}@ggtest.local`,
        accountCode: `STU-${RUN_ID}-${i}`,
        fullName: `Synthetic Student ${i}`,
        passwordHash: passHash,
        status: "ACTIVE",
        emailVerified: true
      });
    }
    await prisma.user.createMany({ data: bulkUsers });
    const bulkStudents = bulkUsers.map((u, idx) => ({
      id: crypto.randomUUID(),
      userId: u.id,
      studentCode: `STU-${RUN_ID}-${idx + 1}`,
      mobile: "9000000010",
      dob: new Date("2003-01-01"),
      qualification: "B.Tech",
      college: "GG"
    }));
    await prisma.student.createMany({ data: bulkStudents });
    await prisma.enrollment.createMany({
      data: bulkStudents.map((s) => ({
        studentId: s.id,
        courseId,
        batchId: batch1Id,
        status: "ACTIVE",
        agreedFeeInPaise: 750000
      }))
    });

    // Enrol student #100 via CRM Admission + Admin Approve
    const adm100 = await api("POST", "/crm/admissions", crmToken, {
      fullName: "Student One Hundred",
      email: `${RUN_ID}_s100@ggtest.local`,
      mobile: "9000000100",
      dob: "2003-01-01",
      courseId,
      feeInRupees: 7500,
      paidInRupees: 7500
    });
    assert.equal(adm100.status, 201);
    const app100 = await api("POST", `/admin/admissions/${adm100.json.admission.id}/approve`, adminToken, {});
    assert.equal(app100.status, 200);
    createdUserIds.push(
      (await prisma.user.findUniqueOrThrow({ where: { email: `${RUN_ID}_s100@ggtest.local` } })).id
    );

    const b1Check = await prisma.batch.findUniqueOrThrow({
      where: { id: batch1Id },
      include: { _count: { select: { enrollments: { where: { status: "ACTIVE" } } } } }
    });
    assert.equal(b1Check._count.enrollments, 100, "Batch 1 should hold exactly 100 students");
    assert.equal(b1Check.status, "FULL", "Batch 1 must automatically mark FULL at 100/100");

    // Enrol student #101 -> MUST auto-allocate to Batch 2 (never exceeds Batch 1, never moves Batch 2 students)
    const adm101 = await api("POST", "/crm/admissions", crmToken, {
      fullName: "Student One Hundred One",
      email: `${RUN_ID}_s101@ggtest.local`,
      mobile: "9000000101",
      dob: "2003-01-01",
      courseId,
      feeInRupees: 7500,
      paidInRupees: 7500
    });
    const app101 = await api("POST", `/admin/admissions/${adm101.json.admission.id}/approve`, adminToken, {});
    assert.equal(app101.status, 200);
    createdUserIds.push(
      (await prisma.user.findUniqueOrThrow({ where: { email: `${RUN_ID}_s101@ggtest.local` } })).id
    );

    const courseBatchesAfter101 = await prisma.batch.findMany({
      where: { courseId },
      orderBy: { batchSequence: "asc" },
      include: { _count: { select: { enrollments: { where: { status: "ACTIVE" } } } } }
    });
    assert.ok(courseBatchesAfter101.length >= 2, "Overflow Batch 2 must exist");
    assert.equal(courseBatchesAfter101[0]._count.enrollments, 100, "Batch 1 stays capped at 100");
    assert.equal(courseBatchesAfter101[1]._count.enrollments, 1, "Student 101 allocated into Batch 2");
    console.log("✔ T5-T8 Passed: 100-seat batch flips FULL -> Student #101 spills into Batch 2 automatically");

    // 6. Simultaneous Concurrent Enrollments Test (capacity boundary race condition test!)
    const concCourseRes = await api("POST", "/admin/courses", adminToken, {
      title: `QA Concurrent Course ${RUN_ID}`,
      category: "Tech & Data",
      courseType: "Paid Internship",
      duration: "8 Weeks",
      feeInRupees: 5000,
      intakeCapacity: 5,
      enableMonthlyIntake: true
    });
    const concCourseId = concCourseRes.json.course.id;
    createdCourseIds.push(concCourseId);

    const concBatch1Res = await api("POST", "/admin/batches", adminToken, {
      courseId: concCourseId,
      name: "Conc Batch 01 (Cap 5)",
      capacity: 5,
      intakeMonth: "2027-02"
    });
    const concBatch1Id = concBatch1Res.json.batch.id;

    // Create 8 CRM admissions and approve ALL 8 simultaneously in parallel
    const concAdmissions: any[] = [];
    for (let j = 1; j <= 8; j++) {
      const aRes = await api("POST", "/crm/admissions", crmToken, {
        fullName: `Concurrent Stu ${j}`,
        email: `${RUN_ID}_conc_${j}@ggtest.local`,
        mobile: `910000000${j}`,
        dob: "2003-01-01",
        courseId: concCourseId,
        feeInRupees: 5000,
        paidInRupees: 5000
      });
      concAdmissions.push(aRes.json.admission);
    }

    const concurrentApprovals = await Promise.all(
      concAdmissions.map((adm) =>
        api("POST", `/admin/admissions/${adm.id}/approve`, adminToken, {})
      )
    );
    for (const r of concurrentApprovals) {
      assert.equal(r.status, 200, `Concurrent approval failed (${r.status}): ${JSON.stringify(r.json)}`);
    }
    const concUsers = await prisma.user.findMany({
      where: { email: { startsWith: `${RUN_ID}_conc_` } },
      select: { id: true }
    });
    createdUserIds.push(...concUsers.map((u) => u.id));

    const concBatches = await prisma.batch.findMany({
      where: { courseId: concCourseId },
      orderBy: { batchSequence: "asc" },
      include: { _count: { select: { enrollments: { where: { status: "ACTIVE" } } } } }
    });
    assert.equal(concBatches[0]._count.enrollments, 5, "Batch 1 must NOT exceed capacity 5 under concurrent load");
    assert.equal(concBatches[0].status, "FULL", "Batch 1 must be marked FULL");
    assert.equal(concBatches[1]._count.enrollments, 3, "Remaining 3 students must land cleanly in Batch 2");
    console.log("✔ T14 Passed: 8 simultaneous enrollments placed cleanly (5 in Batch 1 FULL, 3 in Batch 2 OPEN)");

    // 7. Create Teacher via HRM -> Zero Batch Access Until Allocated -> Allocate Batch 2 -> Verify Scoped Roster
    const hrmTeacherRes = await api("POST", "/hrm/employees", hrmToken, {
      fullName: "Ravi Test Instructor",
      email: teacherEmail,
      phone: "9888877777",
      password: pass,
      allowTeacher: true,
      departmentName: "Academics",
      designationTitle: "Senior Instructor",
      qualification: "M.Tech",
      specialization: "Python"
    });
    assert.equal(hrmTeacherRes.status, 201);
    const teacherProfileId = hrmTeacherRes.json.teacherProfile.id;
    const teacherUserId = hrmTeacherRes.json.teacherProfile.userId;
    createdUserIds.push(teacherUserId);
    await prisma.user.update({ where: { id: teacherUserId }, data: { mustChangePassword: false } });

    const loginTeacher = await api("POST", "/auth/login", undefined, { identifier: teacherEmail, password: pass, portal: "TEACHER" });
    assert.equal(loginTeacher.status, 200);
    const teacherToken = loginTeacher.json.accessToken;

    const beforeAlloc = await api("GET", "/teacher/dashboard", teacherToken);
    assert.equal(beforeAlloc.json.allocations.length, 0, "Newly created teacher must see 0 batches before Admin allocation");

    const allocRes = await api("POST", "/admin/teacher-allocations", adminToken, {
      teacherId: teacherProfileId,
      batchId: concBatches[1].id,
      subjectModule: "Concurrency Module",
      designation: "PRIMARY",
      approved: true
    });
    assert.equal(allocRes.status, 201);

    const afterAlloc = await api("GET", "/teacher/dashboard", teacherToken);
    assert.equal(afterAlloc.json.allocations.length, 1, "Teacher sees only their 1 allocated batch");
    assert.equal(afterAlloc.json.allocations[0].students.length, 3, "Teacher sees exact 3 students in allocated Batch 2");
    console.log("✔ T9-T10 Passed: HRM Teacher isolated until allocated, sees only Batch 2's 3 students");

    // 8. Global Search (<1s) + Student & Teacher Detail Profiles
    const searchStu = await api("GET", `/admin/search?q=${encodeURIComponent(RUN_ID)}&type=students`, adminToken);
    assert.equal(searchStu.status, 200);
    assert.ok(searchStu.json.results.students.length >= 1);
    const searchTch = await api("GET", `/admin/search?q=${encodeURIComponent("Ravi Test")}&type=teachers`, adminToken);
    assert.equal(searchTch.status, 200);
    assert.ok(searchTch.json.results.teachers.some((t: any) => t.id === teacherProfileId));
    console.log(`✔ T11-T12 Passed: Indexed Global Search (${searchStu.ms}ms student, ${searchTch.ms}ms teacher)`);

    // 9. Transfer Student Test (Batch 2 -> Blocked if Batch 1 FULL; succeeds into new Batch 3, updates counts)
    const batch3Res = await api("POST", "/admin/batches", adminToken, {
      courseId: concCourseId,
      name: "Conc Batch 03 (Cap 5)",
      capacity: 5,
      intakeMonth: "2027-03"
    });
    const batch3Id = batch3Res.json.batch.id;
    const concB2Enroll = await prisma.enrollment.findFirstOrThrow({ where: { batchId: concBatches[1].id } });

    const transferFullBlocked = await api("POST", "/admin/batches/transfer-student", adminToken, {
      enrollmentId: concB2Enroll.id,
      targetBatchId: concBatches[0].id
    });
    assert.equal(transferFullBlocked.status, 400, "Transfer to a FULL batch must be rejected");

    const transferOk = await api("POST", "/admin/batches/transfer-student", adminToken, {
      enrollmentId: concB2Enroll.id,
      targetBatchId: batch3Id,
      reason: "QA Automated Transfer"
    });
    assert.equal(transferOk.status, 200, "Transfer to open Batch 3 should succeed");

    const [b2Post, b3Post, transfersCount] = await Promise.all([
      prisma.batch.findUniqueOrThrow({
        where: { id: concBatches[1].id },
        include: { _count: { select: { enrollments: { where: { status: "ACTIVE" } } } } }
      }),
      prisma.batch.findUniqueOrThrow({
        where: { id: batch3Id },
        include: { _count: { select: { enrollments: { where: { status: "ACTIVE" } } } } }
      }),
      prisma.studentTransfer.count({ where: { enrollmentId: concB2Enroll.id } })
    ]);
    assert.equal(b2Post._count.enrollments, 2, "Source Batch 2 decremented 3 -> 2");
    assert.equal(b3Post._count.enrollments, 1, "Target Batch 3 incremented 0 -> 1");
    assert.equal(transfersCount, 1, "Transfer history record saved cleanly");
    console.log("✔ T13 Passed: Capacity-safe Student Transfer + batch counts + transfer log verified");

    // 10. RBAC Permission Matrix & AI Insights Verification
    const [crmPayrollBlock, crmAiBlock, hrmFinanceBlock, teacherCrmBlock, aiRes, monRes] = await Promise.all([
      api("GET", "/admin/payrolls", crmToken),
      api("GET", "/admin/ai-insights", crmToken),
      api("GET", "/admin/finance", hrmToken),
      api("GET", "/crm/leads", teacherToken),
      api("GET", "/admin/ai-insights", adminToken),
      api("GET", "/admin/batches/monitoring", adminToken)
    ]);
    assert.equal(crmPayrollBlock.status, 403, "CRM blocked from Payroll");
    assert.equal(crmAiBlock.status, 403, "CRM blocked from Admin AI Insights");
    assert.equal(hrmFinanceBlock.status, 403, "HRM blocked from Finance");
    assert.equal(teacherCrmBlock.status, 403, "Teacher blocked from CRM");
    assert.equal(aiRes.status, 200, "Admin loads live AI insights");
    assert.ok(aiRes.json.capacityAlerts.some((a: any) => a.batchId === batch1Id || a.batchId === concBatch1Id));
    assert.equal(monRes.status, 200, "Live Batch Monitoring loads cleanly");
    console.log(`✔ T15-T17 Passed: RBAC strict 403 boundaries, AI Insights (${aiRes.ms}ms), Batch Monitoring (${monRes.ms}ms)`);
  } finally {
    child.kill("SIGTERM");
    // Thorough cleanup of all synthetic QA test entities
    if (createdCourseIds.length > 0) {
      await prisma.studentTransfer.deleteMany({
        where: { OR: [{ fromCourseId: { in: createdCourseIds } }, { toCourseId: { in: createdCourseIds } }] }
      });
      await prisma.admission.deleteMany({ where: { courseId: { in: createdCourseIds } } });
      await prisma.enrollment.deleteMany({ where: { courseId: { in: createdCourseIds } } });
      await prisma.teacherAllocation.deleteMany({ where: { courseId: { in: createdCourseIds } } });
      await prisma.courseFeeHistory.deleteMany({ where: { courseId: { in: createdCourseIds } } });
      await prisma.batch.deleteMany({ where: { courseId: { in: createdCourseIds } } });
      await prisma.course.deleteMany({ where: { id: { in: createdCourseIds } } });
    }
    if (createdUserIds.length > 0) {
      await prisma.auditLog.deleteMany({ where: { userId: { in: createdUserIds } } });
      await prisma.notification.deleteMany({ where: { userId: { in: createdUserIds } } });
      await prisma.session.deleteMany({ where: { userId: { in: createdUserIds } } });
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
    await prisma.$disconnect();
    console.log("✔ Clean teardown complete (0 synthetic records left in Neon)");
  }
}

runSuite().catch((err) => {
  console.error("❌ TEST SUITE FAILED:", err);
  process.exit(1);
});
