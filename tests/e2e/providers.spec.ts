/** Every adapter in the real extension: the worker, its storage and Chrome's own network rules. */
import { DRAFTS, madeUpAnswer, requestName } from "../mock-provider/answers";
import { openPanelPage } from "./support/screens";
import { expect, test } from "./support/setup";

const LOCAL = "Luddy cannot confirm that it stays on this device.";
const CASES = [
  { provider: "anthropic", line: "Sends to Anthropic, claude-opus-5-6." },
  { provider: "gemini", line: "Sends to Google Gemini, gemini-4-carbon." },
  { provider: "compatible", line: `Sends to localhost:11434, made-up-model. ${LOCAL}` },
  { provider: "ollama", line: "Stays on this device: Ollama, made-up-model:8b." },
] as const;

for (const { provider: name, line } of CASES) {
  test(`${name}: the line says where the text goes, and one request brings three drafts`, async ({
    context,
    extensionId,
    provider,
    readyExtension,
  }) => {
    provider.use({ kind: "success", content: madeUpAnswer });
    await readyExtension({ mode: "side-panel", provider: name });
    const panel = await openPanelPage(context, extensionId);
    await expect(panel.getByText(line)).toBeVisible();
    await panel.getByLabel("Post text").fill("Small teams ship more often.");
    await panel.getByRole("button", { name: "Draft comments", exact: true }).click();

    await expect(panel.getByRole("textbox", { name: "Draft: Add insight" })).toHaveValue(
      DRAFTS.insight,
    );
    const questions = provider.requests().filter(({ body }) => requestName({ body }) !== "unknown");
    expect(questions.map(requestName)).toEqual(["drafts"]);
    expect(questions[0]?.format).toBe(name);
    const others = provider.requests().filter((request) => !questions.includes(request));
    expect(JSON.stringify(others)).not.toContain("Small teams");
  });
}
