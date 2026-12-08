# Security & Privacy Policy

## Data Handling & API Key Isolation

- **Server-Side Secrets:** `GEMINI_API_KEY` is read exclusively in the server-side composition root (`src/infrastructure/composition/container.ts`) for outbound Gemini adapters (`src/infrastructure/gemini/`). It is never exposed to browser bundles or client components.
- **Zero-Database Architecture:** Uploaded PDFs, photos, voice recordings, and generated briefs stay in-memory for the active session and are not written to persistent server storage.
- **Explicit Consent Gate:** `/api/analyze` requires permission before running extraction. Intake explains that Google Gemini may receive submitted content. The assistant discloses that it may send messages and relevant brief details to Gemini.
- **Private Responses:** Both API routes return `Cache-Control: no-store`. Provider errors are converted to generic fallback messages before reaching the browser.

## Upload & Payload Validation

- **Magic-Byte PDF Verification:** `hasPdfMagicBytes` checks for the `%PDF-` file header before passing uploaded buffers to `pdfjs-dist`.
- **Request Limits:** Analysis accepts up to 4 MiB of JSON, 60 PDF pages, and 10 photos per request. Chat accepts up to 256 KiB of JSON. Both routes enforce byte limits as they read the body.
- **Attachment Validation:** Image and audio data URLs are checked against MIME and base64 format rules. Browser PDF uploads are limited to 25 MiB each and checked for a PDF signature.
- **Rate Limits:** Each running instance budgets 30 validated analysis requests and 90 validated chat requests per minute per client IP address. On Vercel, the limiter uses `x-vercel-forwarded-for`. For self-hosting, set `TRUSTED_CLIENT_IP_HEADER` to a header that your reverse proxy overwrites with a single client IP, and restrict app traffic to that proxy. Requests without a trusted client address have no app-level rate limit. Clients behind the same public IP share that address's quota, and instances maintain their own counters.

## Clinical Safety Guardrails

- **Non-Diagnostic Output:** CareBrief never diagnoses conditions or prescribes medications.
- **Deterministic Post-Processing:** Quotes are checked against the cited page text. Image evidence is labeled for visual review, family notes retain their provenance, and conflicting patient identifiers block combined brief generation.

## HTTP Security Headers

Configured in `next.config.ts`:

- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Content-Security-Policy: object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'`
- `Permissions-Policy: camera=(), geolocation=(), microphone=(self)`
