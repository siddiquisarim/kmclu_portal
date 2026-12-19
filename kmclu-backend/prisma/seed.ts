import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import {
  COURSES,
  DEPARTMENTS,
  SERVICES,
} from "../src/modules/catalog/catalog.data";

const prisma = new PrismaClient();

async function main() {
  // ============================================================
  // DEPARTMENTS
  // ============================================================
  console.log("Seeding departments...");

  for (const d of DEPARTMENTS) {
    await prisma.department.upsert({
      where: {
        code: d.code,
      },
      update: {
        name: d.name,
      },
      create: d,
    });
  }

  // ============================================================
  // COURSES
  // ============================================================
  console.log("Seeding courses...");

  for (const c of COURSES) {
    await prisma.course.upsert({
      where: {
        code: c.code,
      },
      update: {
        name: c.name,
        departmentCode: c.dept,
      },
      create: {
        code: c.code,
        name: c.name,
        departmentCode: c.dept,
      },
    });
  }

  // ============================================================
  // SERVICES
  // ============================================================
  console.log("Seeding services...");

  for (const s of SERVICES) {
    await prisma.service.upsert({
      where: {
        code: s.code,
      },
      update: {
        name: s.name,
        group: s.group,
        fee: s.fee,
        feePerSemester: s.feePerSemester ?? null,
        stages: s.stages,
        optionalHostel: s.optionalHostel ?? false,
        documents: s.documents,
      },
      create: {
        code: s.code,
        name: s.name,
        group: s.group,
        fee: s.fee,
        feePerSemester: s.feePerSemester ?? null,
        stages: s.stages,
        optionalHostel: s.optionalHostel ?? false,
        documents: s.documents,
      },
    });
  }

  // ============================================================
  // BOOTSTRAP ADMIN
  // ============================================================
  const adminEmail = process.env.SEED_ADMIN_EMAIL;
  const adminPassword = process.env.SEED_ADMIN_PASSWORD;

  if (adminEmail && adminPassword) {
    const normalizedEmail = adminEmail.toLowerCase();

    const existing = await prisma.user.findUnique({
      where: {
        email: normalizedEmail,
      },
    });

    if (!existing) {
      console.log(`Creating bootstrap admin ${normalizedEmail}...`);

      const passwordHash = await bcrypt.hash(adminPassword, 12);

      await prisma.user.create({
        data: {
          name: "Registrar (Admin)",
          email: normalizedEmail,
          passwordHash,
          role: "admin",
          departmentCode: null,
          mustChangePassword: true,
        },
      });
    } else {
      console.log(
        `Admin ${normalizedEmail} already exists — skipping.`,
      );
    }
  } else {
    console.log(
      "SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD not set — skipping bootstrap admin creation.",
    );
  }

  // ============================================================
  // TEST USERS
  // ============================================================
  console.log("\nSeeding test users...");

  /*
   * Same password for every test account.
   *
   * Requirements:
   * - At least 10 characters
   * - lowercase
   * - uppercase
   * - number
   */
  const testPassword = "Test@12345";

  const passwordHash = await bcrypt.hash(testPassword, 12);

  const testUsers = [
    // ----------------------------------------------------------
    // ADMIN
    // ----------------------------------------------------------
    {
      name: "Test Administrator",
      email: "test.admin@example.com",
      role: "admin" as const,
      departmentCode: null,
    },

    // ----------------------------------------------------------
    // HODs
    // ----------------------------------------------------------
    {
      name: "Test HOD CSE",
      email: "test.hod.cse@example.com",
      role: "hod" as const,
      departmentCode: "cse",
    },
    {
      name: "Test HOD ECE",
      email: "test.hod.ece@example.com",
      role: "hod" as const,
      departmentCode: "ece",
    },
    {
      name: "Test HOD ME",
      email: "test.hod.me@example.com",
      role: "hod" as const,
      departmentCode: "me",
    },
    {
      name: "Test HOD CE",
      email: "test.hod.ce@example.com",
      role: "hod" as const,
      departmentCode: "ce",
    },
    {
      name: "Test HOD BA",
      email: "test.hod.ba@example.com",
      role: "hod" as const,
      departmentCode: "ba",
    },
    {
      name: "Test HOD SCI",
      email: "test.hod.sci@example.com",
      role: "hod" as const,
      departmentCode: "sci",
    },
    {
      name: "Test HOD HUM",
      email: "test.hod.hum@example.com",
      role: "hod" as const,
      departmentCode: "hum",
    },

    // ----------------------------------------------------------
    // OTHER STAFF
    // ----------------------------------------------------------
    {
      name: "Test Library Staff",
      email: "test.library@example.com",
      role: "library" as const,
      departmentCode: null,
    },
    {
      name: "Test Proctor",
      email: "test.proctor@example.com",
      role: "proctor" as const,
      departmentCode: null,
    },
    {
      name: "Test Finance Staff",
      email: "test.finance@example.com",
      role: "finance" as const,
      departmentCode: null,
    },
    {
      name: "Test Hostel Staff",
      email: "test.hostel@example.com",
      role: "hostel" as const,
      departmentCode: null,
    },
    {
      name: "Test COE Staff",
      email: "test.coe@example.com",
      role: "coe" as const,
      departmentCode: null,
    },
  ];

  // ============================================================
  // CREATE / UPDATE TEST USERS
  // ============================================================
  for (const user of testUsers) {
    await prisma.user.upsert({
      where: {
        email: user.email,
      },
      update: {
        name: user.name,
        role: user.role,
        departmentCode: user.departmentCode,
        passwordHash,
        mustChangePassword: false,
        active: true,
        failedLoginCount: 0,
        lockedUntil: null,
      },
      create: {
        name: user.name,
        email: user.email,
        passwordHash,
        role: user.role,
        departmentCode: user.departmentCode,
        mustChangePassword: false,
        active: true,
      },
    });

    console.log(
      `✓ ${user.role.padEnd(8)} ${user.email}${
        user.departmentCode
          ? ` (${user.departmentCode})`
          : ""
      }`,
    );
  }

  // ============================================================
  // SUMMARY
  // ============================================================
  console.log("\n==============================================");
  console.log("TEST USERS CREATED / UPDATED");
  console.log("==============================================");
  console.log("Password: Test@12345");
  console.log("==============================================\n");

  console.log("Accounts:");

  for (const user of testUsers) {
    console.log(
      `${user.role.padEnd(8)} | ${user.email.padEnd(35)} | ${
        user.departmentCode ?? "NULL"
      }`,
    );
  }

  console.log("\n==============================================");
  console.log("Seed complete.");
  console.log("==============================================");
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });