const { PrismaClient } = require('@prisma/client');
const { Queue } = require('bullmq');
const prisma = new PrismaClient();
const githubQueue = new Queue('github-events', { connection: { host: 'localhost', port: 6379 } });

async function main() {
  const repoId = 'cms1wtl4r0000jr4p7al1czdt';
  const repo = await prisma.repo.findUnique({ where: { id: repoId } });
  
  if (repo) {
    console.log(`Enqueuing jobs for ${repo.owner}/${repo.name}`);
    await githubQueue.add('github-event', { type: 'backfill', repoId: repo.id, owner: repo.owner, repo: repo.name });
    await githubQueue.add('github-event', { type: 'index_codebase', repoId: repo.id });
    console.log("Jobs enqueued!");
  }
}

main().finally(() => prisma.$disconnect());
