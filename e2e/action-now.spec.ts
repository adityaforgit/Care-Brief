import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

test("reviews prioritized actions with their sources and exports the checked status", async ({
  page,
}) => {
  await page.goto("/demo");
  await page.getByRole("tab", { name: /Case B/ }).click();
  await page.getByRole("button", { name: "Run this sample" }).click();

  const panel = page.getByRole("region", { name: "Action now" });
  await expect(
    panel.getByText("Severe symptoms right now? Call 112 or 108."),
  ).toBeVisible();
  await expect(
    panel.getByRole("heading", {
      name: "Information missing · Drug Allergies",
    }),
  ).toHaveCount(1);
  await expect(
    panel.getByRole("heading", { name: "Unreadable dose · Medication dosage" }),
  ).toHaveCount(1);
  await expect(panel.getByText("High priority")).toBeVisible();
  await panel
    .getByRole("button", { name: "Outpatient_Rx_Smudged.pdf p.1" })
    .click();
  const source = page.getByRole("complementary", {
    name: "Side-by-side source verification",
  });
  await expect(source.getByText("Cited Quote")).toBeVisible();
  const check = panel.getByRole("checkbox", {
    name: "Checked against source for Unreadable dose · Medication dosage",
  });
  await check.check();
  await expect(check).toBeChecked();
  await expect(panel.getByText("Needs clinician confirmation")).toHaveCount(2);
  await expect(
    page.getByRole("heading", { name: "Safety Flags & Clarification Needed" }),
  ).toBeVisible();
  await expect(
    page.getByText("Current Medications", { exact: true }),
  ).toBeVisible();

  const downloadEvent = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download 1-Page A4 PDF" }).click();
  const download = await downloadEvent;
  const pdf = getDocument({
    data: new Uint8Array(await readFile(await download.path())),
    useSystemFonts: true,
  });
  try {
    const document = await pdf.promise;
    expect(document.numPages).toBe(1);
    const pdfPage = await document.getPage(1);
    const content = await pdfPage.getTextContent();
    const text = content.items
      .flatMap((item) => ("str" in item ? [item.str] : []))
      .join(" ");
    expect(text).toMatch(
      /ACTION NOW.+UNREADABLE DOSE: Medication dosage.+Checked against source/,
    );
    expect(text).toContain("Outpatient_Rx_Smudged.pdf p.1");
    expect(text.match(/UNREADABLE DOSE: Medication dosage/g)).toHaveLength(1);
  } finally {
    await pdf.destroy();
  }
});
