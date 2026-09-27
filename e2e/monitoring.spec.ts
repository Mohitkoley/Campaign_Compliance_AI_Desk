import { expect, test } from "@playwright/test";

import { createE2eAdminClient } from "./helpers/supabase";
import { readE2eState, type E2eAccount } from "./helpers/state";
import { signIn, uniqueName } from "./helpers/ui";

const state = readE2eState();

test.describe("public-content monitoring smoke flows", () => {
  test.skip(!state.hasServiceRole, "Monitoring smoke tests require a development service-role key.");

  let adminClient: ReturnType<typeof createE2eAdminClient>;
  let sourceId = "";
  let claimText = "";
  let sourceName = "";

  test.beforeAll(async () => {
    adminClient = createE2eAdminClient();
    if (!state.user.userId || !state.user.organizationId) throw new Error("E2E admin workspace is not seeded.");
    sourceName = uniqueName("E2E monitoring source", state.runId);
    claimText = uniqueName("E2E claim: polling information is incorrect", state.runId);

    const { data: source, error: sourceError } = await adminClient.from("monitoring_sources").insert({
      organization_id: state.user.organizationId,
      created_by: state.user.userId,
      name: sourceName,
      platform: "E2E public source",
      apify_task_id: `e2e-${state.runId}-${Date.now()}`,
      public_only: true,
      retention_days: 30,
    }).select("id").single<{ id: string }>();
    if (sourceError || !source) throw new Error(sourceError?.message ?? "Unable to seed monitoring source.");
    sourceId = source.id;

    const { data: content, error: contentError } = await adminClient.from("observed_public_content").insert({
      organization_id: state.user.organizationId,
      monitoring_source_id: sourceId,
      external_key: `e2e-content-${state.runId}-${Date.now()}`,
      platform: "E2E public source",
      source_url: "https://example.com/e2e-public-post",
      public_handle: "e2e-public-page",
      content_type: "post",
      caption: claimText,
      caption_normalized: claimText.toLowerCase(),
      media_urls: [],
      engagement_summary: {},
      source_metadata: { test: true },
    }).select("id").single<{ id: string }>();
    if (contentError || !content) throw new Error(contentError?.message ?? "Unable to seed public content.");

    const { data: claim, error: claimError } = await adminClient.from("public_content_claims").insert({
      organization_id: state.user.organizationId,
      observed_content_id: content.id,
      claim_text: claimText,
      claim_subject: "E2E subject",
      claim_type: "event_or_process",
      checkworthiness_score: 0.9,
    }).select("id").single<{ id: string }>();
    if (claimError || !claim) throw new Error(claimError?.message ?? "Unable to seed claim.");
  });

  test.afterAll(async () => {
    if (sourceId) await adminClient.from("monitoring_sources").delete().eq("id", sourceId);
  });

  test("reviews a claim and completes the incident lifecycle", async ({ page }) => {
    await page.goto("/monitoring");
    const claimCard = page.locator("article").filter({ hasText: claimText }).first();
    await expect(claimCard).toBeVisible();
    await claimCard.locator('select[name="assessment"]').selectOption("insufficient_evidence");
    await claimCard.locator('select[name="review_status"]').selectOption("reviewed");
    await claimCard.getByPlaceholder("What was checked and why this assessment is appropriate.").fill("E2E review: evidence is insufficient for a definitive verdict.");
    await claimCard.getByRole("button", { name: "Record human review" }).click();
    await expect(claimCard).toContainText("Reviewed");

    await claimCard.getByRole("button", { name: /Open incident from claim/ }).click();
    await page.goto("/monitoring/incidents");
    await expect(page.getByText(/Review: E2E claim/)).toBeVisible();
    await page.getByText(/Review: E2E claim/).click();
    await expect(page).toHaveURL(/\/monitoring\/incidents\/.+/);
    await page.locator('select[name="status"]').selectOption("investigating");
    await page.getByRole("button", { name: "Save status" }).click();
    await expect(page.locator("main")).toContainText("Investigating");
  });

  test("protects webhook and retention cron endpoints", async ({ request }) => {
    const webhook = await request.post("/api/apify/webhook", { data: {} });
    expect(webhook.status()).toBe(401);
    const retention = await request.get("/api/cron/monitoring-retention");
    expect(retention.status()).toBe(401);
  });

  test("runs the authorized retention cron when configured", async ({ request }) => {
    test.skip(!process.env.CRON_SECRET, "Set CRON_SECRET to run the authorized retention smoke.");
    const response = await request.get("/api/cron/monitoring-retention", {
      headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` },
    });
    expect(response.status()).toBe(200);
    expect((await response.json()).organizations).toBeGreaterThan(0);
  });

  test("runs optional live webhook smoke when a dataset is supplied", async ({ request }) => {
    test.skip(!process.env.E2E_APIFY_DATASET_ID || !process.env.E2E_APIFY_TASK_ID, "Set E2E_APIFY_TASK_ID and E2E_APIFY_DATASET_ID for a live dataset smoke test.");
    const response = await request.post("/api/apify/webhook", {
      headers: { Authorization: `Bearer ${process.env.APIFY_WEBHOOK_SECRET}` },
      data: {
        resource: {
          actorTaskId: process.env.E2E_APIFY_TASK_ID,
          defaultDatasetId: process.env.E2E_APIFY_DATASET_ID,
          status: "SUCCEEDED",
        },
      },
    });
    expect(response.ok()).toBeTruthy();
  });
});

test.describe("monitoring role and workspace boundaries", () => {
  test.skip(!state.hasServiceRole, "Role acceptance tests require seeded E2E accounts.");
  let roleSourceId = "";
  let roleSourceName = "";

  test.beforeAll(async () => {
    const adminClient = createE2eAdminClient();
    if (!state.user.userId || !state.user.organizationId) throw new Error("E2E admin workspace is not seeded.");
    roleSourceName = uniqueName("E2E role source", state.runId);
    const { data, error } = await adminClient.from("monitoring_sources").insert({
      organization_id: state.user.organizationId, created_by: state.user.userId,
      name: roleSourceName, platform: "E2E role boundary", apify_task_id: `e2e-role-${state.runId}-${Date.now()}`,
      public_only: true, retention_days: 30,
    }).select("id").single<{ id: string }>();
    if (error || !data) throw new Error(error?.message ?? "Unable to seed role source.");
    roleSourceId = data.id;
  });

  test.afterAll(async () => {
    if (roleSourceId) await createE2eAdminClient().from("monitoring_sources").delete().eq("id", roleSourceId);
  });

  test("admin and manager see controls while reviewer does not", async ({ browser }) => {
    const accounts: Array<[string, E2eAccount, boolean]> = [
      ["admin", state.user, true],
      ["manager", state.manager!, true],
      ["reviewer", state.reviewer!, false],
    ];
    for (const [, account, canManage] of accounts) {
      const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
      const page = await context.newPage();
      await signIn(page, account);
      await page.goto("/monitoring");
      if (canManage) {
        await expect(page.getByText("Add public source")).toBeVisible();
        await expect(page.getByText("Data retention")).toBeVisible();
      } else {
        await expect(page.getByText("Add public source")).not.toBeVisible();
        await expect(page.getByText("Data retention")).not.toBeVisible();
      }
      await context.close();
    }
  });

  test("a separate workspace cannot see the seeded source", async ({ browser }) => {
    test.skip(!state.platformAdminAvailable, "A second seeded workspace is required.");
    const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const page = await context.newPage();
    await signIn(page, state.platformAdmin);
    await page.goto("/monitoring");
    await expect(page.getByText(roleSourceName)).not.toBeVisible();
    await context.close();
  });
});
