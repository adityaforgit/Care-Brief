# CareBrief

**Bring your records. Know what to ask.**

A Gemini-powered bridge that turns messy medical history into structured, source-checked actions for a clinical visit.

**[Try the demo](https://care-brief-seven.vercel.app/demo)** · [Open the app](https://care-brief-seven.vercel.app/) · [How it works](#how-it-works) · [Run locally](#run-locally)

Built by **Aditya Thakur** for **PromptWars × Hoollow 1.0** on Hack2Skill · Societal Benefit track

![The Action now panel showing a penicillin allergy conflict with both source files and an emergency number](docs/action-now.png)

## The problem

A family preparing for a specialist visit may have a discharge PDF, a photo of a handwritten prescription and a memory of a past reaction. The records can disagree, leave fields blank or name one medicine in two ways.

## What CareBrief does

- **Reads mixed records:** PDFs, scanned pages, photos, audio and typed family notes.
- **Flags what needs confirmation:** allergy conflicts, missing allergy information, unreadable doses and possible duplicate ingredients.
- **Shows the evidence:** document findings carry a source reference you can inspect.
- **Leads with action:** an **Action now** panel, questions for the clinician and a one-page A4 brief.

## Try the demo

Open the demo to explore two fictional cases without uploading a document.

| Case                         | What the records say                                                                                                       | What to look for                                                                                                 |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| **A · Allergy Conflict**     | A 2021 discharge summary records a penicillin allergy with hives. A 2025 admission form says “No known allergies.”         | The **Conflict** finding cites both PDFs. The caregiver’s recollection appears separately as a **Family Note**.  |
| **B · Missing & Unreadable** | An intake checklist has blank allergy and medication fields. A prescription names amlodipine, but the strength is smudged. | CareBrief gives the blank fields and unreadable dose separate labels. Each finding has a question for the visit. |

**What counts as verified?** A source check compares an extracted quote with the cited page. A match establishes what the record says. The clinician determines which allergy or medication entry is accurate.

## How it works

1. **Add records.** Upload medical PDFs and optionally attach prescription or medication-label photos. Record a family note, upload audio or type the recollection.
2. **Choose the visit focus.** Select general consultation, specialist follow-up, medication review or pre-op intake. This determines which questions receive priority.
3. **Confirm analysis.** PDF.js extracts page text in the browser and prepares images for scanned pages. After consent, the application submits the selected material for analysis.
4. **Review findings.** Start with **Action now**. Open a citation to compare the extracted quote with the page text or scanned image, then mark the action **Checked against source**. Each action still needs clinician confirmation. Caregiver observations carry the label **Family reported**.
5. **Prepare questions.** Edit a question, add your own or choose which questions to print. **Ask CareBrief** uses the active brief to help draft follow-up questions. Local edits require no additional Gemini call.
6. **Export the brief.** The browser generates a one-page A4 PDF that leads with priority actions and their check status, followed by other findings, selected questions and a source index.

## PromptWars requirements and evidence

| Requirement                                       | CareBrief feature                                                                                                                                                                                                                  | Implementation                                                                                                                                                                    | Test                                                                                                                                                                      |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bridge human intent and a complex system          | Patients choose a visit focus and turn scattered records into questions to bring to a clinician.                                                                                                                                   | [Intake](src/frontend/components/LandingPage.tsx) · [Question ranking](src/domain/policies/verification-engine.ts)                                                                | [Intake and consent](src/__tests__/visit-components.test.tsx) · [Question ranking](src/__tests__/verification-engine.test.ts)                                             |
| Accept messy, unstructured real-world input       | Browser intake accepts PDFs, prepares scanned-page images, and can attach photos and caregiver notes or audio.                                                                                                                     | [PDF extraction](src/frontend/services/pdf-extractor.ts) · [Voice intake](src/frontend/components/intake/VoiceNoteCard.tsx)                                                       | [Mixed packet](src/__tests__/gemini-extraction.test.ts) · [Microphone cancellation](src/__tests__/visit-components.test.tsx)                                              |
| Use Gemini to structure the input                 | The Gemini adapter extracts structured findings from text and attachments in a single request.                                                                                                                                     | [Gemini extraction](src/infrastructure/gemini/gemini-extraction.adapter.ts)                                                                                                       | [Gemini payload and response](src/__tests__/gemini-extraction.test.ts)                                                                                                    |
| Verify the evidence                               | Users can open exact-page quotes, review image evidence, and see conflicts, missing fields, and patient-identity mismatches.                                                                                                       | [Verification engine](src/domain/policies/verification-engine.ts) · [Source panel](src/frontend/components/review/SourceCheckPanel.tsx)                                           | [Verification and patient checks](src/__tests__/verification-engine.test.ts) · [Citation review](e2e/demo.spec.ts)                                                        |
| Produce a useful next action for societal benefit | Users can take the questions and their citations to a clinician in a one-page A4 brief.                                                                                                                                            | [Brief review](src/frontend/components/BriefReviewView.tsx) · [A4 export](src/frontend/services/a4-pdf-generator.tsx)                                                             | [PDF dimensions and contents](src/__tests__/a4-pdf-generator.test.ts) · [Browser download](e2e/demo.spec.ts)                                                              |
| Flag possible duplicate ingredients               | Known products and combination ingredients are compared across records in Gemini and fallback modes. A flag cites the entries and asks a clinician or pharmacist to confirm them.                                                  | [Ingredient rules](src/domain/policies/medication-ingredients.ts) · [Verification engine](src/domain/policies/verification-engine.ts)                                             | [Duplicate ingredients and repeat prescriptions](src/__tests__/duplicate-ingredients.test.ts) · [Fallback prescription formats](src/__tests__/fallback-medicines.test.ts) |
| Prioritize findings that need confirmation        | **Action now** groups possible duplicates, allergy conflicts, missing allergy information and unreadable doses. Reviewers can check each action against its sources, and the PDF leads with the priority actions and check status. | [Action rules](src/frontend/data/review-actions.ts) · [Review panel](src/frontend/components/review/ActionNowPanel.tsx) · [A4 export](src/frontend/services/a4-pdf-generator.tsx) | [Action rules](src/__tests__/review-actions.test.ts) · [Review component](src/__tests__/visit-components.test.tsx) · [Browser review and export](e2e/action-now.spec.ts)  |

## Gemini and source verification

Gemini extracts structured details from text, images and audio. Zod validates the data shape. TypeScript rules then compare patient identifiers, allergy entries and supporting quotes.

```mermaid
flowchart TD
  subgraph Client["Browser Intake (In-Memory)"]
    A["PDFs, photos, audio, and family notes"] --> B["PDF.js text & scan prep + Visit focus"]
    B --> C["Consent & upload validation"]
  end

  subgraph Server["API & AI Extraction (POST /api/analyze)"]
    C --> D{"Gemini key & API ok?"}
    D -->|"Yes"| E["Gemini 3.5 Flash-Lite structured extraction"]
    D -->|"Missing key or API error"| F["Labeled rule-based fallback"]
  end

  subgraph Verify["Deterministic Verification (Domain Rules)"]
    E --> G["Document relevance, patient ID & quote checks"]
    F --> G
    G --> H{"Identity conflict or no clinical PDFs?"}
    H -->|"Blocked"| I["Stop for input review"]
    H -->|"Passed"| J["Duplicate ingredient & missing/unreadable checks"]
  end

  subgraph Review["Clinical Visit Prep & Export"]
    J --> K["Action now panel, questions & Ask CareBrief"]
    K --> L["One-page A4 PDF brief"]
  end

  classDef primary fill:#E6F4F8,stroke:#0D4F66,color:#0F172A,stroke-width:1.5px;
  classDef warn fill:#FEF3C7,stroke:#B45309,color:#0F172A,stroke-width:1.5px;
  classDef stop fill:#FFE4E6,stroke:#BE123C,color:#0F172A,stroke-width:1.5px;
  classDef decision fill:#F8FAFC,stroke:#0E7490,color:#0F172A,stroke-width:1.5px;

  class A,B,C,E,G,J,K,L primary;
  class F warn;
  class I stop;
  class D,H decision;
```

| Check                          | Application behavior                                                                                                                                                                                                                                                                           |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Patient identity               | Conflicting identifiers across clinical PDFs block combined brief generation.                                                                                                                                                                                                                  |
| Document relevance             | Non-medical PDFs are excluded. If all PDFs are non-medical, analysis stops and reports the reason.                                                                                                                                                                                             |
| Quote matching                 | The engine checks for a contiguous quote on the cited page after normalizing formatting differences. Unmatched quotes carry **Source needs checking**.                                                                                                                                         |
| Possible duplicate ingredients | Both Gemini and fallback results check a curated set of products for ingredient overlaps. Identical prescriptions remain separate when the records name different doctors. Review shows the cited entries, and each duplicate action printed on the A4 brief includes its first two citations. |
| Scanned pages                  | Image-derived entries retain a scanned-page label so reviewers can inspect the visual evidence.                                                                                                                                                                                                |
| Missing or unreadable details  | Blank fields remain missing. An illegible dose remains unreadable.                                                                                                                                                                                                                             |
| Gemini availability            | A missing key, quota limit or Gemini error activates a labeled rule-based fallback. Medication matches appear as candidates to confirm with the clinician.                                                                                                                                     |

The duplicate check covers only the listed Indian products (Dolo-650, Crocin Advance, Calpol 500, Calpol 650, Combiflam and Combiflam Plus) and the generic ingredients paracetamol (also called acetaminophen), ibuprofen and caffeine. Unknown brands remain unmapped. [Micro Labs](https://www.microlabsltd.com/therapy/fever-pain-management) · [Crocin India](https://www.crocin.com/crocin-products-for-adult/crocin-advance-tablets/) · [GSK India](https://india-pharma.gsk.com/media/3g4mchgd/calpol-tablets-oral-suspension-and-paediatric-drops.pdf) · [Combiflam product information](https://www.sanofi.com/assets/countries/india/docs/consumer-healthcare/for-healthcare-professionals/products-information/Combiflam-Tablets-API-Nov-2024.pdf) · [Combiflam Plus product information](https://www.sanofi.com/assets/countries/india/docs/consumer-healthcare/for-healthcare-professionals/products-information/combiflam-plus-api-oct-2021.pdf)

## Technology and repository guide

| Component                      | Technology                                                   | Implementation                                                                                                                                                                    |
| ------------------------------ | ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Intake and review              | Next.js App Router, React, TypeScript, Tailwind CSS, Lucide  | [Frontend components](src/frontend/components/)                                                                                                                                   |
| Analysis and chat              | Google Gen AI SDK, Gemini 3.5 Flash-Lite                     | [Application use-cases](src/application/) · [Gemini adapters](src/infrastructure/gemini/)                                                                                         |
| Validation and comparison      | Zod, magic-byte sniffing, and deterministic TypeScript rules | [Schemas](src/shared/schemas/carebrief.schema.ts) · [File validation](src/shared/security/file-validation.ts) · [Verification engine](src/domain/policies/verification-engine.ts) |
| Document processing and export | PDF.js and React PDF Renderer                                | [PDF extraction](src/frontend/services/pdf-extractor.ts) · [A4 generation](src/frontend/services/a4-pdf-generator.tsx)                                                            |
| Quality and security           | Vitest, TypeScript, ESLint, CI, and security headers         | [Test suites](src/__tests__/) · [Security policy](SECURITY.md)                                                                                                                    |

### API routes

| Route                                               | Input and result                                                                                                                                                                         |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`POST /api/analyze`](src/app/api/analyze/route.ts) | Accepts consent, visit focus, extracted pages and optional photos, audio or notes. Returns the brief, analysis mode and status such as `ok`, `all_non_medical` or `patient_id_mismatch`. |
| [`POST /api/chat`](src/app/api/chat/route.ts)       | Accepts messages, visit focus and optional brief context. Returns a reply, processing mode and an optional question to add to the brief.                                                 |

## Run locally

Use Node.js 22 and npm.

```bash
git clone https://github.com/adityaforgit/Care-Brief.git
cd Care-Brief
npm ci
npm run dev
```

Open [the local demo](http://localhost:3000/demo). To enable live extraction, add your key to `.env.local` in the project root and restart the development server.

```dotenv
GEMINI_API_KEY=your_google_ai_studio_key
```

For Vercel, set the same variable in the project's environment settings and redeploy. Keep the key server-side and exclude `.env.local` from commits.

## Testing and accessibility

Vitest covers source and patient checks, both API routes, request and attachment limits, Gemini audio handling, fallback behavior, component interactions, and the exported PDF’s page size and content. The coverage command enforces separate thresholds for the app overall and for server and shared logic.

```bash
npm run verify   # formatting, lint, type check, coverage, and production build
npx playwright install chromium
npm run test:e2e # runs the demo against the production build from verify
```

The intake supports written notes as an alternative to audio. The intro respects reduced-motion preferences. Findings include text labels that explain the issue alongside its visual styling.

## Limitations

- The duplicate check covers only the small product list above.
- The fallback does not interpret photos or audio. Those need Gemini.
- A matched quote shows what a record says, not that it is medically correct.
- Rate limits are counted separately on each server instance.

## Privacy and clinical scope

Use fictional records when evaluating the public demo. Live analysis sends the submitted content to Google Gemini after consent. CareBrief prepares questions for a visit. Diagnosis, prescribing and decisions about a medication or allergy belong to the treating clinician.
