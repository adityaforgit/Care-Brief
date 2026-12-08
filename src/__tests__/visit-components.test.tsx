// @vitest-environment jsdom

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { createAnalyzeMedicalPacketUseCase } from "@/application/use-cases/analyze-medical-packet";
import BriefReviewView from "@/frontend/components/BriefReviewView";
import CareBriefChatbot from "@/frontend/components/CareBriefChatbot";
import DemoCasesView from "@/frontend/components/DemoCasesView";
import LandingPage from "@/frontend/components/LandingPage";
import VoiceNoteCard from "@/frontend/components/intake/VoiceNoteCard";
import { DEMO_CASES } from "@/frontend/data/demo-cases";
import { extractPagesFromPdf } from "@/frontend/services/pdf-extractor";
import { buildChatBriefContext } from "@/shared/schemas/carebrief.schema";
import { medicationPages } from "./fixtures/medication-pages";

vi.mock("@/frontend/services/pdf-extractor", () => ({
  extractPagesFromPdf: vi.fn(),
  blobToDataUrl: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function makeFallbackBrief() {
  return createAnalyzeMedicalPacketUseCase({ extractionPort: null })({
    pages: DEMO_CASES.A.samplePages,
    visitPurpose: DEMO_CASES.A.visitFocus,
    familyTextNote: DEMO_CASES.A.familyNote,
    consentConfirmed: true,
    photos: [],
  });
}

it("labels fallback medications as candidates while letting the user inspect the quote", async () => {
  const brief = await makeFallbackBrief();
  expect(brief.medications[0].status).toBe("rule_based_candidate");
  expect(buildChatBriefContext(brief).medications).toEqual([]);

  render(
    <BriefReviewView
      brief={brief}
      onBack={vi.fn()}
      onReset={vi.fn()}
      onBriefChange={vi.fn()}
    />,
  );
  const candidate = screen.getByRole("button", {
    name: /Rule-based candidate.*Confirm with clinician/,
  });
  expect(candidate.textContent).not.toContain("Source verified");
  fireEvent.click(candidate);
  const sourcePanel = screen.getByRole("complementary", {
    name: "Side-by-side source verification",
  });
  expect(within(sourcePanel).getByText("Cited Quote")).toBeTruthy();
  expect(within(sourcePanel).getByText("Quote matches page")).toBeTruthy();
  expect(
    within(sourcePanel).getAllByText(/Atorvastatin 20 mg/).length,
  ).toBeGreaterThan(0);
});

it("requires consent and reviews an analyzed PDF through intake", async () => {
  const brief = await makeFallbackBrief();
  vi.mocked(extractPagesFromPdf).mockResolvedValue(DEMO_CASES.A.samplePages);
  const fetchPacket = vi
    .fn()
    .mockResolvedValue({ ok: true, json: async () => ({ brief }) });
  vi.stubGlobal("fetch", fetchPacket);
  render(<LandingPage />);

  const prepare = screen.getByRole<HTMLButtonElement>("button", {
    name: "Prepare Visit Brief",
  });
  expect(prepare.disabled).toBe(true);
  const upload = screen.getByLabelText(/Drag and drop medical PDFs/);
  fireEvent.change(upload, {
    target: {
      files: [new File(["demo"], "record.pdf", { type: "application/pdf" })],
    },
  });
  expect(prepare.disabled).toBe(true);
  fireEvent.click(
    screen.getByRole("checkbox", { name: /I confirm these records/ }),
  );
  expect(prepare.disabled).toBe(false);
  fireEvent.click(prepare);

  expect(
    await screen.findByRole("heading", { name: "Visit Brief Review" }),
  ).toBeTruthy();
  expect(fetchPacket).toHaveBeenCalledOnce();
  expect(JSON.parse(fetchPacket.mock.calls[0][1].body).consentConfirmed).toBe(
    true,
  );
});

it("opens both medication citations and shows the confirmation question", async () => {
  const brief = await createAnalyzeMedicalPacketUseCase({
    extractionPort: null,
  })({
    pages: medicationPages("Rx: Combiflam", "Rx: Ibuprofen 200 mg"),
    photos: [],
    familyTextNote: "",
    consentConfirmed: true,
    visitPurpose: "Medication Review",
  });
  render(
    <BriefReviewView
      brief={brief}
      onBriefChange={vi.fn()}
      onBack={vi.fn()}
      onReset={vi.fn()}
    />,
  );

  expect(
    screen.getByRole("heading", { name: "Possible duplicate · ibuprofen" }),
  ).toBeTruthy();
  expect(
    screen.getByText(/Can my clinician or pharmacist confirm/),
  ).toBeTruthy();
  const sources = screen.getByRole("list", { name: "Medication citations" });
  const sourcePanel = screen.getByRole("complementary", {
    name: "Side-by-side source verification",
  });

  fireEvent.click(
    within(sources).getByRole("button", {
      name: "Combiflam · Prescription-1.pdf p.1",
    }),
  );
  expect(within(sourcePanel).getByText("“Rx: Combiflam”")).toBeTruthy();
  fireEvent.click(
    within(sources).getByRole("button", {
      name: "Ibuprofen · Prescription-2.pdf p.1",
    }),
  );
  expect(within(sourcePanel).getByText("“Rx: Ibuprofen 200 mg”")).toBeTruthy();
});

it("keeps clinician confirmation visible after marking an action checked against its source", async () => {
  const brief = await makeFallbackBrief();
  render(
    <BriefReviewView
      brief={brief}
      onBriefChange={vi.fn()}
      onBack={vi.fn()}
      onReset={vi.fn()}
    />,
  );

  const actions = within(screen.getByRole("region", { name: "Action now" }));
  expect(screen.getAllByRole("heading", { level: 2 })[0].textContent).toBe(
    "Action now",
  );
  expect(actions.getByText("High priority")).toBeTruthy();
  expect(
    actions.getByText(/Severe symptoms right now\? Call 112 or 108/),
  ).toBeTruthy();
  const checkbox = actions.getByRole<HTMLInputElement>("checkbox", {
    name: /Checked against source for Penicillin Allergy Conflict/,
  });
  expect(checkbox.checked).toBe(false);
  fireEvent.click(checkbox);
  expect(checkbox.checked).toBe(true);
  expect(actions.getByText("Needs clinician confirmation")).toBeTruthy();
  expect(
    screen.getAllByRole("heading", { name: "Penicillin Allergy Conflict" }),
  ).toHaveLength(1);
  fireEvent.click(checkbox);
  expect(checkbox.checked).toBe(false);
});

it("returns focus to the chat launcher after Escape", () => {
  vi.stubGlobal("matchMedia", vi.fn().mockReturnValue({ matches: true }));
  render(<CareBriefChatbot visitPurpose="General Consultation" />);
  const launcher = screen.getByRole("button", { name: "Ask CareBrief" });
  fireEvent.click(launcher);
  expect(document.activeElement).toBe(
    screen.getByRole("textbox", { name: "Message CareBrief Assistant" }),
  );
  fireEvent.keyDown(window, { key: "Escape" });
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(document.activeElement).toBe(launcher);
});

it("switches demos by keyboard and returns to the selected case after review", async () => {
  const brief = await makeFallbackBrief();
  const analyze = vi
    .fn()
    .mockResolvedValue({ ok: true, json: async () => ({ brief }) });
  vi.stubGlobal("fetch", analyze);
  render(<DemoCasesView />);
  const firstCase = screen.getByRole("tab", { name: /Case A/ });
  const secondCase = screen.getByRole("tab", { name: /Case B/ });
  firstCase.focus();
  fireEvent.keyDown(firstCase, { key: "ArrowRight" });
  expect(document.activeElement).toBe(secondCase);
  expect(secondCase.getAttribute("aria-selected")).toBe("true");
  fireEvent.click(screen.getByRole("button", { name: "Run this sample" }));

  expect(
    await screen.findByRole("heading", { name: "Visit Brief Review" }),
  ).toBeTruthy();
  const input = JSON.parse(analyze.mock.calls[0][1].body);
  expect(input.pages[0].fileId).toBe(DEMO_CASES.B.samplePages[0].fileId);
  fireEvent.click(screen.getByRole("button", { name: "Back to Demo Cases" }));
  expect(
    screen.getByRole("tab", { name: /Case B/ }).getAttribute("aria-selected"),
  ).toBe("true");
});

it("adds a suggested question once and clears the conversation", async () => {
  vi.stubGlobal("matchMedia", vi.fn().mockReturnValue({ matches: true }));
  Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
    configurable: true,
    value: vi.fn(),
  });
  const ask = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({
      reply: "Discuss the discharge summary first.",
      suggestedQuestion: "Which record should we review first?",
      mode: "fallback",
    }),
  });
  vi.stubGlobal("fetch", ask);
  const added = vi.fn();
  const brief = await makeFallbackBrief();
  render(
    <CareBriefChatbot
      visitPurpose={brief.visitPurpose}
      brief={brief}
      onAddQuestion={added}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Ask CareBrief" }));
  const input = screen.getByRole("textbox", {
    name: "Message CareBrief Assistant",
  });
  fireEvent.change(input, { target: { value: "What should we review?" } });
  fireEvent.submit(input.closest("form")!);
  const addButton = await screen.findByRole("button", {
    name: "Add to brief questions",
  });
  fireEvent.click(addButton);
  expect(added).toHaveBeenCalledExactlyOnceWith(
    "Which record should we review first?",
  );
  expect(
    screen.getByRole<HTMLButtonElement>("button", { name: "Added to brief" })
      .disabled,
  ).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Clear chat history" }));
  expect(screen.queryByText("Discuss the discharge summary first.")).toBeNull();
});

it("stops the microphone stream if permission resolves after cancellation", async () => {
  const stop = vi.fn();
  let grantPermission!: (stream: unknown) => void;
  const getUserMedia = vi.fn(
    () =>
      new Promise((resolve) => {
        grantPermission = resolve;
      }),
  );
  vi.stubGlobal("navigator", { mediaDevices: { getUserMedia } });
  vi.stubGlobal("MediaRecorder", vi.fn());
  const onRecordingActivityChange = vi.fn();
  const onSetVoiceNote = vi.fn();

  render(
    <VoiceNoteCard
      voiceNote={null}
      familyTextNote=""
      onFamilyTextChange={vi.fn()}
      onSetVoiceNote={onSetVoiceNote}
      onRecordingActivityChange={onRecordingActivityChange}
      disabled={false}
      registerUrl={vi.fn()}
      revokeUrl={vi.fn()}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Record voice note" }));
  expect(screen.getByRole("status").textContent).toContain(
    "Waiting for microphone permission",
  );
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  grantPermission({ getTracks: () => [{ stop }] });

  await waitFor(() => expect(stop).toHaveBeenCalledOnce());
  expect(onRecordingActivityChange.mock.calls).toEqual([[true], [false]]);
  expect(onSetVoiceNote).not.toHaveBeenCalled();
});
