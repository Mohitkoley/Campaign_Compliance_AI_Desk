import { expect, test } from "@playwright/test";

import { readE2eState } from "./helpers/state";
import { createE2eAdminClient } from "./helpers/supabase";
import { signIn, uniqueName } from "./helpers/ui";

test.describe("platform super admin workflows", () => {
  const state = readE2eState();

  test("hides platform admin from normal users", async ({ page }) => {
    await signIn(page, state.user);
    await page.goto("/dashboard");
    await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Super Admin" })).toHaveCount(0);

    await page.goto("/super-admin");
    await expect(page).toHaveURL(/\/dashboard$/);
  });

  test("manages package, client, subscription, payment, and CRM note", async ({ browser }) => {
    test.skip(
      !state.platformAdminAvailable,
      "SUPABASE_SERVICE_ROLE_KEY is required to seed a disposable platform admin user.",
    );

    const context = await browser.newContext();
    const page = await context.newPage();
    const admin = createE2eAdminClient();
    const packageName = uniqueName("e2e package", state.runId);
    const clientName = uniqueName("e2e client", state.runId);
    const paymentNote = uniqueName("Payment record from Playwright E2E", state.runId);
    const noteSubject = uniqueName("e2e follow-up", state.runId);

    await signIn(page, state.platformAdmin);
    await page.goto("/super-admin");

    await expect(page.getByRole("heading", { name: "Client subscriptions and account health" })).toBeVisible();

    const packageForm = page.locator("form").filter({
      has: page.getByRole("button", { name: "Save package" }),
    });
    await packageForm.getByRole("textbox", { name: "Name", exact: true }).fill(packageName);
    await packageForm.getByLabel("Description").fill("Package created by Playwright E2E.");
    await packageForm.getByLabel("Monthly price").fill("12345");
    await packageForm.getByLabel("Yearly price").fill("123450");
    await packageForm.getByRole("button", { name: "Save package" }).click();
    await expect(page.getByText(packageName)).toBeVisible();

    const clientForm = page.locator("form").filter({
      has: page.getByRole("button", { name: "Save client" }),
    });
    await clientForm.getByLabel("Client display name").fill(clientName);
    await clientForm.getByLabel("Contact email").fill(`contact-${state.runId}@example.com`);
    await clientForm.getByLabel("Contact name").fill("E2E Contact");
    await clientForm.getByLabel("Owner / CSM").fill("E2E Owner");
    await clientForm.getByRole("button", { name: "Save client" }).click();
    await expect(page.getByRole("link", { name: clientName })).toBeVisible();

    const clientHref = await page.getByRole("link", { name: clientName }).getAttribute("href");
    expect(clientHref).toBeTruthy();
    await page.goto(clientHref!);
    await expect(page.getByRole("heading", { name: clientName })).toBeVisible();

    const subscriptionSection = page.locator("form").filter({
      has: page.getByRole("button", { name: "Save subscription" }),
    });
    const packageSelect = subscriptionSection.getByLabel("Package");
    const packageValue = await packageSelect
      .locator("option", { hasText: packageName })
      .getAttribute("value");
    expect(packageValue).toBeTruthy();
    await packageSelect.selectOption(packageValue!);
    await subscriptionSection.getByLabel("Status").selectOption("active");
    await subscriptionSection.getByLabel("Amount").fill("12345");
    await subscriptionSection.getByRole("button", { name: "Save subscription" }).click();
    await expect
      .poll(async () => {
        const { data } = await admin
          .from("client_subscriptions")
          .select("status, amount, package_id")
          .eq("organization_id", state.platformAdmin.organizationId!)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();

        return data;
      })
      .toMatchObject({ status: "active", amount: 12345, package_id: packageValue });

    const paymentSection = page.locator("form").filter({
      has: page.getByRole("button", { name: "Save payment" }),
    });
    await paymentSection.getByLabel("Amount").fill("12345");
    await paymentSection.getByLabel("Method").fill("UPI");
    await paymentSection.getByLabel("Reference number").fill(`E2E-${state.runId}`);
    await paymentSection.getByLabel("Notes").fill(paymentNote);
    await paymentSection.getByRole("button", { name: "Save payment" }).click();
    await expect
      .poll(async () => {
        const { data } = await admin
          .from("client_payments")
          .select("status, amount, notes")
          .eq("organization_id", state.platformAdmin.organizationId!)
          .eq("notes", paymentNote)
          .maybeSingle();

        return data;
      })
      .toMatchObject({ status: "paid", amount: 12345, notes: paymentNote });

    const interactionSection = page.locator("form").filter({
      has: page.getByRole("button", { name: "Save note" }),
    });
    await interactionSection.getByLabel("Subject").fill(noteSubject);
    await interactionSection.getByLabel("Notes").fill("Follow-up note from Playwright E2E.");
    await interactionSection.getByRole("button", { name: "Save note" }).click();
    await expect
      .poll(async () => {
        const { data } = await admin
          .from("client_interactions")
          .select("subject")
          .eq("organization_id", state.platformAdmin.organizationId!)
          .eq("subject", noteSubject)
          .maybeSingle();

        return data?.subject ?? null;
      })
      .toBe(noteSubject);

    await context.close();
  });
});
