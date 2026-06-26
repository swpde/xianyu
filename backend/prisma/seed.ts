import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  const username = process.env.ADMIN_USERNAME ?? 'admin';
  const password = process.env.ADMIN_PASSWORD ?? 'ChangeMe123!';
  const passwordHash = await bcrypt.hash(password, 12);
  await prisma.adminUser.upsert({
    where: { username },
    update: { passwordHash },
    create: { username, passwordHash, role: 'super_admin' }
  });
  await prisma.accessLink.upsert({
    where: { slug: 'abc123' },
    update: {},
    create: { slug: 'abc123', name: 'Default Access Link' }
  });
  console.log(`Admin initialized: ${username}`);
}

main().finally(() => prisma.$disconnect());
