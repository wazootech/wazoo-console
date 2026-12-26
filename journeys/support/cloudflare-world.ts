import type { Page } from "@playwright/test";
import { sparql } from "./api";
import { connect, inCloudflare } from "./cloudflare";
import { expect } from "./test";
import { createToken, createWorld, type OpenWorld } from "./worlds";

export const FACT = `INSERT DATA { <urn:ada> <urn:name> "Ada" }`;
export const ASK = `ASK { <urn:ada> <urn:name> "Ada" }`;

/** worldWithFact creates a world that has one fact in it. */
export async function worldWithFact(page: Page): Promise<OpenWorld> {
  const id = await createWorld(page, "My own storage");
  const token = await createToken(page, id, "Console");
  await sparql(token, id, FACT);
  return { id, token };
}

/** worldInCloudflare connects Cloudflare and creates a world with a fact there. */
export async function worldInCloudflare(page: Page, email: string) {
  await connect(page, email);
  const world = await worldWithFact(page);
  const [database] = (await inCloudflare(email)).databases;
  return { ...world, database };
}

/** expectFact expects that the world still has its fact. */
export async function expectFact(world: OpenWorld) {
  const answer = await sparql(world.token, world.id, ASK);
  expect(answer.json()).toMatchObject({ boolean: true });
}
