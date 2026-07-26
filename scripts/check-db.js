const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const repoId = 'cms1sc94k00068iq07q8tzma4';
  
  const chunks = await prisma.codeChunk.findMany({
    where: { repoId },
    select: { filePath: true },
    take: 10
  });
  console.log("Sample chunks for opticalworld:", chunks);
}

main().finally(() => prisma.$disconnect());
