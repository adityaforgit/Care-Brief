# CareBrief — Improvement & Verification Log

This file records post-evaluation changes, the target rubric dimension for each pass, and the exact verified build/test results.

---

## Baseline AI Evaluation Result

- **Overall Score:** `93.55 / 100`
- **Breakdown:**
  - Efficiency: `100`
  - Security: `98`
  - Accessibility: `96`
  - Testing: `95`
  - Problem Statement Alignment: `93` *(High Impact)*
  - Code Quality: `86` *(High Impact)*
- **Key Takeaways:** Efficiency, Security, and Accessibility were already strong; the highest-leverage improvements were modularizing large monolithic files (`Code Quality: 86`), adding API/security integration tests (`Testing: 95`), tightening upload & HTTP security (`Security: 98`), and resolving small contrast/ARIA gaps (`Accessibility: 96`).

---

## Log Entry 1 — Verification Accuracy, Transient Retry & Live `/demo` Run

- **Target Areas:** Problem Statement Alignment, Testing, Reliability
- **Changes Made:**
  - Fixed false `"verified"` matches in `verifyQuoteAgainstPages` (`src/backend/verification/engine.ts` → later split into `src/backend/verification/quote-matcher.ts`):
    - Enforced exact `fileId` + `pageNumber` lookup (no fallback to page 1 when citing an out-of-range page).
    - Enforced whole-token matching for numbers, clinical units (`mg`, `mcg`, `ml`, etc.), and negation words (`no`, `not`, `none`, etc.), plus leading-negation rejection.
  - Added 3 regression tests (`5 mg` → `10 mg` / `5 mcg`, `No known drug allergies` → `Known drug allergies`, and page `9` on a 1-page PDF) in `src/__tests__/verification-engine.test.ts`.
  - Added transient `503` / `429` exponential-backoff retry and user-friendly fallback formatting in `src/backend/services/gemini-retry.ts` + `src/__tests__/gemini-retry.test.ts`, wired into `gemini-analyzer.ts` and `gemini-chat.ts`.
  - Added live **Run this sample** flow (`POST /api/analyze`) in `src/frontend/components/DemoCasesView.tsx`, clarified **Gemini** vs. **Rule-based fallback** badge in `BriefReviewView.tsx`, and updated Case B's question to *"Can you confirm the prescribed evening amlodipine strength?"*.
- **Verified Command Output:** `npm test` (`16/16` passed across 3 suites), `npx tsc --noEmit`, `npm run lint`, `npm run build` — all exited `0`.

---

## Log Entry 2 — Code Quality Modularization, Security Hardening & API Tests

- **Target Areas:** Code Quality *(High Impact)*, Security, Testing
- **Changes Made:**
  - **Backend Modularization:** Split `src/backend/verification/engine.ts` into `quote-matcher.ts`, `patient-mismatch.ts`, `fallback-extractor.ts`, and `engine.ts`.
  - **Frontend Modularization:**
    - Extracted shared layout chrome into `src/frontend/components/layout/SiteHeader.tsx` and `SiteFooter.tsx`.
    - Split `LandingPage.tsx` intake into `src/frontend/components/intake/` (`PdfUploadCard.tsx`, `PhotoUploadCard.tsx`, `VoiceNoteCard.tsx`, `VisitSetupSidebar.tsx`, `types.ts`).
    - Split `BriefReviewView.tsx` into `src/frontend/components/review/` (`BlockingAlertCard.tsx`, `SafetyFlagsSection.tsx`, `QuestionsEditorSection.tsx`, `SourceCheckPanel.tsx`, `verification-badges.ts`).
    - Extracted demo fixtures out of `DemoCasesView.tsx` into `src/frontend/data/demo-cases.ts`.
  - **TypeScript & CI:** Enabled `noUnusedLocals`, `noUnusedParameters`, and `noFallthroughCasesInSwitch` in `tsconfig.json`; added `typecheck` and `verify` scripts in `package.json`; added `.github/workflows/ci.yml`.
  - **Security:** Added `%PDF-` magic-byte header checking and base64 image/audio MIME + 8 MB size allowlists in `src/shared/security/file-validation.ts`, wired into `pdf-extractor.ts` and `carebrief.schema.ts`; added HTTP security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`) in `next.config.ts`; added `SECURITY.md` and updated `README.md`.
  - **Testing:** Added `src/__tests__/api-routes.test.ts` (4 tests for `/api/analyze` & `/api/chat`) and `src/__tests__/file-validation.test.ts` (3 tests).
- **Verified Command Output:** `npm run verify` (`eslint` + `tsc --noEmit` + `vitest run` + `next build`) exited `0` (`23/23` tests passing across 5 suites).

---

## Log Entry 3 — Accessibility Polish (WCAG 2.2 AA)

- **Target Areas:** Accessibility (`96` → target `100`)
- **Changes Made:**
  - Added **Skip to main content** link in `SiteHeader.tsx` targeting `#main-content` (`tabIndex={-1}`) on `LandingPage.tsx` and `DemoCasesView.tsx`, and added labeled footer `<nav aria-label="Footer navigation">` in `SiteFooter.tsx`.
  - Added global `:focus-visible` `2px solid #0D4F66` outline styling in `src/app/globals.css`.
  - Upgraded muted/accent text contrast (`#64748B` / `#94A3B8` / `#0891B2` small text → `#475569` / `#334155` / `#0E7490` / `#0D4F66`) across intake, review, demo, and chatbot components.
  - Replaced clickable `<div>` dropzones in `PdfUploadCard.tsx` and `PhotoUploadCard.tsx` with native `<label htmlFor>` file-input containers and `focus-within` rings; added `min-h-[36px]`–`min-h-[44px]` touch targets.
  - Added `<fieldset>` / `<legend>` + `aria-pressed` on Appointment Focus buttons (`VisitSetupSidebar.tsx`), numbered question `aria-label`s (`QuestionsEditorSection.tsx`), WAI-ARIA `tablist` arrow-key navigation + `role="tabpanel"` (`DemoCasesView.tsx`), `aria-live="polite"` announcements (`LandingPage.tsx`, `BriefReviewView.tsx`), and `role="log"` + close-focus restoration (`CareBriefChatbot.tsx`).
- **Verified Command Output:** `npm run verify` (`eslint` + `tsc --noEmit` + `vitest run` + `next build`) exited `0` (`23/23` tests passing across 5 suites).

---

## Log Entry 4 — Hexagonal Architecture Refactor (Ports & Adapters)

- **Target Areas:** Code Quality (`86` → target higher modularity & dependency isolation), Testing (`95` → `100`)
- **Changes Made:**
  - **Domain Layer (`src/domain/policies/`):** Extracted pure, framework-agnostic clinical verification and safety policies into `verification-engine.ts`, `quote-matcher.ts`, `patient-mismatch.ts`, `fallback-extractor.ts`, and `chat-fallback.ts` with zero imports from `application`, `infrastructure`, `frontend`, `next`, `react`, or `@google/genai`.
  - **Application Layer (`src/application/`):** Added outbound ports (`ports/extraction.port.ts`, `ports/chat-assistant.port.ts`) and decoupled use-cases (`use-cases/analyze-medical-packet.ts`, `use-cases/chat-with-assistant.ts`).
  - **Infrastructure Layer (`src/infrastructure/`):** Implemented Gemini outbound adapters (`gemini/gemini-extraction.adapter.ts`, `gemini/gemini-chat.adapter.ts`, `gemini/gemini-retry.ts`) and wired dependencies in the composition root (`composition/container.ts`).
  - **Inbound Adapters & Cleanup:** Updated `src/app/api/analyze/route.ts` and `src/app/api/chat/route.ts` to call `@/infrastructure/composition/container`; removed legacy `src/backend/`; updated links in `README.md` and `SECURITY.md`.
  - **Architecture Boundary Tests:** Added `src/__tests__/architecture-boundaries.test.ts` (6 tests enforcing strict inward dependency rules across `domain`, `application`, `infrastructure`, `frontend`, and `app/api`).
- **Verified Command Output:** `npm run verify` (`eslint` + `tsc --noEmit` + `vitest run` + `next build`) exited `0` (`29/29` tests passing across 6 suites).

---

## Next Evaluation Entry

- *(Pending next AI evaluation run — record updated scores and any follow-up changes here.)*
