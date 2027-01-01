import { prisma } from "./prisma";

interface SeedCourseSpec {
  id?: string;
  code: string;
  title: string;
  slug: string;
  category: string;
  courseType: string;
  description: string;
  feeInPaise: number;
  originalFeeInPaise: number;
  duration: string;
  durationMonths: number;
  enableMonthlyIntake: boolean;
  intakeCapacity: number;
  defaultMode: string;
}

const PAP_SEED: SeedCourseSpec[] = [
  {
    id: "11111111-1111-1111-1111-111111111111",
    code: "PAP-FSE",
    title: "Full-Stack Engineering (MERN / Next.js)",
    slug: "pap-fullstack-engineering",
    category: "Job Assurance (PAP)",
    courseType: "Placement-Oriented Course",
    description: "End-to-end production full-stack architecture, DSA, system design, ATS resume prep & placement drives.",
    feeInPaise: 3700000,
    originalFeeInPaise: 4500000,
    duration: "24 Weeks",
    durationMonths: 6,
    enableMonthlyIntake: true,
    intakeCapacity: 60,
    defaultMode: "HYBRID"
  },
  {
    code: "PAP-PYFS",
    title: "Python Full Stack Development (PAP)",
    slug: "pap-python-fullstack",
    category: "Job Assurance (PAP)",
    courseType: "Placement-Oriented Course",
    description: "Python, Django, REST APIs, React, PostgreSQL, cloud deployment & placement guarantee track.",
    feeInPaise: 3700000,
    originalFeeInPaise: 4500000,
    duration: "24 Weeks",
    durationMonths: 6,
    enableMonthlyIntake: true,
    intakeCapacity: 100,
    defaultMode: "HYBRID"
  },
  {
    code: "PAP-JVFS",
    title: "Java Full Stack Development (PAP)",
    slug: "pap-java-fullstack",
    category: "Job Assurance (PAP)",
    courseType: "Placement-Oriented Course",
    description: "Core Java, Spring Boot, Microservices, React, SQL & enterprise software engineering placement track.",
    feeInPaise: 3700000,
    originalFeeInPaise: 4500000,
    duration: "24 Weeks",
    durationMonths: 6,
    enableMonthlyIntake: true,
    intakeCapacity: 100,
    defaultMode: "HYBRID"
  },
  {
    id: "22222222-2222-2222-2222-222222222222",
    code: "PAP-AIML",
    title: "Applied AI & Machine Learning (PAP)",
    slug: "pap-applied-ai-ml",
    category: "Job Assurance (PAP)",
    courseType: "Placement-Oriented Course",
    description: "Deep learning, LLMs, MLOps pipelines, RAG applications & placement preparation.",
    feeInPaise: 3700000,
    originalFeeInPaise: 4500000,
    duration: "20 Weeks",
    durationMonths: 5,
    enableMonthlyIntake: true,
    intakeCapacity: 60,
    defaultMode: "ONLINE"
  },
  {
    id: "33333333-3333-3333-3333-333333333333",
    code: "PAP-CLDO",
    title: "Cloud & DevOps Architecture (PAP)",
    slug: "pap-cloud-devops",
    category: "Job Assurance (PAP)",
    courseType: "Placement-Oriented Course",
    description: "AWS, Docker, Kubernetes, Terraform, CI/CD observability & placement readiness.",
    feeInPaise: 3700000,
    originalFeeInPaise: 4500000,
    duration: "16 Weeks",
    durationMonths: 4,
    enableMonthlyIntake: true,
    intakeCapacity: 60,
    defaultMode: "ONLINE"
  },
  {
    code: "PAP-DSCI",
    title: "Data Science & Analytics (PAP)",
    slug: "pap-data-science",
    category: "Job Assurance (PAP)",
    courseType: "Placement-Oriented Course",
    description: "Statistical inference, Python, Power BI, predictive ML & placement drives.",
    feeInPaise: 3700000,
    originalFeeInPaise: 4500000,
    duration: "20 Weeks",
    durationMonths: 5,
    enableMonthlyIntake: true,
    intakeCapacity: 80,
    defaultMode: "ONLINE"
  }
];

const INTERNSHIP_DOMAINS: { category: string; courses: string[] }[] = [
  { category: "Demo & Sandbox", courses: ["₹1 Demo Test (Internship)"] },
  {
    category: "Tech & Data",
    courses: [
      "Data Science",
      "Data Analytics",
      "Business Analytics",
      "Machine Learning (ML)",
      "Artificial Intelligence (AI / AI-ML)",
      "Generative AI & Agentic AI",
      "Python Programming",
      "Java Programming",
      "Web Development (Frontend & Full Stack)",
      "Python Full Stack Development",
      "Java Full Stack Development",
      "Android App Development",
      "Web3",
      "Metaverse"
    ]
  },
  {
    category: "Cloud & DevOps",
    courses: ["Amazon Web Services (AWS)", "Microsoft Azure (Cloud & Architect)", "DevOps", "Docker & Kubernetes"]
  },
  {
    category: "AI & Emerging Tech",
    courses: ["AI Domain", "AI/ML Engineering", "AR/VR Development", "Quantum Computing"]
  },
  { category: "Security & Networking", courses: ["Cyber Security", "CCNA 200-301"] },
  { category: "Design & Creative", courses: ["UI/UX Design", "Graphic Design", "AutoCAD", "CATIA", "Car Design"] },
  {
    category: "Business, Finance & Management",
    courses: [
      "Product Management",
      "Advanced Product Management Masterclass",
      "Investment Banking",
      "Entrepreneurship",
      "Human Resource Management (HRM)",
      "Supply Chain Management",
      "Stock Market & Trading",
      "Digital Marketing",
      "Finance"
    ]
  },
  {
    category: "Life Sciences & Healthcare",
    courses: [
      "Bioinformatics",
      "Biostatistics",
      "Genetic Engineering",
      "Microbiology",
      "Molecular Biology",
      "Nutrition & Health Management",
      "Clinical SAS",
      "Pharmacovigilance",
      "Medical Coding"
    ]
  },
  {
    category: "Engineering & Core Tech",
    courses: [
      "Embedded Systems",
      "VLSI",
      "Robotics",
      "IC Engine",
      "Construction Planning & Structural Analysis (REVIT)",
      "Industrial Robotics & Automation",
      "Drone Engineering & Technology",
      "Hybrid & Electric Vehicles",
      "Petroleum Engineering",
      "Nano Technology"
    ]
  },
  {
    category: "Software Tools & Platforms",
    courses: [
      "Power BI",
      "SAP FICO",
      "ServiceNow (CSA)",
      "Salesforce",
      "SAP SuccessFactors Employee Central",
      "Microsoft Excel (Advanced / End-to-End)",
      "MATLAB",
      "Selenium Testing with Java"
    ]
  },
  {
    category: "Specialized / Others",
    courses: [
      "Blockchain",
      "Internet of Things (IoT)",
      "Food Technology",
      "Sensory Science",
      "Aspen Plus",
      "ACCA F4 (Corporate & Business Law)",
      "Career Placement & Interview Mastery",
      "Psychology"
    ]
  }
];

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/₹/g, "inr-")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

function makeCourseCode(title: string, idx: number): string {
  const letters = title
    .replace(/[^a-zA-Z0-9\s]/g, "")
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.slice(0, 3).toUpperCase())
    .join("")
    .slice(0, 6);
  return `INT-${letters || "CRS"}-${String(idx + 1).padStart(2, "0")}`;
}

export async function seedMasterCatalogIfMissing() {
  const existing = await prisma.course.findMany({
    select: { id: true, slug: true, code: true, title: true }
  });
  const byId = new Map(existing.map((c) => [c.id, c]));
  const bySlug = new Set(existing.map((c) => c.slug));
  const byCode = new Set(existing.map((c) => c.code).filter(Boolean));
  const byTitle = new Set(existing.map((c) => c.title.toLowerCase()));

  const batchCreate: any[] = [];

  for (const pap of PAP_SEED) {
    if (pap.id && byId.has(pap.id)) {
      await prisma.course.update({
        where: { id: pap.id },
        data: {
          code: byId.get(pap.id)?.code || pap.code,
          category: pap.category,
          courseType: pap.courseType,
          enableMonthlyIntake: true,
          intakeCapacity: pap.intakeCapacity,
          defaultMode: pap.defaultMode
        }
      });
      continue;
    }
    if (!bySlug.has(pap.slug) && !byCode.has(pap.code) && !byTitle.has(pap.title.toLowerCase())) {
      batchCreate.push({
        code: pap.code,
        title: pap.title,
        slug: pap.slug,
        category: pap.category,
        courseType: pap.courseType,
        description: pap.description,
        feeInPaise: pap.feeInPaise,
        originalFeeInPaise: pap.originalFeeInPaise,
        discountInPaise: pap.originalFeeInPaise - pap.feeInPaise,
        duration: pap.duration,
        durationMonths: pap.durationMonths,
        enableMonthlyIntake: pap.enableMonthlyIntake,
        intakeCapacity: pap.intakeCapacity,
        defaultMode: pap.defaultMode,
        isPublicVisible: true,
        isActive: true
      });
      bySlug.add(pap.slug);
      byCode.add(pap.code);
      byTitle.add(pap.title.toLowerCase());
    }
  }

  let idx = 0;
  for (const group of INTERNSHIP_DOMAINS) {
    for (const courseTitle of group.courses) {
      idx += 1;
      const slug = `int-${slugify(courseTitle)}`;
      const code = makeCourseCode(courseTitle, idx);
      if (bySlug.has(slug) || byCode.has(code) || byTitle.has(courseTitle.toLowerCase())) continue;

      const isDemo = courseTitle.includes("₹1 Demo");
      const feeInPaise = isDemo ? 100 : 599900;
      const originalFeeInPaise = isDemo ? 100 : 999900;

      batchCreate.push({
        code,
        title: courseTitle,
        slug,
        category: group.category,
        courseType: isDemo ? "Free / Demo Internship" : "Paid Internship",
        description: isDemo
          ? "₹1 live payment & LMS onboarding demo track for GG EduCore."
          : `Hands-on ${courseTitle} training & real-world internship project with certification.`,
        feeInPaise,
        originalFeeInPaise,
        discountInPaise: originalFeeInPaise - feeInPaise,
        duration: isDemo ? "1 Week Demo" : "8 Weeks",
        durationMonths: isDemo ? 1 : 2,
        enableMonthlyIntake: !isDemo,
        intakeCapacity: courseTitle === "Python Programming" || courseTitle.includes("Full Stack") ? 100 : 50,
        defaultMode: "ONLINE",
        isPublicVisible: true,
        isActive: true
      });
      bySlug.add(slug);
      byCode.add(code);
      byTitle.add(courseTitle.toLowerCase());
    }
  }

  if (batchCreate.length > 0) {
    await prisma.course.createMany({ data: batchCreate, skipDuplicates: true });
  }

  // Backfill agreedFeeInPaise on any legacy enrollments missing it
  await prisma.$executeRaw`
    UPDATE "Enrollment" e
    SET "agreedFeeInPaise" = COALESCE(
      (SELECT p."amountInPaise" FROM "Payment" p WHERE p."enrollmentId" = e.id AND p."status" = 'SUCCESS' ORDER BY p."createdAt" DESC LIMIT 1),
      c."feeInPaise"
    )
    FROM "Course" c
    WHERE e."courseId" = c.id AND e."agreedFeeInPaise" IS NULL
  `;

  return { seededCount: batchCreate.length };
}
