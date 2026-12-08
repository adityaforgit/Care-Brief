import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";

test("reviews the allergy demo and downloads its visit brief", async ({
  page,
}) => {
  const response = await page.goto("/demo");
  expect(response?.ok()).toBe(true);
  expect(response?.headers()["x-powered-by"]).toBeUndefined();
  await page.getByRole("button", { name: "Run this sample" }).click();
  await expect(
    page.getByRole("heading", { name: "Visit Brief Review" }),
  ).toBeVisible();
  await expect(
    page.getByText("Rule-based fallback", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText(/Penicillin Allergy Conflict/).first(),
  ).toBeVisible();

  const candidate = page.getByRole("button", {
    name: /Rule-based candidate.*Confirm with clinician/,
  });
  await expect(candidate).toBeVisible();
  await candidate.click();
  const source = page.getByRole("complementary", {
    name: "Side-by-side source verification",
  });
  await expect(source.getByText("Cited Quote", { exact: true })).toBeVisible();
  await expect(source.getByText(/Atorvastatin 20 mg/).first()).toBeVisible();

  const pendingDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download 1-Page A4 PDF" }).click();
  const download = await pendingDownload;
  expect(download.suggestedFilename()).toBe("CareBrief_Medication_Review.pdf");
  expect(
    (await readFile(await download.path())).subarray(0, 5).toString(),
  ).toBe("%PDF-");
});
