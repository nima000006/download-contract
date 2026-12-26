import { test, expect } from "@playwright/test";
import { readFile, mkdir } from "node:fs/promises";
import { basename } from "node:path";
import { bytesFor, contractFor } from "../src/fixtures.ts";
import { validateExport } from "../src/contract.ts";
import { saveUnique } from "../src/save-unique.ts";

test("actual same-name browser downloads are preserved and checked against independent contracts", async ({ page }, info) => {
  await page.goto("/");
  const northEvent = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download north CSV" }).click();
  const north = await northEvent;
  const southEvent = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download south CSV" }).click();
  const south = await southEvent;
  expect(north.suggestedFilename()).toBe("report.csv");
  expect(south.suggestedFilename()).toBe("report.csv");
  const northData = await readFile(await north.path());
  const southData = await readFile(await south.path());
  expect(northData).toEqual(Buffer.from(bytesFor("north")));
  expect(southData).toEqual(Buffer.from(bytesFor("south")));
  expect(northData.equals(southData)).toBe(false);
  await mkdir(info.outputDir, { recursive: true });
  const a = await saveUnique(info.outputDir, north.suggestedFilename(), northData);
  const b = await saveUnique(info.outputDir, south.suggestedFilename(), southData);
  expect([basename(a), basename(b)]).toEqual(["report.csv", "report-1.csv"]);
  expect(await readFile(a)).toEqual(northData);
  expect(await readFile(b)).toEqual(southData);
  expect((await validateExport(north.suggestedFilename(), await readFile(a), contractFor("north"))).ok).toBe(true);
  expect((await validateExport(south.suggestedFilename(), await readFile(b), contractFor("south"))).ok).toBe(true);
  const wrong = await validateExport(south.suggestedFilename(), southData, contractFor("north"));
  expect(wrong.ok).toBe(false);
  expect(wrong.checks.filter(c => !c.ok).map(c => c.name)).toEqual(["SHA-256", "Record IDs"]);
});

for (const width of [1440, 390, 320]) {
  test(`visible flow and failure controls at ${width}px`, async ({ page }) => {
    const errors: string[] = [];
    const remote: string[] = [];
    page.on("pageerror", e => errors.push(e.message));
    page.on("request", r => { if (!r.url().startsWith("http://127.0.0.1:4178") && !r.url().startsWith("blob:")) remote.push(r.url()); });
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "A filename is not a contract." })).toBeVisible();
    await expect(page.getByRole("button", { name: "Run contract check" })).toBeDisabled();
    const event = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download south CSV" }).click();
    const download = await event;
    expect(download.suggestedFilename()).toBe("report.csv");
    const data = await readFile(await download.path());
    await page.getByLabel("Downloaded CSV file").setInputFiles({
      name: download.suggestedFilename(), mimeType: "text/csv", buffer: data
    });
    await page.getByRole("button", { name: "Run contract check" }).click();
    await expect(page.getByRole("heading", { name: "FAIL — contract mismatch" })).toBeVisible();
    await expect(page.getByRole("listitem").filter({hasText:"Filename"})).toContainText("PASS");
    await expect(page.getByRole("listitem").filter({hasText:"Data rows"})).toContainText("PASS");
    await expect(page.getByRole("listitem").filter({hasText:"Record IDs"})).toContainText("FAIL");
    await expect(page.getByRole("listitem").filter({hasText:"SHA-256"})).toContainText("FAIL");
    await page.getByLabel("Expected region").selectOption("south");
    await expect(page.getByRole("heading", { name: "FAIL — contract mismatch" })).toHaveCount(0);
    await page.getByRole("button", { name: "Run contract check" }).click();
    await expect(page.getByRole("heading", { name: "PASS — contract matches" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    expect(errors).toEqual([]);
    expect(remote).toEqual([]);
  });
}
