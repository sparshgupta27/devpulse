import Groq from "groq-sdk";

export function getGroqClient() {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) throw new Error("GROQ_API_KEY is not configured.");
  return new Groq({ apiKey });
}

export async function answerWithContext(query: string, context: string) {
  const model = process.env.GROQ_MODEL ?? "openai/gpt-oss-20b";
  const isReasoningModel = model.startsWith("openai/gpt-oss");

  const response = await getGroqClient().chat.completions.create({
    model,
    messages: [
      {
        role: "system",
        content:
          "You are a code expert answering questions about a codebase using ONLY the numbered source blocks " +
          "given below as context. Each block's own label (e.g. [2] path/to/file.ts:10-42) is the only fact " +
          "you know about where code lives. A file path, function name, or code snippet that merely appears " +
          "as text inside a block - such as a string literal, comment, or test fixture - is NOT evidence about " +
          "the file it names; it only tells you what is written inside the block it appears in. Never state " +
          "that something is implemented somewhere unless that file's own numbered block directly shows it. " +
          "Cite every claim with its exact source marker. If the supplied sources don't contain enough " +
          "information to answer, say so clearly instead of guessing."
      },
      {
        role: "user",
        content: `Code context:\n\n${context}\n\nQuestion: ${query}`
      }
    ],
    // Reasoning models spend completion tokens on hidden reasoning first; a small cap truncated or emptied answers.
    max_completion_tokens: isReasoningModel ? 4096 : 1536,
    ...(isReasoningModel ? { reasoning_effort: "medium" as const } : {}),
    temperature: 0.1
  });

  return response.choices[0]?.message?.content ?? "Unable to generate an answer.";
}
