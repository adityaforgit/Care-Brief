import { GoogleGenAI } from "@google/genai";
import {
  getGeminiResponseJsonSchema,
  RawGeminiExtractionSchema,
  type AnalyzeRequest,
  type VerifiedBrief,
  type VisitPurpose,
} from "@/shared/schemas/carebrief.schema";
import {
  buildFallbackExtraction,
  runDeterministicVerification,
} from "@/backend/verification/engine";

const GEMINI_MODEL = "gemini-3.5-flash-lite";

function getVisitFocusGuidance(visitPurpose: VisitPurpose): string {
  switch (visitPurpose) {
    case "Medication Review":
      return "Prioritize medication dosages, duplicate drugs, drug-allergy contradictions, and smudged/unreadable strengths.";
    case "Pre-Op Intake":
      return "Prioritize drug allergies, blank intake fields (Information missing), active anticoagulants/medications, and pre-procedure clearance questions.";
    case "Specialist Follow-up":
      return "Prioritize specialist diagnoses, diagnostic/lab changes, post-discharge instructions, and follow-up timing questions.";
    case "General Consultation":
      return "Provide a balanced overview of visits, active medications, allergy status, missing fields, and top clarification questions.";
  }
}

function parseDataUrl(dataUrl: string): { mimeType: string; data: string } | null {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return null;
  return { mimeType: match[1], data: match[2] };
}

function buildGeminiPrompt(input: AnalyzeRequest): string {
  const focusGuidance = getVisitFocusGuidance(input.visitPurpose);

  const pageBlocks = input.pages
    .map(
      (p) =>
        `--- DOCUMENT fileId="${p.fileId}" fileName="${p.fileName}" category="${p.category}" pageNumber=${p.pageNumber} selectableText=${p.hasSelectableText} ---\n${
          p.text || "[No selectable text; see attached scanned page image if present.]"
        }`,
    )
    .join("\n\n");

  const photoBlock =
    input.photos.length > 0
      ? `Attached Photos (${input.photos.length}): ${input.photos
          .map((ph) => `${ph.name} (${ph.category})`)
          .join(", ")}.`
      : "No photos attached.";

  const noteBlock = input.familyTextNote.trim()
    ? `Caregiver Written Note (Family reported): "${input.familyTextNote.trim()}"`
    : "No written family note provided.";

  return `You are CareBrief, a non-diagnostic clinical visit preparation extractor.
NEVER diagnose conditions, recommend treatments, or calculate health scores.

Appointment Focus Mode: "${input.visitPurpose}"
Focus Guidance: ${focusGuidance}

Strict Rules:
1. Document Relevance Classification:
   - Classify every distinct fileId as "clinical" or "non_medical".
   - Mark out-of-topic files (invoices, receipts, resumes, college assignments, travel tickets, etc.) as "non_medical" and DO NOT extract clinical findings from them.
2. Zero-Guessing Policy:
   - Blank allergy/medication fields MUST use status "information_missing" — NEVER convert blank fields into "no_known_allergies".
   - Smudged or obscured dosages MUST use status "unreadable_dose" / "unreadable" — NEVER guess a number.
3. Exact Source Grounding:
   - Every allergy, medication, conflict, missing field, unreadable item, and question MUST include fileId, fileName, pageNumber, and a verbatim short quote copied directly from the source page text.
4. Provenance Separation:
   - Caregiver text and voice inputs belong in caregiverSummary (or questions tagged to fileId="family", fileName="Family Note", pageNumber=1).
5. Patient Identifiers:
   - Extract patientName and patientId (MRN/UHID) per clinical document when present, or null if absent.

${photoBlock}
${noteBlock}
${input.voiceAudioDataUrl ? "A caregiver voice note audio clip is attached; summarize its key points in caregiverSummary." : ""}

Source Pages:
${pageBlocks}`;
}

/**
 * Analyzes uploaded medical records using Gemini Flash-Lite and runs
 * deterministic safety/provenance verification, falling back cleanly if
 * GEMINI_API_KEY is missing or quota/network errors occur.
 */
export async function analyzeMedicalPacket(
  input: AnalyzeRequest,
): Promise<VerifiedBrief> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();

  if (!apiKey) {
    const fallbackExtraction = buildFallbackExtraction({
      pages: input.pages,
      photos: input.photos,
      familyTextNote: input.familyTextNote,
      visitPurpose: input.visitPurpose,
    });
    return runDeterministicVerification({
      extraction: fallbackExtraction,
      pages: input.pages,
      visitPurpose: input.visitPurpose,
      familyTextNote: input.familyTextNote,
      analysisMode: "fallback",
      fallbackReason:
        "GEMINI_API_KEY is not configured in .env.local; ran deterministic rule-based extraction.",
    });
  }

  try {
    const ai = new GoogleGenAI({ apiKey });

    const parts: Array<
      | { text: string }
      | { inlineData: { mimeType: string; data: string } }
    > = [{ text: buildGeminiPrompt(input) }];

    for (const page of input.pages) {
      if (page.imageDataUrl) {
        const parsed = parseDataUrl(page.imageDataUrl);
        if (parsed) {
          parts.push({ inlineData: parsed });
        }
      }
    }

    for (const photo of input.photos) {
      const parsed = parseDataUrl(photo.dataUrl);
      if (parsed) {
        parts.push({ inlineData: parsed });
      }
    }

    if (input.voiceAudioDataUrl) {
      const parsed = parseDataUrl(input.voiceAudioDataUrl);
      if (parsed) {
        parts.push({ inlineData: parsed });
      }
    }

    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: [{ role: "user", parts }],
      config: {
        temperature: 0.1,
        responseMimeType: "application/json",
        responseJsonSchema: getGeminiResponseJsonSchema(),
      },
    });

    const rawText = response.text;
    if (!rawText) {
      throw new Error("Empty response returned by Gemini.");
    }

    const parsedJson = RawGeminiExtractionSchema.safeParse(JSON.parse(rawText));
    if (!parsedJson.success) {
      throw new Error("Gemini output failed schema validation.");
    }

    return runDeterministicVerification({
      extraction: parsedJson.data,
      pages: input.pages,
      visitPurpose: input.visitPurpose,
      familyTextNote: input.familyTextNote,
      analysisMode: "gemini",
    });
  } catch (err) {
    const reason =
      err instanceof Error ? err.message : "Gemini request failed or quota exceeded.";
    const fallbackExtraction = buildFallbackExtraction({
      pages: input.pages,
      photos: input.photos,
      familyTextNote: input.familyTextNote,
      visitPurpose: input.visitPurpose,
    });
    return runDeterministicVerification({
      extraction: fallbackExtraction,
      pages: input.pages,
      visitPurpose: input.visitPurpose,
      familyTextNote: input.familyTextNote,
      analysisMode: "fallback",
      fallbackReason: `Gemini fallback active: ${reason}`,
    });
  }
}
