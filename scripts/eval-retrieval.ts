import { readFileSync } from "node:fs";
import path from "node:path";
import { prisma } from "@/lib/prisma";
import { searchChunks } from "@/lib/embeddings";

type EvalCase = { question: string; expected: string[] };

const K = 8;

async function main() {
  const githubId = process.argv[2] ?? "demo-repo-1";
  const casesFile = process.argv[3] ?? "evals/devpulse-retrieval.json";
  const cases = JSON.parse(readFileSync(path.join(process.cwd(), casesFile), "utf8")) as EvalCase[];
  const repo = await prisma.repo.findUniqueOrThrow({ where: { githubId }, select: { id: true } });

  let hitsAt5 = 0;
  let hitsAtK = 0;
  let reciprocalRankSum = 0;

  for (const { question, expected } of cases) {
    const results = await searchChunks(repo.id, question, K);
    const rank = results.findIndex((result) => expected.includes(result.filePath)) + 1;

    if (rank > 0) {
      hitsAtK += 1;
      if (rank <= 5) hitsAt5 += 1;
      reciprocalRankSum += 1 / rank;
    }

    const topFiles = [...new Set(results.map((result) => result.filePath))].slice(0, 3).join(", ");
    console.log(`${rank > 0 ? `HIT  @${rank}` : "MISS   "}  ${question}${rank > 0 ? "" : `\n          got: ${topFiles || "(nothing)"}`}`);
  }

  const total = cases.length;
  const percent = (value: number) => `${Math.round((value / total) * 100)}%`;
  console.log(`\n${total} questions | hit@5 ${hitsAt5} (${percent(hitsAt5)}) | hit@${K} ${hitsAtK} (${percent(hitsAtK)}) | MRR ${(reciprocalRankSum / total).toFixed(3)}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
