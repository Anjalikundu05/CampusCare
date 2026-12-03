import { test, expect } from "@playwright/test";

test("demo page exposes role login options", async ({ page }, testInfo) => {
  await page.goto("/demo");
  await expect(page.getByRole("heading", { name: "Choose a demo role" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue as Patient" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue as Medical officer" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue as OPD desk" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue as Responder" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue as Administrator" })).toBeVisible();
  await page.screenshot({
    path: `screenshots/prompt14-demo-${testInfo.project.name}.png`,
    fullPage: true,
  });
});

test("patient can reach keyboard booking and emergency report screens", async ({ page }) => {
  await page.goto("/demo");
  await page.getByRole("button", { name: "Continue as Patient" }).click();
  await expect(page).toHaveURL(/\/patient$/);

  await page.goto("/patient/appointments?tab=book");
  await expect(page.getByRole("heading", { name: "Book an appointment" })).toBeVisible();

  await page.goto("/emergency");
  await expect(page.getByRole("heading", { name: "Request emergency assistance" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Send Emergency Alert" })).toBeVisible();
});
