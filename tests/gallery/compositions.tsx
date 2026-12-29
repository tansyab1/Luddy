/** Every state of DestinationLine and SourceText. */
import { type ComponentProps, useState } from "react";
import { DestinationLine } from "@/shared/ui/destination-line";
import { SourceText } from "@/shared/ui/source-text";
import { Group, LONG_WORD } from "./parts";

const nothing = () => undefined;
const LINES: ComponentProps<typeof DestinationLine>["line"][] = [
  { text: "Sends to OpenAI, gpt-model, including its web search.", icons: ["cloud"] },
  { text: "Stays on this device: Ollama, llama:8b.", icons: ["device"] },
  {
    text: "Ollama, llama:8b, runs on this device. Search queries leave it and go to Tavily.",
    icons: ["device", "cloud"],
  },
  {
    text: `Sends to ${"models.".repeat(12)}example.invalid, ${LONG_WORD}. No web search: claims only.`,
    icons: ["cloud"],
  },
  { text: "No AI connected. Nothing can be sent.", icons: ["unset"] },
];
const POST =
  "Small teams ship more often. In our last survey, teams with fewer than ten people released twice as often as larger ones, and they said that fewer handovers were the reason, not longer hours.";
const post = { name: "post", label: "Post text", value: POST };

const Folding = () => {
  const [isFolded, setFolded] = useState(true);
  return (
    <SourceText
      origin="page"
      isFolded={isFolded}
      isShortened
      fields={[post]}
      onFieldChange={nothing}
      onEdit={() => setFolded(false)}
      noteId="note-page"
    />
  );
};

export const CompositionsSection = () => (
  <>
    <Group name="destination-line">
      {LINES.map((line, index) => (
        <DestinationLine key={line.text} id={`line-${index}`} line={line} onChange={nothing} />
      ))}
    </Group>
    <Group name="source-text">
      <Folding />
      <SourceText
        origin="pasted"
        fields={[
          { ...post, value: "", error: "Add the post text first." },
          { name: "comments", label: "Other visible comments", value: "", isOptional: true },
        ]}
        onFieldChange={nothing}
        onEdit={nothing}
        noteId="note-empty"
      />
      <SourceText
        origin="selection"
        isTooLong
        fields={[post]}
        onFieldChange={nothing}
        onEdit={nothing}
        noteId="note-long"
      />
    </Group>
  </>
);
