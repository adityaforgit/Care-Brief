import {
  buildReviewActions,
  CLINICIAN_CONFIRMATION,
  EMERGENCY_MESSAGE,
} from "@/frontend/data/review-actions";
import { MAX_A4_QUESTIONS } from "@/shared/limits";
import type {
  VerifiedBrief,
  VerifiedSourceRef,
} from "@/shared/schemas/carebrief.schema";

const MAX_PDF_MEDICATIONS = 6;
const MAX_PDF_ALERTS = 6;
const A4_HEIGHT_POINTS = 841.89;
const SINGLE_LINE = { maxLines: 1, textOverflow: "ellipsis" } as const;
const TWO_LINES = { maxLines: 2, textOverflow: "ellipsis" } as const;

function truncate(text: string, maxLen: number): string {
  const line = text.replace(/\s+/g, " ").trim();
  if (line.length <= maxLen) return line;
  return `${line.slice(0, maxLen - 1).trimEnd()}…`;
}

function verificationTag(status: string): string {
  switch (status) {
    case "verified":
      return "Verified";
    case "image_derived":
      return "Scanned page";
    case "family_reported":
      return "Family reported";
    default:
      return "Source needs checking";
  }
}

function citation(source: VerifiedSourceRef, filenameLength = 42): string {
  return `${truncate(source.fileName, filenameLength)} p.${source.pageNumber}`;
}

/**
 * Generates a strict 1-page A4 CareBrief PDF Blob client-side using @react-pdf/renderer.
 */
export async function generateVisitBriefPdfBlob(
  brief: VerifiedBrief,
  checkedActionIds: ReadonlySet<string> = new Set(),
): Promise<Blob> {
  const { Document, Page, StyleSheet, Text, View, pdf } =
    await import("@react-pdf/renderer");

  const styles = StyleSheet.create({
    page: {
      minHeight: A4_HEIGHT_POINTS,
      maxHeight: A4_HEIGHT_POINTS,
      paddingTop: 26,
      paddingBottom: 24,
      paddingHorizontal: 28,
      fontSize: 9,
      fontFamily: "Helvetica",
      color: "#0F172A",
      backgroundColor: "#FFFFFF",
    },
    header: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "flex-start",
      borderBottomWidth: 1.5,
      borderBottomColor: "#0D4F66",
      paddingBottom: 8,
      marginBottom: 10,
    },
    brandTitle: {
      fontSize: 16,
      fontFamily: "Helvetica-Bold",
      color: "#0D4F66",
    },
    brandSub: {
      fontSize: 8,
      color: "#475569",
      marginTop: 2,
    },
    headerRight: {
      alignItems: "flex-end",
      maxWidth: 190,
    },
    focusPill: {
      backgroundColor: "#E6F4F8",
      color: "#0D4F66",
      fontSize: 8,
      fontFamily: "Helvetica-Bold",
      paddingHorizontal: 7,
      paddingVertical: 3,
      borderRadius: 4,
    },
    metaLine: {
      ...TWO_LINES,
      fontSize: 7.5,
      color: "#64748B",
      marginTop: 3,
    },
    noticeStrip: {
      backgroundColor: "#F4F6F8",
      borderLeftWidth: 3,
      borderLeftColor: "#0891B2",
      paddingHorizontal: 8,
      paddingVertical: 5,
      marginBottom: 9,
      fontSize: 7.5,
      color: "#334155",
    },
    section: {
      marginBottom: 9,
    },
    sectionTitle: {
      fontSize: 9.5,
      fontFamily: "Helvetica-Bold",
      color: "#0D4F66",
      textTransform: "uppercase",
      letterSpacing: 0.4,
      marginBottom: 4,
    },
    emergencyNote: {
      fontSize: 8,
      fontFamily: "Helvetica-Bold",
      color: "#9F1239",
      marginBottom: 5,
    },
    alertGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 5,
    },
    alertCard: {
      width: "49%",
      backgroundColor: "#FFF7ED",
      borderWidth: 0.75,
      borderColor: "#FDBA74",
      borderRadius: 4,
      padding: 4.5,
    },
    conflictCard: {
      backgroundColor: "#FEF2F2",
      borderColor: "#FCA5A5",
    },
    cardTitle: {
      ...SINGLE_LINE,
      fontSize: 8.5,
      fontFamily: "Helvetica-Bold",
      color: "#0F172A",
    },
    cardBody: {
      ...TWO_LINES,
      fontSize: 8,
      color: "#334155",
      marginTop: 1.5,
      lineHeight: 1.3,
    },
    citation: {
      ...SINGLE_LINE,
      fontSize: 7,
      color: "#64748B",
      marginTop: 2,
    },
    questionRow: {
      borderBottomWidth: 0.5,
      borderBottomColor: "#E2E8F0",
      paddingVertical: 2.5,
    },
    questionText: {
      ...TWO_LINES,
      fontSize: 8.8,
      fontFamily: "Helvetica-Bold",
      color: "#0F172A",
      lineHeight: 1.3,
    },
    twoCol: {
      flexDirection: "row",
      gap: 10,
      marginBottom: 9,
    },
    colHalf: {
      flex: 1,
      borderWidth: 0.75,
      borderColor: "#CBD5E1",
      borderRadius: 4,
      padding: 7,
    },
    itemRow: {
      marginBottom: 2,
    },
    familyBox: {
      backgroundColor: "#F0F9FF",
      borderWidth: 0.75,
      borderColor: "#BAE6FD",
      borderRadius: 4,
      padding: 7,
      marginBottom: 8,
    },
    footer: {
      position: "absolute",
      bottom: 18,
      left: 28,
      right: 28,
      borderTopWidth: 0.75,
      borderTopColor: "#CBD5E1",
      paddingTop: 5,
      flexDirection: "row",
      justifyContent: "space-between",
      fontSize: 7,
      color: "#64748B",
    },
  });

  const requestedQuestions = brief.questions.filter(
    (q) => q.selected && q.question.trim(),
  );
  const selectedQuestions = requestedQuestions.slice(0, MAX_A4_QUESTIONS);
  const { actions, remainingFlags } = buildReviewActions(brief);
  const visibleActions = actions.slice(0, MAX_PDF_ALERTS);

  const alerts: Array<{
    kind: "conflict" | "missing" | "unreadable";
    title: string;
    detail: string;
    citations: string[];
  }> = [];

  remainingFlags.conflicts.forEach((c) => {
    alerts.push({
      kind: "conflict",
      title: `CONFLICT: ${truncate(c.topic, 90)}`,
      detail: truncate(c.summary, 145),
      citations: [citation(c.sourceA), citation(c.sourceB)],
    });
  });

  remainingFlags.missingFields.forEach((m) => {
    alerts.push({
      kind: "missing",
      title: `${m.label.toUpperCase()}: ${truncate(m.field, 75)}`,
      detail: truncate(m.context, 130),
      citations: [
        `${citation(m.source, 32)} (${verificationTag(m.source.verificationStatus)})`,
      ],
    });
  });

  remainingFlags.unreadableItems.forEach((u) => {
    alerts.push({
      kind: "unreadable",
      title: `${u.label.toUpperCase()}: ${truncate(u.item, 75)}`,
      detail: truncate(u.reason, 130),
      citations: [
        `${citation(u.source, 32)} (${verificationTag(u.source.verificationStatus)})`,
      ],
    });
  });

  // Keep both sections within the same three-row budget, even when a section has an odd number of cards.
  const actionSlots = visibleActions.length + (visibleActions.length % 2);
  const visibleAlerts = alerts.slice(0, MAX_PDF_ALERTS - actionSlots);
  const visibleMeds = brief.medications.slice(0, MAX_PDF_MEDICATIONS);
  const dateStr = new Date(brief.generatedAt).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  const doc = (
    <Document title={`CareBrief - ${brief.visitPurpose}`}>
      <Page size="A4" style={styles.page} wrap={false}>
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.brandTitle}>CareBrief — Pre-Visit Summary</Text>
            <Text style={styles.brandSub}>
              Bring your records. Know what to ask. · Non-diagnostic visit aid
            </Text>
          </View>
          <View style={styles.headerRight}>
            <Text style={styles.focusPill}>{brief.visitPurpose}</Text>
            <Text style={styles.metaLine}>
              Patient:{" "}
              {truncate(
                [brief.patientSummary.name, brief.patientSummary.identifier]
                  .filter(Boolean)
                  .join(" · ") || "See attached records",
                85,
              )}{" "}
              · {dateStr}
            </Text>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Action now</Text>
          <Text style={styles.emergencyNote}>{EMERGENCY_MESSAGE} (India)</Text>
          {visibleActions.length > 0 && (
            <View style={styles.alertGrid}>
              {visibleActions.map((action) => (
                <View key={action.id} style={styles.alertCard}>
                  <Text style={styles.cardTitle}>
                    {action.label ? `${action.label.toUpperCase()}: ` : ""}
                    {truncate(action.title, 85)}
                  </Text>
                  <Text style={styles.citation}>
                    {action.priority} priority · {CLINICIAN_CONFIRMATION} ·{" "}
                    {checkedActionIds.has(action.id)
                      ? "Checked against source"
                      : "Source check pending"}
                  </Text>
                  <Text style={styles.cardBody}>{action.question}</Text>
                  {action.citations
                    .slice(0, 2)
                    .map(({ name, source }, index) => (
                      <Text key={index} style={styles.citation}>
                        Source: {name ? `${truncate(name, 19)} · ` : ""}
                        {citation(source, name ? 26 : 42)}
                      </Text>
                    ))}
                </View>
              ))}
            </View>
          )}
        </View>

        {brief.excludedDocuments.length > 0 && (
          <View style={styles.noticeStrip}>
            <Text style={SINGLE_LINE}>
              Excluded non-medical file(s):{" "}
              {truncate(
                brief.excludedDocuments.map((d) => d.fileName).join(", "),
                105,
              )}
            </Text>
          </View>
        )}

        {/* Safety Alerts, Conflicts & Missing/Unreadable */}
        {visibleAlerts.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>
              Safety Flags &amp; Items Needing Clarification
            </Text>
            <View style={styles.alertGrid}>
              {visibleAlerts.map((item, idx) => (
                <View
                  key={`${item.title}-${idx}`}
                  style={
                    item.kind === "conflict"
                      ? [styles.alertCard, styles.conflictCard]
                      : styles.alertCard
                  }
                >
                  <Text style={styles.cardTitle}>{item.title}</Text>
                  <Text style={styles.cardBody}>{item.detail}</Text>
                  {item.citations.map((source, index) => (
                    <Text key={index} style={styles.citation}>
                      Source: {source}
                    </Text>
                  ))}
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Questions to Ask Clinician */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>
            Priority Questions for Clinician ({brief.visitPurpose})
          </Text>
          {selectedQuestions.length === 0 ? (
            <Text style={styles.cardBody}>
              No questions selected in review.
            </Text>
          ) : (
            selectedQuestions.map((q, idx) => (
              <View key={q.id} style={styles.questionRow}>
                <Text style={styles.questionText}>
                  {idx + 1}. {truncate(q.question, 155)}
                </Text>
                <Text style={styles.citation}>
                  Source: {citation(q.source)} [
                  {verificationTag(q.source.verificationStatus)}]
                </Text>
              </View>
            ))
          )}
        </View>

        {/* Allergies & Medications Split */}
        <View style={styles.twoCol}>
          <View style={styles.colHalf}>
            <Text style={styles.sectionTitle}>Allergy Status</Text>
            {brief.allergies.length === 0 ? (
              <Text style={styles.cardBody}>
                Information missing — not documented in supplied records.
              </Text>
            ) : (
              brief.allergies.slice(0, 4).map((a, idx) => (
                <View key={`${a.substance}-${idx}`} style={styles.itemRow}>
                  <Text style={styles.cardTitle}>
                    {truncate(a.displayLabel, 46)}
                  </Text>
                  <Text style={styles.citation}>
                    {citation(a.source, 30)} ·{" "}
                    {verificationTag(a.source.verificationStatus)}
                  </Text>
                </View>
              ))
            )}
          </View>

          <View style={styles.colHalf}>
            <Text style={styles.sectionTitle}>Medications Noted</Text>
            {visibleMeds.length === 0 ? (
              <Text style={styles.cardBody}>
                No structured medication lines extracted.
              </Text>
            ) : (
              visibleMeds.map((m, idx) => (
                <View key={`${m.name}-${idx}`} style={styles.itemRow}>
                  <Text style={styles.cardTitle}>
                    {truncate(m.name, 25)} — {truncate(m.dose, 15)} (
                    {truncate(m.frequency, 23)})
                  </Text>
                  <Text style={styles.citation}>
                    {citation(
                      m.source,
                      m.status === "rule_based_candidate" ? 23 : 30,
                    )}{" "}
                    ·{" "}
                    {m.status === "rule_based_candidate"
                      ? "Rule-based candidate"
                      : verificationTag(m.source.verificationStatus)}
                  </Text>
                </View>
              ))
            )}
          </View>
        </View>

        {/* Family Reported Context */}
        {(brief.familyReported.textNote ||
          brief.familyReported.voiceSummary ||
          brief.familyReported.items.length > 0) && (
          <View style={styles.familyBox}>
            <Text style={styles.sectionTitle}>
              Caregiver Context (Family Reported)
            </Text>
            {brief.familyReported.textNote && (
              <Text style={styles.cardBody}>
                Note: &ldquo;{truncate(brief.familyReported.textNote, 210)}
                &rdquo;
              </Text>
            )}
            {brief.familyReported.voiceSummary && (
              <Text style={styles.cardBody}>
                Voice summary:{" "}
                {truncate(brief.familyReported.voiceSummary, 210)}
              </Text>
            )}
          </View>
        )}

        {/* Footer */}
        <View style={styles.footer} fixed>
          <Text>
            Sources:{" "}
            {truncate(
              brief.clinicalDocuments.map((d) => d.fileName).join(", "),
              75,
            )}
          </Text>
          <Text>
            {alerts.length > visibleAlerts.length ||
            actions.length > visibleActions.length ||
            actions.some(({ citations }) => citations.length > 2) ||
            requestedQuestions.length > selectedQuestions.length ||
            brief.allergies.length > 4 ||
            brief.medications.length > visibleMeds.length
              ? "See the full review for additional items · Visit preparation only"
              : "CareBrief · Visit preparation only"}
          </Text>
        </View>
      </Page>
    </Document>
  );

  return pdf(doc).toBlob();
}
