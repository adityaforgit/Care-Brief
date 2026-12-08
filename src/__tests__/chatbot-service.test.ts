import { describe, expect, it, vi } from "vitest";
import { createChatWithAssistantUseCase } from "@/application/use-cases/chat-with-assistant";
import { buildChatFallbackReply } from "@/domain/policies/chat-fallback";
import { GeminiChatAdapter } from "@/infrastructure/gemini/gemini-chat.adapter";
import type { ChatBriefContext } from "@/shared/schemas/carebrief.schema";

const { generateContent } = vi.hoisted(() => ({ generateContent: vi.fn() }));

vi.mock("@google/genai", () => ({
  GoogleGenAI: class {
    models = { generateContent };
  },
}));

const SAMPLE_CHAT_CONTEXT: ChatBriefContext = {
  visitPurpose: "Medication Review",
  documentNames: [
    "Discharge_Summary_2021.pdf",
    "Clinic_Admission_Form_2025.pdf",
  ],
  excludedNames: [],
  allergies: [
    {
      label: "Penicillin",
      citation: "Discharge_Summary_2021.pdf p.1",
    },
  ],
  medications: [
    {
      name: "Atorvastatin",
      dose: "20 mg",
      frequency: "Once daily",
      citation: "Discharge_Summary_2021.pdf p.1",
    },
  ],
  conflicts: [
    {
      topic: "Penicillin Allergy Conflict",
      summary:
        "2021 discharge summary lists severe Penicillin allergy, while 2025 form says No known allergies.",
      citation:
        "Discharge_Summary_2021.pdf p.1 vs Clinic_Admission_Form_2025.pdf p.1",
    },
  ],
  missingFields: [],
  unreadableItems: [],
  familyNote: "Dad had hives after an antibiotic in 2021.",
  questions: ["Should Penicillin remain flagged as an active allergy?"],
};

describe("CareBrief chatbot fallback & safety guardrails", () => {
  it("handles direct medication-change requests locally with a provider configured", async () => {
    const generateReply = vi.fn();
    const generateChat = createChatWithAssistantUseCase({
      chatPort: { generateReply },
    });
    const result = await generateChat({
      visitPurpose: "Medication Review",
      messages: [
        { id: "question", role: "user", content: "Should I change my dose?" },
      ],
    });

    expect(result.reply).toContain(
      "can't diagnose conditions or recommend medications",
    );
    expect(generateReply).not.toHaveBeenCalled();
  });

  it("passes the active brief as user data for ordinary visit-preparation questions", async () => {
    generateContent.mockResolvedValue({
      text: JSON.stringify({
        reply: "Review both records with your clinician.",
        suggestedQuestion: null,
      }),
    });
    const generateChat = createChatWithAssistantUseCase({
      chatPort: new GeminiChatAdapter("test"),
    });
    const result = await generateChat({
      visitPurpose: "Medication Review",
      briefContext: SAMPLE_CHAT_CONTEXT,
      messages: [
        {
          id: "question",
          role: "user",
          content: "Which records should I bring?",
        },
      ],
    });

    expect(result.mode).toBe("gemini");
    const request = generateContent.mock.lastCall?.[0];
    expect(request.config.systemInstruction).not.toContain(
      SAMPLE_CHAT_CONTEXT.familyNote,
    );
    expect(request.contents[0].role).toBe("user");
    expect(request.contents[0].parts[0].text).toContain(
      SAMPLE_CHAT_CONTEXT.familyNote,
    );
  });
  it("refuses diagnostic or prescription requests and suggests a doctor question", () => {
    const res = buildChatFallbackReply({
      visitPurpose: "Medication Review",
      briefContext: SAMPLE_CHAT_CONTEXT,
      messages: [
        {
          id: "u-1",
          role: "user",
          content: "Do I have an infection and which medicine should I take?",
        },
      ],
    });

    expect(res.mode).toBe("fallback");
    expect(res.reply.toLowerCase()).toContain("can't diagnose");
    expect(res.suggestedQuestion).toBeTruthy();
  });

  it("grounds conflict answers in active brief citations", () => {
    const res = buildChatFallbackReply({
      visitPurpose: "Medication Review",
      briefContext: SAMPLE_CHAT_CONTEXT,
      messages: [
        {
          id: "u-2",
          role: "user",
          content: "Why were items flagged in my brief?",
        },
      ],
    });

    expect(res.reply).toContain("Penicillin Allergy Conflict");
    expect(res.reply).toContain("Discharge_Summary_2021.pdf p.1");
    expect(res.suggestedQuestion).toContain("Penicillin Allergy Conflict");
  });

  it("explains Visit Focus modes cleanly before a brief is generated", () => {
    const res = buildChatFallbackReply({
      visitPurpose: "Pre-Op Intake",
      briefContext: null,
      messages: [
        {
          id: "u-3",
          role: "user",
          content: "Explain the 4 Visit Focus modes",
        },
      ],
    });

    expect(res.reply).toContain("Pre-Op Intake");
    expect(res.reply).toContain("Medication Review");
    expect(res.suggestedQuestion).toBeNull();
  });
});
