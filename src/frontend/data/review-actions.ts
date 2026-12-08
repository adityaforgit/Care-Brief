import type {
  VerifiedBrief,
  VerifiedSourceRef,
} from "@/shared/schemas/carebrief.schema";

export const EMERGENCY_MESSAGE = "Severe symptoms right now? Call 112 or 108.";
export const CLINICIAN_CONFIRMATION = "Needs clinician confirmation";

type ActionKind =
  | "allergy-conflict"
  | "possible-duplicate"
  | "unreadable-dose"
  | "missing-allergy";

export interface ReviewAction {
  id: string;
  kind: ActionKind;
  priority: "High" | "Review";
  label?: string;
  title: string;
  question: string;
  citations: Array<{ source: VerifiedSourceRef; name?: string }>;
}

const ALLERGY = /\ballerg(?:y|ies|ic)\b/i;
const MEDICATION_STRENGTH = /\b(?:doses?|dosages?|strengths?)\b/i;

export function buildReviewActions(brief: VerifiedBrief) {
  const actions = new Map<string, ReviewAction>();

  function add(action: Omit<ReviewAction, "id">, identity?: string) {
    const id = JSON.stringify([
      action.kind,
      identity,
      action.citations
        .map(({ source }) =>
          JSON.stringify([
            source.fileId,
            source.pageNumber,
            source.quote.trim().replace(/\s+/g, " ").toLowerCase(),
          ]),
        )
        .sort(),
    ]);
    if (!actions.has(id)) actions.set(id, { ...action, id });
  }

  for (const duplicate of brief.possibleDuplicates ?? []) {
    add(
      {
        kind: "possible-duplicate",
        priority: "High",
        label: "Possible duplicate",
        title: duplicate.ingredient,
        question: duplicate.question,
        citations: duplicate.entries,
      },
      duplicate.ingredient,
    );
  }

  const conflicts = brief.conflicts.filter((conflict) => {
    if (!ALLERGY.test(`${conflict.topic} ${conflict.summary}`)) return true;
    add({
      kind: "allergy-conflict",
      priority: "High",
      title: conflict.topic,
      question: "Can you help reconcile the conflicting allergy records?",
      citations: [{ source: conflict.sourceA }, { source: conflict.sourceB }],
    });
    return false;
  });

  function addUnreadableDose(title: string, source: VerifiedSourceRef) {
    add({
      kind: "unreadable-dose",
      priority: "High",
      label: "Unreadable dose",
      title,
      question: "Can you confirm what dose the original prescription lists?",
      citations: [{ source }],
    });
  }

  const unreadableItems = brief.unreadableItems.filter((item) => {
    if (!MEDICATION_STRENGTH.test(`${item.item} ${item.reason}`)) return true;
    addUnreadableDose(item.item, item.source);
    return false;
  });
  for (const medication of brief.medications) {
    if (medication.status === "unreadable_dose")
      addUnreadableDose(medication.name, medication.source);
  }

  function addMissingAllergy(title: string, source: VerifiedSourceRef) {
    add({
      kind: "missing-allergy",
      priority: "Review",
      label: "Information missing",
      title,
      question: "Can we confirm and record the allergy information?",
      citations: [{ source }],
    });
  }

  const missingFields = brief.missingFields.filter((field) => {
    if (!ALLERGY.test(field.field)) return true;
    addMissingAllergy(field.field, field.source);
    return false;
  });
  for (const allergy of brief.allergies) {
    if (allergy.status === "information_missing")
      addMissingAllergy(allergy.substance, allergy.source);
  }

  return {
    actions: [...actions.values()],
    remainingFlags: { conflicts, unreadableItems, missingFields },
  };
}
