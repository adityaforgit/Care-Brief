import type { QuoteVerificationStatus } from "@/shared/schemas/carebrief.schema";

export function getVerificationBadge(status: QuoteVerificationStatus): {
  label: string;
  classes: string;
} {
  switch (status) {
    case "verified":
      return {
        label: "Quote matches page",
        classes: "border-teal-200 bg-teal-50 text-[#0D4F66]",
      };
    case "image_derived":
      return {
        label: "Scanned / image page",
        classes: "border-[#B8DCE6] bg-[#E6F4F8] text-[#0D4F66]",
      };
    case "family_reported":
      return {
        label: "Family reported",
        classes: "border-[#B8DCE6] bg-[#E0F2FE] text-[#0D4F66]",
      };
    case "source_needs_checking":
      return {
        label: "Source needs checking",
        classes: "border-amber-300 bg-amber-50 text-amber-900",
      };
  }
}
