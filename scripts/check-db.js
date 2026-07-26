const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const chunks = await prisma.codeChunk.groupBy({
    by: ['repoId'],
    _count: { id: true }
  });
  console.log("Chunks:", chunks);
}

main().finally(() => prisma.$disconnect());
