import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import {
  button,
  choose,
  EMPTY,
  field,
  fill,
  FULL,
  has,
  prepareVoice,
  press,
  sent,
  tellChange,
  worker,
} from "../../../../tests/setup/voice";
import { VoiceSettings } from "./voice-settings";

const EXPERTISE = "Expertise (optional)";
const PHRASES = "Phrases to avoid (optional)";
const NO_VOICE = "No voice set. Drafts use the post's language and a neutral tone.";
const NOT_SAVED = "Your voice could not be saved. Your text is still here. Try again.";
const UNSAVED = "You have unsaved changes";

const show = async () => {
  const view = render(<VoiceSettings />);
  await screen.findByRole("button", { name: "Save voice" });
  return view;
};
const combobox = (name: string) => screen.getByRole("combobox", { name });
const says = (text: string) => screen.queryByText(text) !== null;

beforeEach(prepareVoice);

describe("the form (ST3)", () => {
  it("is empty at first: every field is optional, and nothing can be cleared", async () => {
    await show();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Your voice");
    expect(says(NO_VOICE)).toBe(true);
    expect(combobox("Tone (optional)").textContent).toBe("No preference");
    expect(combobox("Draft language (optional)").textContent).toBe("Same as the post");
    expect([field(EXPERTISE).value, field(PHRASES).value]).toEqual(["", ""]);
    expect(screen.getByRole("group", { name: "Writing samples (optional)" })).toBeDefined();
    expect(screen.queryByRole("textbox", { name: /Sample/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Clear voice" })).toBeNull();
  });

  it("shows a skeleton with words until the voice is there", async () => {
    let open = () => {};
    worker.wait = new Promise<void>((resolve) => (open = resolve));
    render(<VoiceSettings />);
    expect(screen.getByRole("status").textContent).toBe("Loading");
    expect(screen.queryByRole("textbox")).toBeNull();
    open();
    expect(await screen.findByRole("button", { name: "Save voice" })).toBeDefined();
  });

  it("shows what is saved, and says what is set", async () => {
    has(FULL);
    await show();
    expect(says("Tone, expertise, language, phrases to avoid and 2 samples set")).toBe(true);
    expect(combobox("Tone (optional)").textContent).toBe("Warm");
    expect(combobox("Draft language (optional)").textContent).toBe("French");
    expect(field(PHRASES).value).toBe("synergy\ngame changer");
    expect(field("Sample 2").value).toBe("The second sample.");
    expect(button("Clear voice")).toBeDefined();
  });

  it("offers the languages of RS-20, with Same as the post first", async () => {
    await show();
    await userEvent.click(combobox("Draft language (optional)"));
    const names = screen.getAllByRole("option").map((one) => one.textContent);
    expect(names).toHaveLength(25);
    expect(names.slice(0, 4)).toEqual([
      "Same as the post",
      "Arabic",
      "Chinese (Simplified)",
      "Chinese (Traditional)",
    ]);
  });

  it("says when the voice cannot be read, and can ask again", async () => {
    worker.failing = ["voice.get"];
    render(<VoiceSettings />);
    expect((await screen.findByRole("alert")).textContent).toContain("could not read");
    worker.failing = [];
    await press("Try again");
    expect(await screen.findByRole("button", { name: "Save voice" })).toBeDefined();
  });

  it("a damaged voice can be cleared", async () => {
    Object.assign(worker, { status: "damaged" });
    await show();
    expect(
      says("Your voice profile is damaged and cannot be read. Clear it and write it again."),
    ).toBe(true);
    expect(says(NO_VOICE)).toBe(false);
    await press("Clear voice");
    await userEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", { name: "Clear voice" }),
    );
    await tellChange();
    await waitFor(() => expect(says(NO_VOICE)).toBe(true));
  });
});

describe("saving", () => {
  it("sends all five fields, says what is set, and leaves nothing unsaved", async () => {
    await show();
    await choose("Tone (optional)", "Direct");
    await choose("Draft language (optional)", "German");
    await fill(EXPERTISE, "Trade.");
    await fill(PHRASES, "synergy\n\n deep dive ");
    await press("Add a sample");
    await fill("Sample 1", "My own words.");
    expect(says(UNSAVED)).toBe(true);
    await press("Save voice");
    expect(sent("voice.save")).toEqual([
      {
        ...{ v: 1, type: "voice.save" },
        voice: {
          ...{ tone: "direct", expertise: "Trade.", language: "de" },
          avoidPhrases: ["synergy", "deep dive"],
          samples: ["My own words."],
        },
      },
    ]);
    await tellChange();
    const line = "Tone, expertise, language, phrases to avoid and 1 sample set";
    expect(screen.getByRole("status").textContent).toBe(line);
    expect(says(UNSAVED)).toBe(false);
  });

  it("says that it is saving, and does so once", async () => {
    await show();
    await fill(EXPERTISE, "Trade.");
    let open = () => {};
    worker.wait = new Promise<void>((resolve) => (open = resolve));
    await press("Save voice");
    await press("Saving");
    expect(sent("voice.save")).toHaveLength(1);
    open();
    expect(await screen.findByRole("button", { name: "Save voice" })).toBeDefined();
  });

  it("a failure keeps the text, and it can be tried again", async () => {
    await show();
    await fill(EXPERTISE, "Trade.");
    worker.failing = ["voice.save"];
    await press("Save voice");
    expect(screen.getByRole("alert").textContent).toContain(NOT_SAVED);
    expect(field(EXPERTISE).value).toBe("Trade.");
    expect(says(UNSAVED)).toBe(true);
    worker.failing = [];
    await press("Save voice");
    expect(says(NOT_SAVED)).toBe(false);
    expect(says(UNSAVED)).toBe(false);
  });

  it("a sample that is too long is not sent, and nothing of it is lost (AC-022c)", async () => {
    has({ ...EMPTY, samples: ["Fine."] });
    await show();
    await press("Add a sample");
    await fill("Sample 2", "a".repeat(2_001));
    await press("Save voice");
    expect(says("This sample is too long. Shorten it to 2,000 characters.")).toBe(true);
    expect(document.activeElement).toBe(field("Sample 2"));
    expect(field("Sample 2").value).toHaveLength(2_001);
    expect(field("Sample 2").getAttribute("aria-invalid")).toBe("true");
    expect(sent("voice.save")).toEqual([]);
  });

  it.each([
    [EXPERTISE, "a".repeat(501), "This text is too long. Shorten it to 500 characters."],
    [PHRASES, "a\n".repeat(21), "Use up to 20 phrases."],
  ])("a fault in %s stands at the field", async (name, value, message) => {
    await show();
    await fill(name, value);
    await press("Save voice");
    expect(says(message)).toBe(true);
    expect(document.activeElement).toBe(field(name));
  });

  it("a change of another page does not replace what is being typed", async () => {
    await show();
    await tellChange();
    has(FULL);
    await tellChange();
    await waitFor(() => expect(field(EXPERTISE).value).toBe("Supply chains."));
    await fill(EXPERTISE, "Mine.");
    has({ ...FULL, expertise: "Theirs." });
    await tellChange();
    expect(field(EXPERTISE).value).toBe("Mine.");
  });
});

describe("samples", () => {
  it("there can be three, and a new one has the focus", async () => {
    await show();
    for (const number of [1, 2, 3]) {
      await press("Add a sample");
      expect(document.activeElement).toBe(field(`Sample ${number}`));
    }
    expect(screen.queryByRole("button", { name: "Add a sample" })).toBeNull();
  });

  it("removing one moves the focus to the next, or to the button that adds one", async () => {
    has(FULL);
    await show();
    await press("Remove sample 1");
    expect(field("Sample 1").value).toBe("The second sample.");
    expect(document.activeElement).toBe(field("Sample 1"));
    await press("Remove sample 1");
    expect(document.activeElement).toBe(button("Add a sample"));
    await press("Save voice");
    expect(sent("voice.save")[0]?.voice?.samples).toEqual([]);
  });
});

describe("Clear voice (AC-022d)", () => {
  const dialog = () => screen.getByRole("alertdialog", { name: "Clear your voice?" });
  const inDialog = (name: string) => within(dialog()).getByRole("button", { name });

  it("asks first, with the focus on Cancel", async () => {
    has(FULL);
    await show();
    await press("Clear voice");
    expect(document.activeElement).toBe(inDialog("Cancel"));
    await userEvent.click(inDialog("Cancel"));
    expect(sent("voice.delete")).toEqual([]);
    expect(document.activeElement).toBe(button("Clear voice"));
  });

  it("deletes the record and empties the form, also of what was not saved", async () => {
    has(FULL);
    await show();
    await fill(EXPERTISE, "Not saved.");
    await press("Clear voice");
    await userEvent.click(inDialog("Clear voice"));
    await tellChange();
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe(NO_VOICE));
    expect([field(EXPERTISE).value, field(PHRASES).value]).toEqual(["", ""]);
    expect(screen.queryByRole("textbox", { name: /Sample/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Clear voice" })).toBeNull();
    expect(document.activeElement).toBe(button("Save voice"));
  });

  it("a failure is said in the question, and everything stays", async () => {
    has(FULL);
    await show();
    worker.failing = ["voice.delete"];
    await press("Clear voice");
    await userEvent.click(inDialog("Clear voice"));
    expect(dialog().textContent).toContain("could not be deleted. Try again.");
    await userEvent.click(inDialog("Cancel"));
    expect(field(EXPERTISE).value).toBe("Supply chains.");
  });
});
