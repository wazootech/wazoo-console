import type { Page } from "@playwright/test";
import { expect } from "./test";

declare global {
  interface Window {
    monaco: { editor: { getModels: () => { setValue(v: string): void }[] } };
  }
}

/** runInEditor puts a query in the console's SPARQL editor and runs it. */
export async function runInEditor(page: Page, query: string) {
  await expect(page.locator(".monaco-editor").first()).toBeVisible();
  await page.evaluate(
    (text) => window.monaco.editor.getModels()[0].setValue(text),
    query,
  );
  await page.getByRole("button", { name: "Execute Query" }).click();
}
