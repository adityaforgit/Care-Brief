import type { VerifiedBrief } from "@/shared/schemas/carebrief.schema";

const MAX_PDF_QUESTIONS = 6;
const MAX_PDF_MEDICATIONS = 6;
const MAX_PDF_ALERTS = 6;

function truncate(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  return `${text.slice(0, maxLen - 1).trimEnd()}…`;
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

/**
 * Generates a strict 1-page A4 CareBrief PDF Blob client-side using @react-pdf/renderer.
 */
export async function generateVisitBriefPdfBlob(
  brief: VerifiedBrief,
): Promise<Blob> {
  const { Document, Page, StyleSheet, Text, View, pdf } = await import(
    "@react-pdf/renderer"
  );

  const styles = StyleSheet.create({
    page: {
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
    alertCard: {
      backgroundColor: "#FFF7ED",
      borderWidth: 0.75,
      borderColor: "#FDBA74",
      borderRadius: 4,
      padding: 6,
      marginBottom: 4,
    },
    conflictCard: {
      backgroundColor: "#FEF2F2",
      borderWidth: 0.75,
      borderColor: "#FCA5A5",
      borderRadius: 4,
      padding: 6,
      marginBottom: 4,
    },
    cardTitle: {
      fontSize: 8.5,
      fontFamily: "Helvetica-Bold",
      color: "#0F172A",
    },
    cardBody: {
      fontSize: 8,
      color: "#334155",
      marginTop: 1.5,
      lineHeight: 1.3,
    },
    citation: {
      fontSize: 7,
      color: "#64748B",
      marginTop: 2,
    },
    questionRow: {
      borderBottomWidth: 0.5,
      borderBottomColor: "#E2E8F0",
      paddingVertical: 4.5,
    },
    questionText: {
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
      marginBottom: 3.5,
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

  const selectedQuestions = brief.questions
    .filter((q) => q.selected)
    .slice(0, MAX_PDF_QUESTIONS);

  const alerts: Array<{
    kind: "conflict" | "missing" | "unreadable" | "allergy";
    title: string;
    detail: string;
    cite: string;
  }> = [];

  brief.conflicts.forEach((c) => {
    alerts.push({
      kind: "conflict",
      title: `CONFLICT: ${c.topic}`,
      detail: truncate(c.summary, 155),
      cite: `${c.sourceA.fileName} p.${c.sourceA.pageNumber} vs ${c.sourceB.fileName} p.${c.sourceB.pageNumber}`,
    });
  });

  brief.missingFields.forEach((m) => {
    alerts.push({
      kind: "missing",
      title: `${m.label.toUpperCase()}: ${m.field}`,
      detail: truncate(m.context, 130),
      cite: `${m.source.fileName} p.${m.source.pageNumber} (${verificationTag(m.source.verificationStatus)})`,
    });
  });

  brief.unreadableItems.forEach((u) => {
    alerts.push({
      kind: "unreadable",
      title: `${u.label.toUpperCase()}: ${u.item}`,
      detail: truncate(u.reason, 130),
      cite: `${u.source.fileName} p.${u.source.pageNumber} (${verificationTag(u.source.verificationStatus)})`,
    });
  });

  const visibleAlerts = alerts.slice(0, MAX_PDF_ALERTS);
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
              {brief.patientSummary.name
                ? `Patient: ${brief.patientSummary.name}${
                    brief.patientSummary.identifier
                      ? ` (${brief.patientSummary.identifier})`
                      : ""
                  }`
                : "Patient: See attached records"}{" "}
              · {dateStr}
            </Text>
          </View>
        </View>

        {brief.excludedDocuments.length > 0 && (
          <View style={styles.noticeStrip}>
            <Text>
              Excluded non-medical file(s):{" "}
              {brief.excludedDocuments.map((d) => d.fileName).join(", ")}
            </Text>
          </View>
        )}

        {/* Safety Alerts, Conflicts & Missing/Unreadable */}
        {visibleAlerts.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>
              Safety Flags &amp; Items Needing Clarification
            </Text>
            {visibleAlerts.map((item, idx) => (
              <View
                key={`${item.title}-${idx}`}
                style={
                  item.kind === "conflict" ? styles.conflictCard : styles.alertCard
                }
              >
                <Text style={styles.cardTitle}>{item.title}</Text>
                <Text style={styles.cardBody}>{item.detail}</Text>
                <Text style={styles.citation}>Source: {item.cite}</Text>
              </View>
            ))}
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
                  {idx + 1}. {truncate(q.question, 180)}
                </Text>
                <Text style={styles.citation}>
                  Source: {q.source.fileName} · p.{q.source.pageNumber} [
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
                  <Text style={styles.cardTitle}>{a.displayLabel}</Text>
                  <Text style={styles.citation}>
                    {a.source.fileName} p.{a.source.pageNumber} ·{" "}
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
                    {m.name} — {m.dose} ({m.frequency})
                  </Text>
                  <Text style={styles.citation}>
                    {m.source.fileName} p.{m.source.pageNumber} ·{" "}
                    {verificationTag(m.source.verificationStatus)}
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
                Note: &ldquo;{truncate(brief.familyReported.textNote, 210)}&rdquo;
              </Text>
            )}
            {brief.familyReported.voiceSummary && (
              <Text style={styles.cardBody}>
                Voice summary: {truncate(brief.familyReported.voiceSummary, 210)}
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
          <Text>CareBrief · Preparation only, never a medical diagnosis</Text>
        </View>
      </Page>
    </Document>
  );

  return pdf(doc).toBlob();
}
