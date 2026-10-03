import { expect, test } from "@playwright/test";

import { readE2eState } from "./helpers/state";
import { expectHeading, uniqueName } from "./helpers/ui";

test.describe("authenticated feature workflows", () => {
  const state = readE2eState();

  test("navigates the core app shell", async ({ page }) => {
    await page.goto("/dashboard");
    await expectHeading(page, "Dashboard");

    const routes = [
      { label: "New Creative", heading: "Submit a campaign creative" },
      { label: "MCMC", heading: "Track pre-certification" },
      { label: "Help", heading: "Help & Guide" },
      { label: "Evidence", heading: "Report suspicious content" },
      { label: "Vault", heading: "Audit-ready records" },
      { label: "Settings", heading: "Team and deployment configuration" },
    ];

    for (const route of routes) {
      await page.getByRole("link", { name: route.label }).first().click();
      await expectHeading(page, route.heading);
    }
  });

  test("keeps an AI-selected workflow inside the Copilot conversation", async ({ page }) => {
    await page.goto("/copilot?workflow=%2Fcreatives%2Fnew");

    await expect(page.getByText("Live workflow")).toBeVisible();
    await expect(page).toHaveURL(/\/copilot\?workflow=/);

    const workflow = page.frameLocator('iframe[title="Workspace workflow"]');
    await expect(workflow.getByRole("heading", { name: "Submit a campaign creative" })).toBeVisible();
    await expect(workflow.getByRole("link", { name: "AI Command Center" })).toHaveCount(0);
    await expect(page.getByPlaceholder("Ask anything about your compliance workspace…")).toBeVisible();
  });

  test("creates a creative report, records human review, and verifies vault/audit trail", async ({
    page,
  }) => {
    const title = uniqueName("e2e creative", state.runId);
    const reviewNote = uniqueName("e2e human review note", state.runId);

    await page.goto("/creatives/new");
    await page.getByPlaceholder("Poster for candidate rally").fill(title);
    await page.getByLabel("Source type").selectOption("text");
    await page.getByLabel("Language").selectOption("en");
    await page.getByPlaceholder("Campaign context or platform").fill("E2E social post");
    await page
      .locator('textarea[name="raw_text"]')
      .fill(
        "Vote for our campaign. This ad claims the opponent is corrupt and mentions polling date details.",
      );
    await page.getByRole("button", { name: "Analyze and save report" }).click();

    await expect(page).toHaveURL(/\/creatives\/.+\/report$/, { timeout: 60_000 });
    await expectHeading(page, title);
    await expect(page.getByText("Risk categories")).toBeVisible();
    await expect(page.getByText("Issues and fixes")).toBeVisible();
    await expect(page.getByText("Original content")).toBeVisible();

    const sourceContext = page.getByText("Retrieved source context");
    await expect(sourceContext).toBeVisible();
    await expect(
      page
        .getByText("No RAG source context was linked to this report.")
        .or(page.getByText(/similarity\s+0\.\d+/))
        .first(),
    ).toBeVisible();

    await page.getByLabel("Decision").selectOption("legal_review");
    await page.getByPlaceholder("Record review reasoning, evidence checked, or revision instructions.").fill(
      reviewNote,
    );
    await page.getByRole("button", { name: "Save human review" }).click();

    await expect(page.getByText(reviewNote)).toBeVisible();
    await expect(page.getByText("Legal Review", { exact: true })).toBeVisible();

    await page.getByRole("link", { name: "Vault" }).first().click();
    await expectHeading(page, "Audit-ready records");
    await expect(page.getByText(`Creative report: ${title}`)).toBeVisible();
    await expect(page.getByText("human_review.legal_review")).toBeVisible();
  });

  test("creates and updates an MCMC checklist item", async ({ page }) => {
    const title = uniqueName("e2e mcmc", state.runId);

    await page.goto("/mcmc");
    await page.getByLabel("Creative title").fill(title);
    await page.getByLabel("Platform").fill("Instagram");
    await page.getByLabel("Candidate / party").fill("E2E Party");
    await page.getByLabel("Language").fill("English");
    await page.getByLabel("Target geography").fill("Kolkata");
    await page.getByRole("button", { name: "Create checklist item" }).click();

    await expect(page.getByText(title)).toBeVisible();
    await page.locator('select[name="status"]').first().selectOption("submitted_to_mcmc");
    await page.getByRole("button", { name: "Update" }).first().click();
    await expect(page.getByText("Submitted To Mcmc", { exact: true })).toBeVisible();

    await page.goto("/vault");
    await expect(page.getByText(`MCMC checklist: ${title}`)).toBeVisible();
    await expect(page.getByText("mcmc.status_updated")).toBeVisible();
  });

  test("creates evidence and verifies vault/audit trail", async ({ page }) => {
    const title = uniqueName("e2e evidence", state.runId);
    const note = uniqueName("e2e evidence note", state.runId);

    await page.goto("/evidence");
    await page.getByLabel("Evidence title").fill(title);
    await page.getByLabel("Source URL").fill("https://example.com/e2e-evidence");
    await page.getByLabel("Evidence type").selectOption("url");
    await page.getByLabel("Notes").fill(note);
    await page.getByRole("button", { name: "Save evidence packet" }).click();

    await expect(page.getByText(title)).toBeVisible();
    await expect(page.getByText(note)).toBeVisible();

    await page.getByRole("link", { name: "Vault" }).first().click();
    await expect(page.getByText(`Evidence packet: ${title}`)).toBeVisible();
    await expect(page.getByText("evidence.created")).toBeVisible();
  });

  test("updates profile settings", async ({ page }) => {
    const fullName = uniqueName("E2E Updated User", state.runId);

    await page.goto("/settings");
    await page.getByLabel("Full name").fill(fullName);
    await page.getByRole("button", { name: "Save profile" }).click();
    await expect(page.getByRole("button", { name: "Save profile" })).toBeEnabled();
    await page.reload();

    await expect(page.getByLabel("Full name")).toHaveValue(fullName);
    await expect(page.getByText(fullName).first()).toBeVisible();
  });

  test("renders help guide and official resources", async ({ page }) => {
    await page.goto("/help");

    await expectHeading(page, "Help & Guide");
    await expect(page.getByText("Creative Compliance Checker")).toBeVisible();
    await expect(page.getByText("MCMC Checklist Helper")).toBeVisible();
    await expect(page.getByText("Fake Content Evidence Desk")).toBeVisible();
    await expect(page.getByRole("link", { name: /Election Commission of India/ })).toBeVisible();
  });
});
