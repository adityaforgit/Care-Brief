import type { ExtractedPage } from "@/shared/schemas/carebrief.schema";

export function medicationPages(...records: string[]): ExtractedPage[] {
  return records.map((record, index) => ({
    fileId: `prescription-${index + 1}`,
    fileName: `Prescription-${index + 1}.pdf`,
    category: "Prescription",
    pageNumber: 1,
    hasSelectableText: true,
    text: `Patient: Rajesh Sharma\nMRN: MRN-DEMO-104\n${record}`,
  }));
}
