/* Dev-only helper: seed a known OTP code for smoke-testing the verify flow. */
import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const [email, purpose, code] = process.argv.slice(2);
  if (!email || !purpose || !code) {
    console.error('usage: tsx scripts/dev-otp.ts <email> <purpose> <code>');
    process.exit(1);
  }
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    console.error('user not found');
    process.exit(1);
  }
  await prisma.otpCode.deleteMany({ where: { userId: user.id, purpose: purpose as never } });
  await prisma.otpCode.create({
    data: {
      userId: user.id,
      purpose: purpose as never,
      hash: await bcrypt.hash(code, 10),
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    },
  });
  console.log('otp seeded');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
