import type {
  AnalyzeRequest,
  RawGeminiExtraction,
} from "@/shared/schemas/carebrief.schema";

export interface ExtractionPort {
  extract(input: AnalyzeRequest): Promise<RawGeminiExtraction>;
}
