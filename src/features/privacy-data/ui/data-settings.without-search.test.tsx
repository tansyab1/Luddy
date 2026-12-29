import { render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { ALL, prepareDataPage, worker } from "../../../../tests/setup/data-page";
import { DataSettings } from "./data-settings";

vi.mock("@/features/research/domain/search-service", () => ({ SERVICE_DESCRIPTIONS: [] }));
beforeEach(prepareDataPage);

it("a build without a search service has no row for its key", async () => {
  worker.data = { ...ALL, secrets: ALL.secrets.slice(0, 1) };
  render(<DataSettings />);
  await screen.findByText(/4F2A/);
  expect(screen.queryByRole("heading", { name: "Search key" })).toBeNull();
  expect(document.body.textContent).not.toContain("Tavily");
});
