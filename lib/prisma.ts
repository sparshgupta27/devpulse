import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.PRISMA_LOG_QUERIES === "1" ? ["query", "error", "warn"] : ["error", "warn"]
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

const TRANSIENT_CODES = new Set(["P1001", "P1002", "P1017"]);

export function isTransientDbError(error: unknown) {
  if (!(error instanceof Error)) return false;
  const code = (error as { code?: unknown }).code;
  return (
    (typeof code === "string" && TRANSIENT_CODES.has(code)) ||
    /Server has closed the connection|Can't reach database server/i.test(error.message)
  );
}

// Idempotent operations only (reads, upserts): serverless Postgres poolers drop idle connections,
// and the first query on one fails.
export async function withDbRetry<T>(read: () => Promise<T>): Promise<T> {
  try {
    return await read();
  } catch (error) {
    if (!isTransientDbError(error)) throw error;
    await new Promise((resolve) => setTimeout(resolve, 250));
    return read();
  }
}
