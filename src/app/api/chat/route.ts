import { NextResponse } from "next/server";
import { ChatRequestSchema } from "@/shared/schemas/carebrief.schema";
import { generateChatReply } from "@/backend/services/gemini-chat";

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 },
    );
  }

  const parsed = ChatRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid chat payload.",
        details: parsed.error.flatten(),
      },
      { status: 400 },
    );
  }

  const result = await generateChatReply(parsed.data);
  return NextResponse.json(result);
}
