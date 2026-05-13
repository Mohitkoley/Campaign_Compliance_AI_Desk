import { test } from "@playwright/test";

import { readE2eState, userStorageStatePath, adminStorageStatePath } from "./helpers/state";
import { signIn, signUp } from "./helpers/ui";

test("prepare authenticated storage states", async ({ page }) => {
  const state = readE2eState();

  if (state.hasServiceRole) {
    await signIn(page, state.user);
  } else {
    await signUp(page, state.user);
  }
  await page.context().storageState({ path: userStorageStatePath });

  if (state.platformAdminAvailable) {
    await page.context().clearCookies();
    await signIn(page, state.platformAdmin);
    await page.context().storageState({ path: adminStorageStatePath });
  }
});
