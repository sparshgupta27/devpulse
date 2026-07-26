const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const repoId = 'cms1wtl4r0000jr4p7al1czdt';
  
  const chunksCount = await prisma.codeChunk.count({ where: { repoId } });
  console.log("Chunks for capstone:", chunksCount);
  
  const chunks = await prisma.codeChunk.findMany({
    where: { repoId },
    select: { filePath: true },
    take: 5
  });
  console.log("Sample chunks:", chunks);
  
  const prsCount = await prisma.pullRequest.count({ where: { repoId } });
  console.log("PRs for capstone:", prsCount);
  
  const filesCount = await prisma.fileChange.count({ where: { repoId } });
  console.log("Files changed for capstone:", filesCount);
}

main().finally(() => prisma.$disconnect());
