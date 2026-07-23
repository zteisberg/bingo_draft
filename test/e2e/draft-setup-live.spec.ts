import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { expect, test, type Page } from "@playwright/test";

const setupSlug = process.env.E2E_SETUP_DRAFT_SLUG;
const liveSlug = process.env.E2E_LIVE_DRAFT_SLUG;
const adminStorageState = process.env.E2E_ADMIN_STORAGE_STATE;
const captainStorageState = process.env.E2E_CAPTAIN_STORAGE_STATE;
const emptyStorageState = { cookies: [], origins: [] };

function rpcResponse(page: Page, rpc: string) {
  return page.waitForResponse(
    (response) =>
      response.url().includes(`/rest/v1/rpc/${rpc}`) &&
      response.request().method() === "POST",
  );
}

test("realtime treats a closed channel as offline", async () => {
  const source = await readFile(
    resolve(
      process.cwd(),
      "src/components/drafts/live/realtime-draft-sync.tsx",
    ),
    "utf8",
  );

  expect(source).toContain('channelStatus === "CLOSED"');
  expect(source).toMatch(
    /channelStatus === "CLOSED"[\s\S]*?\? "offline"[\s\S]*?: "connecting"/,
  );
});

test("login page exposes Discord and spectator entry points", async ({
  page,
}) => {
  await page.goto("/login");

  await expect(
    page.getByRole("heading", {
      name: "Draft night, without the spreadsheet chaos.",
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Continue with Discord" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Continue as a spectator" }),
  ).toHaveAttribute("href", "/");
});

test.describe("spectator setup", () => {
  test.skip(
    !setupSlug,
    "Set E2E_SETUP_DRAFT_SLUG to a draft that is still in setup.",
  );
  test.use({ storageState: emptyStorageState });

  test.beforeEach(async ({ page }) => {
    await page.goto(`/drafts/${setupSlug}/setup`);
  });

  test("shows team order, assignments, colors, and eligible players read-only", async ({
    page,
  }) => {
    await expect(
      page.getByText("You are viewing the commissioner's current setup."),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Eligible draft pool" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Teams & captains" }),
    ).toBeVisible();

    const teams = page.getByTestId("team-setup-card");
    expect(await teams.count()).toBeGreaterThan(0);
    await expect(teams.first().getByText(/Draft order 1/)).toBeVisible();
    await expect(teams.first().getByText("Discord captain")).toBeVisible();
    await expect(teams.first().getByText("RuneScape captain")).toBeVisible();
    await expect(
      teams.first().locator('[aria-label^="Team color for"]'),
    ).toBeVisible();

    await expect(page.getByRole("button", { name: "Refresh WOM" })).toHaveCount(
      0,
    );
    await expect(
      page.getByRole("button", { name: "Start snake draft" }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Assign captain" }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: /Exclude|Include/ }),
    ).toHaveCount(0);
  });
});

test.describe("spectator live board", () => {
  test.skip(!liveSlug, "Set E2E_LIVE_DRAFT_SLUG to a live or paused draft.");
  test.use({ storageState: emptyStorageState });

  test.beforeEach(async ({ page }) => {
    await page.goto(`/drafts/${liveSlug}`);
  });

  test("shows the board without commissioner or pick permissions", async ({
    page,
  }) => {
    await expect(page.getByTitle("Refresh board")).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Available pool" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Team rosters" }),
    ).toBeVisible();
    await expect(page.getByText("Commissioner controls")).toHaveCount(0);
    await expect(page.getByText("Pick", { exact: true })).toHaveCount(0);

    const players = page.getByTestId("available-player");
    if ((await players.count()) > 0) {
      await expect(players.first()).toBeDisabled();
    }
    expect(await page.getByTestId("team-roster").count()).toBeGreaterThan(0);
    expect(
      await page.locator('[role="img"][aria-label*=" color #"]').count(),
    ).toBeGreaterThan(0);
  });

  test("fits the mobile viewport without horizontal page overflow", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile", "Mobile project only.");

    await expect(page.getByTestId("team-roster").first()).toBeVisible();
    const dimensions = await page.evaluate(() => ({
      viewport: window.innerWidth,
      document: document.documentElement.scrollWidth,
    }));
    expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport);
  });
});

test.describe.serial("commissioner setup controls", () => {
  test.skip(
    !setupSlug || !adminStorageState,
    "Set E2E_SETUP_DRAFT_SLUG and E2E_ADMIN_STORAGE_STATE.",
  );
  test.use({ storageState: adminStorageState || emptyStorageState });

  test.beforeEach(async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "chromium", "Desktop project only.");
    await page.goto(`/drafts/${setupSlug}/setup`);
  });

  test("offers team color controls and refreshes displaced captain values", async ({
    page,
  }) => {
    await expect(
      page.getByRole("button", { name: "Refresh WOM" }),
    ).toBeVisible();
    await expect(page.getByLabel("Team 1 color")).toBeVisible();

    const teams = page.getByTestId("team-setup-card");
    test.skip((await teams.count()) < 2, "Fixture needs at least two teams.");

    const firstDiscord = teams.nth(0).getByLabel("Team 1 Discord captain");
    const firstMember = teams.nth(0).getByLabel("Team 1 RuneScape captain");
    const secondDiscord = teams.nth(1).getByLabel("Team 2 Discord captain");
    const secondMember = teams.nth(1).getByLabel("Team 2 RuneScape captain");
    const originalFirst = {
      discord: await firstDiscord.inputValue(),
      member: await firstMember.inputValue(),
    };
    const originalSecond = {
      discord: await secondDiscord.inputValue(),
      member: await secondMember.inputValue(),
    };

    test.skip(
      !originalFirst.discord ||
        !originalFirst.member ||
        !originalSecond.discord ||
        !originalSecond.member,
      "Fixture needs assigned captains on its first two teams.",
    );

    try {
      await secondDiscord.selectOption(originalFirst.discord);
      await secondMember.selectOption(originalFirst.member);
      await Promise.all([
        rpcResponse(page, "assign_captain"),
        teams.nth(1).getByRole("button", { name: "Assign captain" }).click(),
      ]);

      await expect(firstDiscord).toHaveValue("");
      await expect(firstMember).toHaveValue("");
    } finally {
      await firstDiscord.selectOption(originalFirst.discord);
      await firstMember.selectOption(originalFirst.member);
      await Promise.all([
        rpcResponse(page, "assign_captain"),
        teams.nth(0).getByRole("button", { name: "Assign captain" }).click(),
      ]);
      await expect(secondDiscord).toHaveValue("");
      await expect(secondMember).toHaveValue("");

      await secondDiscord.selectOption(originalSecond.discord);
      await secondMember.selectOption(originalSecond.member);
      await Promise.all([
        rpcResponse(page, "assign_captain"),
        teams.nth(1).getByRole("button", { name: "Assign captain" }).click(),
      ]);
    }
  });
});

test.describe.serial("commissioner live controls", () => {
  test.skip(
    !liveSlug || !adminStorageState,
    "Set E2E_LIVE_DRAFT_SLUG and E2E_ADMIN_STORAGE_STATE.",
  );
  test.use({ storageState: adminStorageState || emptyStorageState });

  test.beforeEach(async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "chromium", "Desktop project only.");
    await page.goto(`/drafts/${liveSlug}`);
    test.skip(
      !(await page.getByRole("button", { name: "Pause" }).isVisible()),
      "Fixture must begin in the live state.",
    );
  });

  test("makes a pick, pauses, undoes it, and resumes", async ({ page }) => {
    const history = page.getByTestId("pick-history-entry");
    const before = await history.count();
    const candidate = page.getByTestId("available-player").first();
    test.skip(
      !(await candidate.isEnabled()),
      "Fixture needs an available player.",
    );

    page.once("dialog", (dialog) => dialog.accept());
    await Promise.all([rpcResponse(page, "make_pick"), candidate.click()]);
    await expect(history).toHaveCount(before + 1);

    await Promise.all([
      rpcResponse(page, "pause_draft"),
      page.getByRole("button", { name: "Pause" }).click(),
    ]);
    await expect(page.getByRole("button", { name: "Resume" })).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Undo last pick" }),
    ).toBeEnabled();
    await expect(page.getByRole("button", { name: "Skip team" })).toBeEnabled();
    await expect(page.getByRole("button", { name: "Set turn" })).toBeEnabled();

    await Promise.all([
      rpcResponse(page, "undo_last_pick"),
      page.getByRole("button", { name: "Undo last pick" }).click(),
    ]);
    await expect(history).toHaveCount(before);

    await Promise.all([
      rpcResponse(page, "resume_draft"),
      page.getByRole("button", { name: "Resume" }).click(),
    ]);
    await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
  });

  test("requires confirmation before reset", async ({ page }) => {
    page.once("dialog", async (dialog) => {
      expect(dialog.message()).toContain("Reset all picks");
      await dialog.dismiss();
    });
    await page.getByRole("button", { name: "Reset draft" }).click();
    await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
  });
});

test.describe("captain live permissions", () => {
  test.skip(
    !liveSlug || !captainStorageState,
    "Set E2E_LIVE_DRAFT_SLUG and E2E_CAPTAIN_STORAGE_STATE.",
  );
  test.use({ storageState: captainStorageState || emptyStorageState });

  test("allows picks only when it is the signed-in captain's turn", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "chromium", "Desktop project only.");
    await page.goto(`/drafts/${liveSlug}`);

    await expect(page.getByText("Commissioner controls")).toHaveCount(0);
    const candidate = page.getByTestId("available-player").first();
    test.skip(
      (await candidate.count()) === 0,
      "Fixture needs an available player.",
    );

    const isTurn = await page
      .getByText("Your turn — select an available player.")
      .isVisible();
    if (isTurn) {
      await expect(candidate).toBeEnabled();
      await expect(
        page.getByText("Pick", { exact: true }).first(),
      ).toBeVisible();
    } else {
      await expect(candidate).toBeDisabled();
      await expect(page.getByText("Pick", { exact: true })).toHaveCount(0);
    }
  });
});
