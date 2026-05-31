import { GetSecretValueCommand, SecretsManagerClient } from "@aws-sdk/client-secrets-manager";

const MODEL = process.env.OPENAI_MODEL ?? "gpt-4o-mini";
const SECRET_NAME = process.env.OPENAI_SECRET_NAME!;
const sm = new SecretsManagerClient({});

// Cache the key across warm invocations to avoid a Secrets Manager call per request.
let cachedKey: string | null = null;

async function getApiKey(): Promise<string> {
  if (cachedKey) return cachedKey;
  const res = await sm.send(new GetSecretValueCommand({ SecretId: SECRET_NAME }));
  const raw = res.SecretString ?? "";
  // Accept either a raw key or a JSON blob like {"OPENAI_API_KEY":"sk-..."}.
  let key = raw.trim();
  try {
    const parsed = JSON.parse(raw);
    key = parsed.OPENAI_API_KEY ?? parsed.apiKey ?? key;
  } catch {
    // raw string key
  }
  if (!key) throw new Error("OpenAI API key is not set in Secrets Manager");
  cachedKey = key;
  return key;
}

type ChatMessage = {
  role: "system" | "user";
  content: string | Array<Record<string, unknown>>;
};

async function chat(messages: ChatMessage[], maxTokens: number): Promise<string> {
  const apiKey = await getApiKey();
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ model: MODEL, messages, max_tokens: maxTokens, temperature: 0.2 }),
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`OpenAI request failed (${res.status}): ${body.slice(0, 200)}`);
  }
  const data = (await res.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  return data.choices?.[0]?.message?.content?.trim() ?? "";
}

/** OCR a textbook page image (any language/notation) into plain text. */
export async function ocrImage(imageUrl: string): Promise<string> {
  return chat(
    [
      {
        role: "system",
        content:
          "You extract text from photos of children's textbook pages. Return ONLY the text content exactly as printed, preserving the original language/script, line breaks, and any numbering. Do not translate, summarize, or add commentary.",
      },
      {
        role: "user",
        content: [
          { type: "text", text: "Extract all text from this textbook page." },
          { type: "image_url", image_url: { url: imageUrl } },
        ],
      },
    ],
    1500,
  );
}

/** Answer a question grounded in the chapter's extracted text. */
export async function answerQuestion(chapterText: string, question: string): Promise<string> {
  const context = chapterText.slice(0, 12000); // trim for cost/safety
  return chat(
    [
      {
        role: "system",
        content:
          "You are a friendly tutor for a child. Answer the question using ONLY the provided chapter content. Use simple, clear language suitable for a young learner. If the chapter does not contain the answer, say that the chapter does not cover it and suggest adding more pages.",
      },
      {
        role: "user",
        content: `Chapter content:\n"""\n${context}\n"""\n\nQuestion: ${question}`,
      },
    ],
    600,
  );
}
