import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const roles = ["SUPER_ADMIN", "HR_MANAGER", "CRM_MANAGER", "CRM_EXECUTIVE", "INSTRUCTOR", "STUDENT"];
  for (const name of roles) {
    await prisma.role.upsert({ where: { name }, update: {}, create: { name } });
  }

  const departments = ["Engineering", "Admissions & CRM", "Human Resources", "Academics"];
  for (const name of departments) {
    await prisma.department.upsert({ where: { name }, update: {}, create: { name } });
  }

  const designations = ["Software Engineer", "Academic Counselor", "HR Manager", "Lead Instructor"];
  for (const title of designations) {
    await prisma.designation.upsert({ where: { title }, update: {}, create: { title } });
  }

  const courses = [
    { id: "11111111-1111-1111-1111-111111111111", title: "Full-Stack Engineering", slug: "full-stack-engineering", feeInPaise: 2499900, duration: "24 Weeks" },
    { id: "22222222-2222-2222-2222-222222222222", title: "Applied AI & Machine Learning", slug: "applied-ai-ml", feeInPaise: 2999900, duration: "20 Weeks" },
    { id: "33333333-3333-3333-3333-333333333333", title: "Cloud & DevOps Architecture", slug: "cloud-devops", feeInPaise: 2199900, duration: "16 Weeks" }
  ];
  for (const c of courses) {
    await prisma.course.upsert({ where: { slug: c.slug }, update: {}, create: c });
  }

  console.log("Seed completed: roles, departments, designations, and courses.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
