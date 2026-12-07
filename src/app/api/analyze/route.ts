import { NextResponse } from "next/server";
import { AnalyzeRequestSchema } from "@/shared/schemas/carebrief.schema";
import { analyzeMedicalPacket } from "@/backend/services/gemini-analyzer";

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

  const parsedRequest = AnalyzeRequestSchema.safeParse(body);
  if (!parsedRequest.success) {
    return NextResponse.json(
      {
        error: "Invalid analysis payload.",
        details: parsedRequest.error.flatten(),
      },
      { status: 400 },
    );
  }

  const input = parsedRequest.data;
  if (!input.consentConfirmed) {
    return NextResponse.json(
      { error: "Permission consent is required before analyzing medical records." },
      { status: 400 },
    );
  }

  const brief = await analyzeMedicalPacket(input);
  return NextResponse.json({ brief });
}
