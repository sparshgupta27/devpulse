const SYSTEM_PROMPT =
  "You are a code expert answering questions about a codebase using ONLY the numbered source blocks " +
  "given below as context. Each block's own label (e.g. [2] path/to/file.ts:10-42) is the only fact " +
  "you know about where code lives. A file path, function name, or code snippet that merely appears " +
  "as text inside a block - such as a string literal, comment, or test fixture - is NOT evidence about " +
  "the file it names; it only tells you what is written inside the block it appears in. Never state " +
  "that something is implemented somewhere unless that file's own numbered block directly shows it. " +
  "Cite every claim with its exact source marker. If the supplied sources don't contain enough " +
  "information to answer, say so clearly instead of guessing.";

export function getGeminiApiKey() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY is not configured.");
  return apiKey;
}

export async function answerWithContext(query: string, context: string) {
  const apiKey = getGeminiApiKey();
  const model = process.env.GEMINI_MODEL ?? "gemini-2.5-flash";

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents: [
          {
            role: "user",
            parts: [{ text: `Code context:\n\n${context}\n\nQuestion: ${query}` }]
          }
        ],
        generationConfig: { temperature: 0.1, maxOutputTokens: 1024 }
      })
    }
  );

  if (!response.ok) {
    throw new Error(`Gemini API request failed (${response.status}): ${await response.text()}`);
  }

  const data = (await response.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };

  return data.candidates?.[0]?.content?.parts?.[0]?.text ?? "Unable to generate an answer.";
}
