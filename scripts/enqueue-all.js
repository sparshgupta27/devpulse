const { PrismaClient } = require('@prisma/client');
const { Queue } = require('bullmq');
const prisma = new PrismaClient();
const githubQueue = new Queue('github-events', { connection: { host: 'localhost', port: 6379 } });

async function main() {
  const repos = await prisma.repo.findMany({
    where: { NOT: { githubId: { startsWith: 'demo-repo-' } } }
  });
  
  for (const repo of repos) {
    if (repo.id === 'cmq8a2u4m0000su1k9owz13at' || repo.id === 'cmqcogdsj0001yprh6z1wcitd') continue; // skip devpulse
    console.log(`Enqueuing jobs for ${repo.owner}/${repo.name}`);
    await githubQueue.add('github-event', { type: 'backfill', repoId: repo.id, owner: repo.owner, repo: repo.name });
    await githubQueue.add('github-event', { type: 'index_codebase', repoId: repo.id });
  }
  
  console.log("All jobs enqueued!");
}

main().finally(() => {
  githubQueue.close();
  prisma.$disconnect();
});
