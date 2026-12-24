import { expect, test } from "@playwright/test";
import {
  answerWith,
  CARD,
  cardOf,
  connection,
  DATABASE_ID,
  expectAccessible,
  failure,
  problem,
  serve,
  signIn,
} from "./cloudflare-api";

const COPIES = [
  { id: "22222222-2222-4333-8444-555555555555", name: "wazoo-a" },
  { id: "33333333-2222-4333-8444-555555555555", name: "wazoo-b" },
];
const SHOWN = COPIES.map(({ id, name }) => `${name} (${id})`);

test.beforeEach(({ page }) => signIn(page));

test("a Worker that doesn't answer may have lost its database", async ({
  page,
}) => {
  const state = "UNREACHABLE";
  const silent = problem("CLOUDFLARE_WORKER_UNREACHABLE");
  const check = await serve(
    page,
    "GET",
    "",
    answerWith({ state, problem: silent }),
  );
  await page.goto("/settings");
  const card = cardOf(page);
  await expect(card).toContainText("If you deleted the Wazoo database");
  await expect(card).toContainText("within 7 days");
  await expect(card.getByText(`undelete ${DATABASE_ID}`)).toBeVisible();
  await expect(card.getByText("was emptied")).toHaveCount(0);
  await expectAccessible(page, CARD);

  const refused = problem("CLOUDFLARE_WORKER_REFUSED");
  check.answer = answerWith({ state, problem: refused });
  await page.reload();
  await expect(card).toContainText("refuses Wazoo's key");
  await expect(card.getByText("undelete")).toHaveCount(0);
});

for (const [locale, text, help] of [
  ["en", "was probably deleted", "To restore a deleted database"],
  ["es", "Es probable que se haya eliminado", "Para restaurar una base"],
] as const) {
  test.describe(`a missing database in ${locale}`, () => {
    test.use({ locale });
    test("is named, and not the Worker", async ({ page }) => {
      const code = "CLOUDFLARE_DATABASE_UNREACHABLE";
      const state = "UNREACHABLE";
      const missing = answerWith({ state, problem: problem(code) });
      await serve(page, "GET", "", missing);
      const recheck = await serve(page, "POST", "/recheck", failure(502, code));
      await page.goto("/settings");
      const card = cardOf(page);
      await expect(card).toContainText(text);
      await expect(card).toContainText(help);
      await expect(card.getByText(`undelete ${DATABASE_ID}`)).toBeVisible();
      await card
        .getByRole("button", {
          name: /Check again|Comprobar de nuevo/,
        })
        .click();
      await expect.poll(() => recheck.sent).toHaveLength(1);
      await expect(card.getByRole("alert").first()).toContainText(text);
      // When it can't be restored, a sign-in leads to "start empty".
      await expect(
        card.getByRole("button", { name: /Cloudflare/ }).first(),
      ).toBeVisible();
      await expectAccessible(page, CARD);
    });
  });
}

test("only an ID gets into the command", async ({ page }) => {
  const { resources } = connection();
  if (!resources) throw new Error("the stand-in has no resources");
  const databaseId = `${DATABASE_ID}; echo`;
  const changes = {
    state: "DATABASE_LOST",
    problem: problem("CLOUDFLARE_DATABASE_LOST"),
    resources: { ...resources, databaseId },
  } as const;
  await serve(page, "GET", "", answerWith(changes));
  await page.goto("/settings");
  await expect(cardOf(page)).toContainText("was only emptied");
  await expect(cardOf(page).getByText("undelete")).toHaveCount(0);
});

for (const [locale, text, connect, empty] of [
  [
    "en",
    "before you delete the copy",
    "Connect Cloudflare again",
    "Start empty",
  ],
  [
    "es",
    "antes de eliminar la copia",
    "Volver a conectar Cloudflare",
    "Empezar de cero",
  ],
] as const) {
  test.describe(`in ${locale}`, () => {
    test.use({ locale });
    test("copies are named, and nobody can start empty", async ({ page }) => {
      const found = {
        ...problem("CLOUDFLARE_DATABASE_UNCLEAR"),
        databaseCopies: COPIES,
      };
      const state = "DATABASE_LOST";
      await serve(page, "GET", "", answerWith({ state, problem: found }));
      const error = { status: 409, json: { error: found } };
      await serve(page, "POST", "/finish", error);
      await page.goto("/cloudflare/callback?state=e2e-state&code=e2e-code");
      const main = page.getByRole("main");
      await expect(main.getByRole("alert")).toContainText(text);
      await expect(main.getByRole("listitem")).toHaveText(SHOWN);

      await page.goto("/settings");
      const card = cardOf(page);
      await expect(card.getByRole("alert")).toContainText(text);
      for (const copy of SHOWN) {
        await expect(card.getByText(copy)).toBeVisible();
      }
      await expect(card.getByText(`undelete ${DATABASE_ID}`)).toBeVisible();
      await expect(card.getByRole("button", { name: connect })).toBeVisible();
      await expect(card.getByRole("button", { name: empty })).toHaveCount(0);
      await expect(card.getByText(empty)).toHaveCount(0);
      await expectAccessible(page, CARD);
    });
  });
}

test("too many databases with such a name are not looked through", async ({
  page,
}) => {
  const found = problem("CLOUDFLARE_TOO_MANY_DATABASES");
  await serve(page, "GET", "", answerWith({ problem: found }));
  await page.goto("/settings");
  await expect(cardOf(page).getByRole("alert")).toContainText(
    "did not look through them",
  );
});
