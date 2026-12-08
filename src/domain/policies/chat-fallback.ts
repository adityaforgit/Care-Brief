import type {
  ChatBriefContext,
  ChatRequest,
  ChatResponse,
} from "@/shared/schemas/carebrief.schema";

const DIAGNOSTIC_OR_PRESCRIPTION_RE =
  /\b(?:diagnose(?: me| my symptoms)?|do i have|what (?:disease|illness) do i have|which (?:medicine|medication|drug) should i take|prescribe (?:me|a|some)|(?:should|can) i (?:take|stop taking|increase|decrease|double|skip|change)|is it (?:cancer|serious)|treat me)\b/i;

function latestUserText(input: ChatRequest): string {
  return (
    input.messages.findLast((message) => message.role === "user")?.content ?? ""
  );
}

export function getClinicalBoundaryReply(
  input: ChatRequest,
): ChatResponse | null {
  if (!DIAGNOSTIC_OR_PRESCRIPTION_RE.test(latestUserText(input))) return null;

  const conflict = input.briefContext?.conflicts[0];
  return {
    mode: "fallback",
    reply:
      "I can't diagnose conditions or recommend medications. CareBrief helps you prepare questions for your clinician.",
    suggestedQuestion: conflict
      ? `Based on ${conflict.citation}, how should we address ${conflict.topic} before treatment?`
      : "Based on these records and symptoms, what should I discuss with you before making any medication changes?",
  };
}

function replyForBriefContext(
  lower: string,
  ctx: ChatBriefContext,
): ChatResponse {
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
        "There are no text-verified medication details in the chat summary. Check the original records in your brief and confirm any unclear details with your clinician.",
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

/**
 * Pure non-diagnostic fallback policy for CareBrief Assistant when Gemini is unavailable.
 */
export function buildChatFallbackReply(input: ChatRequest): ChatResponse {
  const boundaryReply = getClinicalBoundaryReply(input);
  if (boundaryReply) return boundaryReply;
  const lower = latestUserText(input).toLowerCase();
  const ctx = input.briefContext ?? null;

  if (/\b(?:privacy|store|storage|data|protect)\b/i.test(lower)) {
    return {
      mode: "fallback",
      reply:
        "CareBrief keeps your active brief in memory. When Gemini is available, it may receive submitted record content for analysis or your chat messages and relevant brief details when you send a message.",
      suggestedQuestion: null,
    };
  }

  if (ctx) return replyForBriefContext(lower, ctx);

  if (
    /(mode|focus|consultation|pre-op|specialist|medication review)/i.test(lower)
  ) {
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
