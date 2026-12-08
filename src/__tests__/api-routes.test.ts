import { afterEach, describe, expect, it, vi } from "vitest";
import { POST as analyzePost } from "@/app/api/analyze/route";
import { POST as chatPost } from "@/app/api/chat/route";
import { createRequestLimit } from "@/app/api/request";
import {
  MAX_ANALYSIS_REQUEST_BYTES,
  MAX_CHAT_REQUEST_BYTES,
} from "@/shared/limits";
import { DEMO_CASES } from "@/frontend/data/demo-cases";
import type { VerifiedBrief } from "@/shared/schemas/carebrief.schema";

describe("API routes (/api/analyze and /api/chat)", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("rejects invalid JSON and unconsented requests in POST /api/analyze", async () => {
    const badJsonReq = new Request("http://localhost/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{not-json",
    });
    const badJsonRes = await analyzePost(badJsonReq);
    expect(badJsonRes.status).toBe(400);

    const noConsentReq = new Request("http://localhost/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        visitPurpose: "General Consultation",
        consentConfirmed: false,
        pages: [
          {
            fileId: "d1",
            fileName: "record.pdf",
            category: "Discharge Summary",
            pageNumber: 1,
            text: "Patient: Rajesh Sharma Allergies: Penicillin",
            hasSelectableText: true,
          },
        ],
      }),
    });
    const noConsentRes = await analyzePost(noConsentReq);
    expect(noConsentRes.status).toBe(400);
  });

  const samplePage = DEMO_CASES.A.samplePages[0];
  const samplePhoto = {
    id: "test-photo",
    name: "photo.png",
    category: "Report Photo",
    dataUrl: "data:image/png;base64,iVBORw0KGgo=",
  };

  it.each([
    { pages: [samplePage, { ...samplePage }], photos: [] },
    {
      pages: [
        samplePage,
        { ...samplePage, pageNumber: 2, fileName: "other.pdf" },
      ],
      photos: [],
    },
    { pages: [{ ...samplePage, fileId: "family" }], photos: [] },
    {
      pages: [samplePage],
      photos: [{ ...samplePhoto, id: samplePage.fileId }],
    },
    { pages: [samplePage], photos: [samplePhoto, { ...samplePhoto }] },
  ])(
    "rejects ambiguous citation metadata in an analysis request %#",
    async ({ pages, photos }) => {
      const request = new Request("http://localhost/api/analyze", {
        method: "POST",
        body: JSON.stringify({
          visitPurpose: "General Consultation",
          consentConfirmed: true,
          pages,
          photos,
        }),
      });

      expect((await analyzePost(request)).status).toBe(400);
    },
  );

  it("explains when fallback could not read the visual and voice attachments", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");
    const response = await analyzePost(
      new Request("http://localhost/api/analyze", {
        method: "POST",
        body: JSON.stringify({
          visitPurpose: "General Consultation",
          consentConfirmed: true,
          pages: [
            samplePage,
            {
              ...samplePage,
              pageNumber: 2,
              hasSelectableText: false,
              text: "",
            },
          ],
          photos: [samplePhoto],
          voiceAudioDataUrl: "data:audio/webm;codecs=opus;base64,GkXfo59ChoEB",
        }),
      }),
    );
    const { brief } = (await response.json()) as { brief: VerifiedBrief };

    expect(response.status).toBe(200);
    expect(brief.status).toBe("ok");
    expect(brief.reviewNotices).toEqual([
      expect.stringContaining("original scans and photos"),
      expect.stringContaining("voice note was not summarized"),
    ]);
  });

  it.each([
    ["analyze", analyzePost, MAX_ANALYSIS_REQUEST_BYTES],
    ["chat", chatPost, MAX_CHAT_REQUEST_BYTES],
  ] as const)(
    "bounds the actual /api/%s body without a content-length header",
    async (route, post, limit) => {
      const request = new Request(`http://localhost/api/${route}`, {
        method: "POST",
        body: JSON.stringify({ text: "é".repeat(Math.ceil(limit / 2)) }),
      });

      const response = await post(request);

      expect(response.status).toBe(413);
      expect(response.headers.get("cache-control")).toBe("no-store");
    },
  );

  it("limits each Vercel client separately and resets its quota after the window", () => {
    vi.stubEnv("VERCEL", "1");
    using now = vi.spyOn(Date, "now").mockReturnValue(0);
    const retryAfter = createRequestLimit(2);
    const client = (ip: string) =>
      new Request("https://example.com", {
        headers: { "x-vercel-forwarded-for": ip },
      });
    const first = client("192.0.2.1");
    const second = client("192.0.2.2");

    expect(retryAfter(first)).toBe(0);
    expect(retryAfter(first)).toBe(0);
    expect(retryAfter(first)).toBe(60);
    expect(retryAfter(second)).toBe(0);
    now.mockReturnValue(60_000);
    expect(retryAfter(first)).toBe(0);
  });

  it("uses a configured proxy header only outside Vercel", () => {
    vi.stubEnv("VERCEL", "");
    vi.stubEnv("TRUSTED_CLIENT_IP_HEADER", "x-real-ip");
    const retryAfter = createRequestLimit(1);
    const trusted = new Request("https://example.com", {
      headers: { "x-real-ip": "192.0.2.1" },
    });
    const ordinaryForwarding = new Request("https://example.com", {
      headers: { "x-forwarded-for": "192.0.2.1" },
    });
    expect(retryAfter(trusted)).toBe(0);
    expect(retryAfter(trusted)).toBeGreaterThan(0);
    expect(retryAfter(ordinaryForwarding)).toBe(0);
  });

  it("rejects unsafe photo data URLs at the /api/analyze boundary", async () => {
    const req = new Request("http://localhost/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        visitPurpose: "Medication Review",
        consentConfirmed: true,
        pages: [
          {
            fileId: "d1",
            fileName: "record.pdf",
            category: "Prescription",
            pageNumber: 1,
            text: "Patient: Meera Sen Rx: Amlodipine 5 mg",
            hasSelectableText: true,
          },
        ],
        photos: [
          {
            id: "p1",
            name: "bad.svg",
            category: "Other",
            dataUrl: "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=",
          },
        ],
      }),
    });

    const res = await analyzePost(req);
    expect(res.status).toBe(400);
  });

  it("processes valid clinical records and blocks all-non-medical uploads in /api/analyze", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");

    const validReq = new Request("http://localhost/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        visitPurpose: "Medication Review",
        consentConfirmed: true,
        pages: [
          {
            fileId: "d1",
            fileName: "Discharge_2021.pdf",
            category: "Discharge Summary",
            pageNumber: 1,
            text: "Patient: Rajesh Sharma\nAllergies: Severe Penicillin allergy",
            hasSelectableText: true,
          },
          {
            fileId: "d2",
            fileName: "Admission_2025.pdf",
            category: "Admission Form",
            pageNumber: 1,
            text: "Patient: Rajesh Sharma\nKnown Drug Allergies: No known allergies.",
            hasSelectableText: true,
          },
        ],
        familyTextNote: "Dad had hives after an antibiotic.",
      }),
    });

    const validRes = await analyzePost(validReq);
    expect(validRes.status).toBe(200);
    expect(validRes.headers.get("cache-control")).toBe("no-store");
    const validBody = (await validRes.json()) as { brief: VerifiedBrief };
    expect(validBody.brief.status).toBe("ok");
    expect(validBody.brief.conflicts.length).toBeGreaterThanOrEqual(1);

    const offTopicReq = new Request("http://localhost/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        visitPurpose: "General Consultation",
        consentConfirmed: true,
        pages: [
          {
            fileId: "d3",
            fileName: "Electric_Bill.pdf",
            category: "Other",
            pageNumber: 1,
            text: "Electricity Bill Invoice Receipt GST Amount Due 1200",
            hasSelectableText: true,
          },
        ],
      }),
    });

    const offTopicRes = await analyzePost(offTopicReq);
    expect(offTopicRes.status).toBe(200);
    const offTopicBody = (await offTopicRes.json()) as { brief: VerifiedBrief };
    expect(offTopicBody.brief.status).toBe("all_non_medical");
  });

  it("validates payloads and enforces non-diagnostic guardrails in POST /api/chat", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");

    const invalidRes = await chatPost(
      new Request("http://localhost/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          visitPurpose: "General Consultation",
          messages: [],
        }),
      }),
    );
    expect(invalidRes.status).toBe(400);

    const chatRes = await chatPost(
      new Request("http://localhost/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          visitPurpose: "Pre-Op Intake",
          messages: [
            {
              id: "m1",
              role: "user",
              content: "Do I have diabetes and which medicine should I take?",
            },
          ],
        }),
      }),
    );
    expect(chatRes.status).toBe(200);
    const data = (await chatRes.json()) as {
      reply: string;
      suggestedQuestion: string | null;
    };
    expect(data.reply.toLowerCase()).toContain("can't diagnose");
    expect(data.suggestedQuestion).toBeTruthy();
  });
});
