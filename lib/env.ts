const required = ["DATABASE_URL", "NEXTAUTH_SECRET", "GITHUB_CLIENT_ID", "GITHUB_CLIENT_SECRET"];

const optional: Record<string, string> = {
  GROQ_API_KEY: "Codebase Q&A answers and indexing are disabled.",
  GEMINI_API_KEY: "Codebase Q&A falls back to hash-based embeddings, which retrieve far worse.",
  GITHUB_WEBHOOK_SECRET: "Webhooks are rejected and new repos get no live updates.",
  REDIS_URL: "Caching and the job queue try redis://localhost:6379."
};

export function checkEnvironment() {
  for (const [name, consequence] of Object.entries(optional)) {
    if (!process.env[name]) console.warn(`[env] ${name} is not set. ${consequence}`);
  }

  const missing = required.filter((name) => !process.env[name]);
  if (missing.length === 0) return;

  const message = `Missing required environment variables: ${missing.join(", ")}. See .env.example.`;
  if (process.env.NODE_ENV === "production") throw new Error(message);
  console.warn(`[env] ${message}`);
}
