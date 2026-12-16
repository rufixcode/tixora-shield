import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { hashPassword } from "./password";

const db = new PrismaClient();
async function main() {
  const email = process.env.SHIELD_ASSESSOR_EMAIL?.trim().toLowerCase();
  const password = process.env.SHIELD_ASSESSOR_PASSWORD;
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 191 || !password || password.length < 12 || password.length > 128) {
    throw new Error("Set SHIELD_ASSESSOR_EMAIL and SHIELD_ASSESSOR_PASSWORD (12–128 characters).");
  }
  await db.user.create({ data: { email, password: hashPassword(password), role: process.env.SHIELD_ROLE === "ADMIN" ? "ADMIN" : "ASSESSOR" } });
  console.log("Account created.");
}
main().catch(() => {
  console.error("Unable to create assessor. Check the account settings, migrations, and whether this email already exists.");
  process.exitCode = 1;
}).finally(() => db.$disconnect());
