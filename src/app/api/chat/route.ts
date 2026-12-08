import { ChatRequestSchema } from "@/shared/schemas/carebrief.schema";
import { MAX_CHAT_REQUEST_BYTES } from "@/shared/limits";
import { generateChatReply } from "@/infrastructure/composition/container";
import {
  apiJson,
  createRequestLimit,
  rateLimitedResponse,
  readJsonBody,
} from "@/app/api/request";

const getRetryAfter = createRequestLimit(90);

export async function POST(req: Request) {
  const body = await readJsonBody(req, MAX_CHAT_REQUEST_BYTES);
  if ("error" in body) return apiJson({ error: body.error }, body.status);

  const parsed = ChatRequestSchema.safeParse(body.data);
  if (!parsed.success) {
    return apiJson(
      {
        error: "Invalid chat payload.",
        details: parsed.error.flatten(),
      },
      400,
    );
  }

  const retryAfter = getRetryAfter(req);
  if (retryAfter) return rateLimitedResponse(retryAfter);

  return apiJson(await generateChatReply(parsed.data));
}
