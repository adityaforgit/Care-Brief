import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { callGeminiWithRetry } from "@/backend/services/gemini-retry";
import type {
  ChatBriefContext,
  ChatRequest,
  ChatResponse,
} from "@/shared/schemas/carebrief.schema";

const ChatModelOutputSchema = z.object({
  reply: z.string().min(1),
  suggestedQuestion: z.string().nullable(),
});

function getChatOutputJsonSchema(): Record<string, unknown> {
  const full = z.toJSONSchema(ChatModelOutputSchema) as Record<string, unknown>;
  const { $schema: _omit, ...rest } = full;
  void _omit;
  return rest;
}

const DIAGNOSTIC_OR_PRESCRIPTION_RE =
  /\b(diagnos|do i have|what disease|what illness|which medicine should|prescribe|should i take|can i stop taking|is it cancer|is it serious|treat me|cure)\b/i;

function formatBriefSummaryForPrompt(ctx: ChatBriefContext): string {
  return JSON.stringify(ctx, null, 2);
}

/**
 * Deterministic non-diagnostic fallback responder when GEMINI_API_KEY is absent
 * or when Gemini is unavailable/quota-limited.
 */
export function buildChatFallbackReply(input: ChatRequest): ChatResponse {
  const latest = input.messages[input.messages.length - 1]?.content ?? "";
  const lower = latest.toLowerCase();
  const ctx = input.briefContext ?? null;

  if (DIAGNOSTIC_OR_PRESCRIPTION_RE.test(lower)) {
    const suggested = ctx?.conflicts[0]
      ? `Based on ${ctx.conflicts[0].citation}, how should we address ${ctx.conflicts[0].topic} before treatment?`
      : "Based on these records and symptoms, what diagnosis or medication adjustments should we discuss today?";

    return {
      mode: "fallback",
      reply:
        "I can't diagnose conditions or recommend medications—CareBrief only helps you prepare questions for your doctor. You can add the suggested question below to discuss this directly during your visit.",
      suggestedQuestion: suggested,
    };
  }

  if (ctx) {
    if (/(conflict|allerg|flag|warn|issue|mismatch)/i.test(lower)) {
      if (ctx.conflicts.length > 0) {
        const c = ctx.conflicts[0];
        return {
          mode: "fallback",
          reply: `Your brief flagged ${ctx.conflicts.length} conflict(s), starting with "${c.topic}" (${c.citation}): ${c.summary}`,
          suggestedQuestion: `Can we clarify "${c.topic}" noted in ${c.citation}?`,
        };
      }
      if (ctx.missingFields.length > 0 || ctx.unreadableItems.length > 0) {
        const missing = ctx.missingFields[0];
        const unreadable = ctx.unreadableItems[0];
        const detail = missing
          ? `Blank field "${missing.field}" (${missing.citation}) was kept as Information missing.`
          : `Item "${unreadable?.item}" (${unreadable?.citation}) was marked Unreadable rather than guessed.`;
        return {
          mode: "fallback",
          reply: `No cross-record conflicts were found, though CareBrief flagged items for clarification: ${detail}`,
          suggestedQuestion: missing
            ? `Can we confirm ${missing.field} today since it was left blank on ${missing.citation}?`
            : `Can you confirm the exact strength for ${unreadable?.item ?? "the unclear dose"}?`,
        };
      }
      return {
        mode: "fallback",
        reply: `No conflicts or missing fields were flagged across ${ctx.documentNames.join(", ")}. You can review the ${ctx.questions.length} drafted question(s) in your brief.`,
        suggestedQuestion: null,
      };
    }

    if (/(med|drug|dose|tablet|pill|rx|prescription)/i.test(lower)) {
      if (ctx.medications.length > 0) {
        const medList = ctx.medications
          .slice(0, 4)
          .map((m) => `${m.name} (${m.dose}, ${m.frequency} · ${m.citation})`)
          .join("; ");
        return {
          mode: "fallback",
          reply: `Medications noted in your records: ${medList}.`,
          suggestedQuestion:
            "Are all of these medications and doses still current, or should any be changed?",
        };
      }
      return {
        mode: "fallback",
        reply:
          "No structured medication dosages were extracted from the current PDFs. If you have a handwritten prescription or pill bottle, try attaching a photo too.",
        suggestedQuestion:
          "Can we review my current daily medications and confirm every dose today?",
      };
    }

    if (/(question|ask|summary|summar|first|priorit)/i.test(lower)) {
      const top = ctx.questions.slice(0, 3);
      return {
        mode: "fallback",
        reply:
          top.length > 0
            ? `For your ${ctx.visitPurpose}, start with these top questions:\n${top
                .map((q, i) => `${i + 1}. ${q}`)
                .join("\n")}`
            : `Your brief is set to ${ctx.visitPurpose} across ${ctx.documentNames.length} clinical file(s). Add any specific question you'd like to ask your doctor.`,
        suggestedQuestion: null,
      };
    }

    return {
      mode: "fallback",
      reply: `Your ${ctx.visitPurpose} brief covers ${ctx.documentNames.length} clinical record(s) (${ctx.documentNames.join(", ")}), ${ctx.conflicts.length} conflict(s), and ${ctx.questions.length} drafted question(s). Ask me about conflicts, medications, allergies, or what to ask first.`,
      suggestedQuestion: null,
    };
  }

  if (/(mode|focus|consultation|pre-op|specialist|medication review)/i.test(lower)) {
    return {
      mode: "fallback",
      reply: `You're currently in "${input.visitPurpose}" mode. Each Visit Focus prioritizes different questions on your 1-page A4 brief: General Consultation (balanced summary), Specialist Follow-up (labs & post-discharge changes), Medication Review (doses & allergy clashes), and Pre-Op Intake (missing fields & clearance checks).`,
      suggestedQuestion: null,
    };
  }

  if (/(upload|pdf|photo|voice|record|how|start)/i.test(lower)) {
    return {
      mode: "fallback",
      reply:
        "Attach at least one medical PDF (discharge summary, prescription, lab report, or admission form), optionally add photos of pill bottles or handwritten notes, record/type any family context, check permission, and click Prepare Visit Brief.",
      suggestedQuestion: null,
    };
  }

  return {
    mode: "fallback",
    reply:
      "I'm CareBrief Assistant. I can help you pick a Visit Focus mode, explain what records to upload, or—once your brief is ready—summarize flagged conflicts, medications, and questions to ask your doctor (without diagnosing).",
    suggestedQuestion: null,
  };
}

function buildChatSystemInstruction(
  visitPurpose: ChatRequest["visitPurpose"],
  briefContext: ChatBriefContext | null | undefined,
): string {
  return `You are CareBrief Assistant, a concise, calm clinical visit-preparation helper.
Current Visit Focus: "${visitPurpose}".

Strict Rules:
1. NEVER diagnose conditions, interpret labs as a diagnosis, or recommend/prescribe medications. If asked for medical advice or diagnosis, politely refuse and offer a clear, respectful question for the user to ask their doctor in "suggestedQuestion".
2. Keep replies short (2–4 sentences or brief bullets), clear, and easy for patients and caregivers to read.
3. Ground answers strictly in the provided briefContext when present—cite exact filenames and page numbers, keep blank fields as "Information missing", unreadable items as "Unreadable", and caregiver inputs as "Family reported". Do not invent facts.
4. Set "suggestedQuestion" to a single concise clinician question ONLY when helpful (or null otherwise).

${
  briefContext
    ? `Active Verified Brief Context:\n${formatBriefSummaryForPrompt(briefContext)}`
    : "No brief has been generated yet; help the user prepare their PDFs, optional photos, family notes, and Visit Focus selection."
}`;
}

/**
 * Generates a CareBrief Assistant response using Gemini Flash-Lite with
 * strict non-diagnostic guardrails and deterministic fallback.
 */
export async function generateChatReply(
  input: ChatRequest,
): Promise<ChatResponse> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return buildChatFallbackReply(input);
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const systemPrompt = buildChatSystemInstruction(
      input.visitPurpose,
      input.briefContext,
    );

    const contents = input.messages.map((msg) => ({
      role: msg.role === "assistant" ? ("model" as const) : ("user" as const),
      parts: [{ text: msg.content }],
    }));

    const response = await callGeminiWithRetry((model) =>
      ai.models.generateContent({
        model,
        contents,
        config: {
          systemInstruction: systemPrompt,
          temperature: 0.2,
          responseMimeType: "application/json",
          responseJsonSchema: getChatOutputJsonSchema(),
        },
      }),
    );

    const rawText = response.text;
    if (!rawText) {
      throw new Error("Empty chat response from Gemini.");
    }

    const parsed = ChatModelOutputSchema.safeParse(JSON.parse(rawText));
    if (!parsed.success) {
      throw new Error("Invalid chat response schema.");
    }

    return {
      reply: parsed.data.reply,
      suggestedQuestion: parsed.data.suggestedQuestion,
      mode: "gemini",
    };
  } catch {
    return buildChatFallbackReply(input);
  }
}
