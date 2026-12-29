/** Every variant and state of the form components. Hover and focus are real browser states. */
import { useState } from "react";
import { Checkbox } from "@/shared/ui/checkbox";
import { Field } from "@/shared/ui/field";
import { Input } from "@/shared/ui/input";
import { RadioGroup } from "@/shared/ui/radio-group";
import { Select } from "@/shared/ui/select";
import { Textarea } from "@/shared/ui/textarea";
import { Group, LONG_WORD } from "./parts";

const MODES = [
  {
    value: "in-page",
    title: "In LinkedIn's page",
    description: "Luddy adds one small control beside each comment box.",
  },
  {
    value: "side-panel",
    title: "Side panel only",
    description: "Luddy cannot see the page. You paste or select the text.",
  },
  {
    value: "none",
    title: "Another place",
    description: "Not in this version of Luddy.",
    isDisabled: true,
  },
];
const STORAGE = [
  { value: "stored", title: "Keep it on this device" },
  { value: "session", title: "Forget it when Chrome closes" },
];
const TONES = ["Warm", "Direct", "Formal", "Conversational", "Curious"].map((label) => ({
  value: label.toLowerCase(),
  label,
}));
const DRAFT = "The point about small teams rings true. [your own example] How did you decide?";

const Fields = () => (
  <Group name="field">
    <Field label="Model" description="The name that the provider uses.">
      <Input defaultValue="a-model" />
    </Field>
    <Field label="Model" isOptional orientation="horizontal" description="Beside its control.">
      <Input placeholder="a-model" />
    </Field>
    <Field label="Address" error="Enter an address that starts with https://.">
      <Input defaultValue="models.example.invalid" />
    </Field>
    <Field label="Model" isDisabled description="Connect an AI first.">
      <Input defaultValue="a-model" />
    </Field>
    <Field label={LONG_WORD.repeat(2)} error={LONG_WORD.repeat(2)}>
      <Input />
    </Field>
  </Group>
);

const Secrets = () => (
  <Group name="input-secret">
    <Field label="API key" description="Luddy never shows it again after you save.">
      <Input variant="secret" defaultValue="made-up-value" />
    </Field>
    <Field label="Search key" error="Enter a key.">
      <Input variant="secret" />
    </Field>
  </Group>
);

const Textareas = () => {
  const [draft, setDraft] = useState(DRAFT);
  return (
    <Group name="textarea">
      <Field label="Post text">
        <Textarea placeholder="Paste the text of a post" />
      </Field>
      <Field label="Draft">
        <Textarea
          variant="draft"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
        />
      </Field>
      <Field label="Long draft">
        <Textarea variant="draft" value={DRAFT.repeat(12)} onChange={() => undefined} />
      </Field>
      <Field label="Draft in Arabic">
        <Textarea variant="draft" value="مرحبا، هذه مسودة قصيرة." onChange={() => undefined} />
      </Field>
      <Field label="Draft that Luddy is changing">
        <Textarea variant="draft" isBusy value={DRAFT} onChange={() => undefined} />
      </Field>
      <Field
        label="Writing sample"
        error="This sample is too long. Shorten it to 2,000 characters."
      >
        <Textarea defaultValue={DRAFT} />
      </Field>
      <Field label="Writing sample" isDisabled description="Agree to the notice first.">
        <Textarea />
      </Field>
    </Group>
  );
};

const Radios = () => {
  const [mode, setMode] = useState("");
  const [chosen, setChosen] = useState("side-panel");
  const [storage, setStorage] = useState("stored");
  return (
    <Group name="radio-group">
      <Field label="Where should Luddy appear?" isGroup>
        <RadioGroup variant="choice" options={MODES} value={mode} onValueChange={setMode} />
      </Field>
      <Field label="Where should Luddy appear now?" isGroup>
        <RadioGroup variant="choice" options={MODES} value={chosen} onValueChange={setChosen} />
      </Field>
      <Field label="Where should Luddy keep the key?" isGroup>
        <RadioGroup options={STORAGE} value={storage} onValueChange={setStorage} />
      </Field>
      <Field label="Choice that is missing" isGroup error="Choose one of the two.">
        <RadioGroup options={STORAGE} value="" onValueChange={() => undefined} />
      </Field>
    </Group>
  );
};

const Checkboxes = () => (
  <Group name="checkbox">
    <Checkbox>Claim 1: the market grew by a tenth</Checkbox>
    <Checkbox defaultChecked>Claim 2: small teams ship more often</Checkbox>
    <Checkbox disabled aria-describedby="checkbox-reason">
      Claim 3: remote work costs less
    </Checkbox>
    <p id="checkbox-reason" className="text-sm text-muted-foreground">
      Claim 3 has no source, so it cannot be used.
    </p>
  </Group>
);

const Selects = () => {
  const [tone, setTone] = useState("");
  return (
    <Group name="select">
      <Field label="Tone">
        <Select
          options={TONES}
          value={tone}
          onValueChange={setTone}
          placeholder="Same as the post"
        />
      </Field>
      <Field label="Tone of a reply" error="Choose a tone.">
        <Select options={TONES} value="warm" onValueChange={() => undefined} />
      </Field>
      <Field label="Tone of a comment" isDisabled description="Connect an AI first.">
        <Select options={TONES} value="direct" onValueChange={() => undefined} />
      </Field>
    </Group>
  );
};

export const FormsSection = () => (
  <>
    <Fields />
    <Secrets />
    <Textareas />
    <Radios />
    <Checkboxes />
    <Selects />
  </>
);
