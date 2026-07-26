import Groq from "groq-sdk";

export function getGroqClient() {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) throw new Error("GROQ_API_KEY is not configured.");
  return new Groq({ apiKey });
}

export async function answerWithContext(query: string, context: string) {
  const response = await getGroqClient().chat.completions.create({
    model: process.env.GROQ_MODEL ?? "llama-3.1-8b-instant",
    messages: [
      {
        role: "system",
        content: "You are a code expert helping developers understand a codebase. Answer only from the supplied code context. Cite file paths and line ranges using the source markers. If the answer is not in context, say so clearly."
      },
      {
        role: "user",
        content: `Code context:\n\n${context}\n\nQuestion: ${query}`
      }
    ],
    max_tokens: 1024,
    temperature: 0.1
  });

  return response.choices[0]?.message?.content ?? "Unable to generate an answer.";
}
