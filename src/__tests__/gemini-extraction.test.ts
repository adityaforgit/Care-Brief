import { afterEach, expect, it, vi } from "vitest";
import { POST as analyzePost } from "@/app/api/analyze/route";
import { buildFallbackExtraction } from "@/domain/policies/verification-engine";
import { DEMO_CASES } from "@/frontend/data/demo-cases";
import { GeminiExtractionAdapter } from "@/infrastructure/gemini/gemini-extraction.adapter";
import {
  AnalyzeRequestSchema,
  type AnalyzeRequest,
  type RawGeminiExtraction,
  type VerifiedBrief,
} from "@/shared/schemas/carebrief.schema";

const { generateContent } = vi.hoisted(() => ({ generateContent: vi.fn() }));

vi.mock("@google/genai", () => ({
  GoogleGenAI: class {
    models = { generateContent };
  },
}));

afterEach(() => {
  generateContent.mockReset();
  vi.unstubAllEnvs();
});

function makeModelExtraction(input: AnalyzeRequest): RawGeminiExtraction {
  const extraction = buildFallbackExtraction(input);
  return {
    ...extraction,
    medications: extraction.medications.map((m) => ({
      ...m,
      status: "verified",
    })),
  };
}

it("sends recorded audio with its supported base MIME type and extracts validated evidence", async () => {
  const input = AnalyzeRequestSchema.parse({
    consentConfirmed: true,
    visitPurpose: DEMO_CASES.A.visitFocus,
    pages: DEMO_CASES.A.samplePages,
    voiceAudioDataUrl: "data:audio/webm;codecs=opus;base64,GkXfo59ChoEB",
  });
  const extraction = makeModelExtraction(input);
  generateContent.mockResolvedValue({ text: JSON.stringify(extraction) });

  await expect(
    new GeminiExtractionAdapter("test").extract(input),
  ).resolves.toEqual(extraction);
  expect(generateContent).toHaveBeenCalledWith(
    expect.objectContaining({
      contents: [
        expect.objectContaining({
          parts: expect.arrayContaining([
            { inlineData: { mimeType: "audio/webm", data: "GkXfo59ChoEB" } },
          ]),
        }),
      ],
      config: expect.objectContaining({
        systemInstruction: expect.stringContaining("as evidence"),
      }),
    }),
  );
});

it("maps a mixed packet through the analysis route in one Gemini call", async () => {
  vi.stubEnv("GEMINI_API_KEY", "test-key");
  const scanImage =
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVQIHWP4DwABAwEBcBd67wAAAABJRU5ErkJggg==";
  const photoImage =
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+hVzQAAAAASUVORK5CYII=";
  const samplePage = DEMO_CASES.A.samplePages[0];
  const scanPage = {
    ...samplePage,
    pageNumber: 2,
    hasSelectableText: false,
    text: "",
    imageDataUrl: `data:image/png;base64,${scanImage}`,
  };
  const pageWithoutPreview = {
    ...samplePage,
    pageNumber: 3,
    hasSelectableText: false,
    text: "",
  };
  const photo = {
    id: "packet-photo",
    name: "record.png",
    category: "Report Photo",
    dataUrl: `data:image/png;base64,${photoImage}`,
  } as const;
  const input = AnalyzeRequestSchema.parse({
    consentConfirmed: true,
    visitPurpose: DEMO_CASES.A.visitFocus,
    pages: [...DEMO_CASES.A.samplePages, scanPage, pageWithoutPreview],
    photos: [photo],
    voiceAudioDataUrl: "data:audio/webm;codecs=opus;base64,GkXfo59ChoEB",
  });
  const extraction = makeModelExtraction(input);
  extraction.caregiverSummary.transcriptOrSummary =
    "The caregiver remembers uncertainty about a past medication schedule.";
  extraction.medications.push({
    name: "Example medication",
    dose: "Information missing",
    frequency: "Information missing",
    status: "information_missing",
    fileId: photo.id,
    fileName: "renamed-by-model.png",
    pageNumber: 1,
    quote: "Example medication",
  });
  generateContent.mockResolvedValue({ text: JSON.stringify(extraction) });

  const response = await analyzePost(
    new Request("http://localhost/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    }),
  );
  const { brief } = (await response.json()) as { brief: VerifiedBrief };

  expect(response.status).toBe(200);
  expect(brief).toMatchObject({
    status: "ok",
    analysisMode: "gemini",
    familyReported: {
      tag: "Family reported",
      voiceSummary: extraction.caregiverSummary.transcriptOrSummary,
    },
    reviewNotices: [expect.stringContaining("without image previews")],
  });
  expect(brief.medications).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        dose: "20 mg",
        source: expect.objectContaining({
          fileId: samplePage.fileId,
          verificationStatus: "verified",
        }),
      }),
      expect.objectContaining({
        source: expect.objectContaining({
          fileId: photo.id,
          fileName: photo.name,
          verificationStatus: "image_derived",
        }),
      }),
    ]),
  );
  expect(
    brief.questions.find(
      ({ source }) => source.pageNumber === scanPage.pageNumber,
    )?.source.verificationStatus,
  ).toBe("image_derived");
  expect(
    brief.sourcePages.find(({ fileId }) => fileId === photo.id)?.imageDataUrl,
  ).toBe(photo.dataUrl);
  expect(generateContent).toHaveBeenCalledTimes(1);
  const [request] = generateContent.mock.lastCall ?? [];
  const attachments = request.contents[0].parts.slice(1);
  expect(attachments).toEqual([
    { text: expect.stringContaining(`page ${scanPage.pageNumber}`) },
    { inlineData: { mimeType: "image/png", data: scanImage } },
    { text: expect.stringContaining(photo.id) },
    { inlineData: { mimeType: "image/png", data: photoImage } },
    { text: expect.stringContaining("voice note") },
    { inlineData: { mimeType: "audio/webm", data: "GkXfo59ChoEB" } },
  ]);
});
