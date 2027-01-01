// Stripe is faked at its HTTP boundary: the emulator in harness/stripe.ts
// answers wazoo-api's calls, hosts the two pages, and sends signed webhooks.
import { urls } from "./harness/config";
import { platform, sessionToken } from "./support/api";
import { getOutbound, sql, stripeEvent } from "./support/control";
import { expect, test } from "./support/test";
import { test as worldTest } from "./support/worlds";

const billingOf = async (email: string) => {
  const [row] = await sql<Record<string, string | null>>(
    "wazoo-api",
    "SELECT * FROM users WHERE email = ?",
    email,
  );
  return row;
};

test("a person upgrades to Pro, manages billing, and returns to Free", async ({
  page,
  email,
}) => {
  await page.goto("/settings/");
  await page.getByRole("button", { name: "Upgrade to Pro" }).click();
  await page.waitForURL(`${urls.stripe}/checkout/**`);
  await page.getByRole("link", { name: "Pay" }).click();
  await expect(page.getByText("You're on Pro. Thank you!")).toBeVisible();

  await page.getByRole("button", { name: "Manage billing" }).click();
  await page.waitForURL(`${urls.stripe}/portal**`);
  const { stripe_customer_id: customer, stripe_subscription_id: id } =
    await billingOf(email);
  await expect(page.getByText(customer ?? "none")).toBeVisible();
  await page.getByRole("link", { name: "Return" }).click();
  await expect(page).toHaveURL(new RegExp(`^${urls.console}/settings/`));

  await stripeEvent("customer.subscription.deleted", {
    id,
    customer,
    status: "canceled",
  });
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Upgrade to Pro" }),
  ).toBeVisible();
});

test("leaving checkout charges nothing and stays on Free", async ({
  page,
  email,
}) => {
  await page.goto("/settings/");
  await page.getByRole("button", { name: "Upgrade to Pro" }).click();
  await page.getByRole("link", { name: "Back" }).click();
  await expect(
    page.getByText("Checkout was cancelled. You have not been charged."),
  ).toBeVisible();
  expect((await billingOf(email)).stripe_subscription_id).toBeNull();
});

test("a webhook without Stripe's signature changes nothing", async ({
  email,
}) => {
  const user = await billingOf(email);
  const response = await fetch(`${urls.api}/v1/stripe/webhook`, {
    method: "POST",
    headers: { "stripe-signature": `t=${Date.now()},v1=${"0".repeat(64)}` },
    body: JSON.stringify({
      id: "evt_forged",
      type: "checkout.session.completed",
      data: {
        object: {
          mode: "subscription",
          client_reference_id: user.uid,
          customer: "cus_forged",
          subscription: "sub_forged",
        },
      },
    }),
  });
  expect(response.status).toBe(401);
  expect(await billingOf(email)).toEqual(user);
});

test("deleting a Pro account cancels its subscription first", async ({
  page,
  context,
  email,
}) => {
  await page.goto("/settings/");
  await page.getByRole("button", { name: "Upgrade to Pro" }).click();
  await page.getByRole("link", { name: "Pay" }).click();
  await expect(page.getByText("You're on Pro. Thank you!")).toBeVisible();
  const { stripe_subscription_id: id } = await billingOf(email);
  const session = await sessionToken(context);

  await page.getByRole("button", { name: "Delete account" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page
    .getByRole("button", { name: "Permanently delete account" })
    .click();
  await page.waitForURL(/\/sign-in\/$/);

  const calls = (await getOutbound()).mocked;
  const cancelled = calls.filter(
    (call) => call.method === "DELETE" && call.url.endsWith(`/${id}`),
  );
  expect(cancelled).toHaveLength(1);
  expect((await platform(session, "GET", "/users/me")).status).toBe(401);
});

worldTest("a world's billing page shows its state", async ({ page, world }) => {
  await page.goto(`/worlds/${world.id}/billing/`);
  await expect(page.getByText("BETA_FREE")).toBeVisible();
  await expect(page.getByText("Not configured").first()).toBeVisible();
});

worldTest(
  "a token can't cancel a world's subscription, but its owner can",
  async ({ page, context, world }) => {
    const id = `sub_${world.id}`;
    await sql(
      "wazoo-api",
      "UPDATE worlds SET stripe_subscription_id = ?, billing_state = 'ACTIVE' WHERE world_id = ?",
      id,
      world.id,
    );
    const cancels = async () =>
      (await getOutbound()).mocked.filter(
        (call) => call.method === "DELETE" && call.url.endsWith(`/${id}`),
      ).length;

    // A token made without choosing scopes, as most are.
    const made = await platform(
      await sessionToken(context),
      "POST",
      "/auth/api-tokens",
      { name: "tool" },
    );
    const token = /wzp_[\w-]+/.exec(made.text)?.[0] ?? "";
    const path = `/worlds/${world.id}/billing`;
    expect((await platform(token, "GET", path)).status).toBe(200);
    expect((await platform(token, "POST", `${path}/cancel`)).status).toBe(403);
    expect(await cancels()).toBe(0);

    await page.goto(`/worlds/${world.id}/billing/`);
    await page.getByRole("button", { name: "Cancel subscription" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("textbox").fill(world.id);
    await dialog.getByRole("button", { name: "Cancel subscription" }).click();
    await expect(page.getByText("Subscription cancelled.")).toBeVisible();
    expect(await cancels()).toBe(1);
  },
);
