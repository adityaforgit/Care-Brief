import { AnalyzeRequestSchema } from "@/shared/schemas/carebrief.schema";
import { MAX_ANALYSIS_REQUEST_BYTES } from "@/shared/limits";
import { analyzeMedicalPacket } from "@/infrastructure/composition/container";
import {
  apiJson,
  createRequestLimit,
  rateLimitedResponse,
  readJsonBody,
} from "@/app/api/request";

const getRetryAfter = createRequestLimit(30);

export async function POST(req: Request) {
  const body = await readJsonBody(req, MAX_ANALYSIS_REQUEST_BYTES);
  if ("error" in body) return apiJson({ error: body.error }, body.status);

  const parsedRequest = AnalyzeRequestSchema.safeParse(body.data);
  if (!parsedRequest.success) {
    return apiJson(
      {
        error: "Invalid analysis payload.",
        details: parsedRequest.error.flatten(),
      },
      400,
    );
  }

  const input = parsedRequest.data;
  if (!input.consentConfirmed) {
    return apiJson(
      {
        error:
          "Permission consent is required before analyzing medical records.",
      },
      400,
    );
  }

  const retryAfter = getRetryAfter(req);
  if (retryAfter) return rateLimitedResponse(retryAfter);

  const brief = await analyzeMedicalPacket(input);
  return apiJson({ brief });
}
