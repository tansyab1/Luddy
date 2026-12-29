import { type ReactNode, type Ref, useId, useState } from "react";
import { errors } from "@/shared/i18n/en/errors";
import { providers } from "@/shared/i18n/en/providers";
import { Button } from "@/shared/ui/button";
import { CommandBlock } from "@/shared/ui/command-block";
import { Tabs } from "@/shared/ui/tabs";

const text = providers.originFix;

type Step = Readonly<{ words: string; command?: string }>;

/** The steps of architecture §7.3. They name this extension only, and open Ollama to nobody else. */
const stepsFor = (origin: string) =>
  ({
    macOS: [
      { words: text.macOS.look, command: "launchctl getenv OLLAMA_ORIGINS" },
      { words: text.macOS.set, command: `launchctl setenv OLLAMA_ORIGINS "${origin}"` },
      { words: text.macOS.restart },
    ],
    windows: [
      { words: text.windows.quit },
      { words: text.windows.open },
      { words: text.windows.set, command: origin },
      { words: text.windows.restart },
    ],
    linux: [
      { words: text.linux.open, command: "sudo systemctl edit ollama.service" },
      { words: text.linux.set, command: `[Service]\nEnvironment="OLLAMA_ORIGINS=${origin}"` },
      {
        words: text.linux.restart,
        command: "sudo systemctl daemon-reload && sudo systemctl restart ollama",
      },
    ],
  }) as const satisfies Record<string, readonly Step[]>;

type System = keyof ReturnType<typeof stepsFor>;

function thisSystem(): System {
  const agent = navigator.userAgent;
  if (agent.includes("Mac")) return "macOS";
  return agent.includes("Windows") ? "windows" : "linux";
}

const Steps = ({ steps }: { steps: readonly Step[] }) => (
  <ol className="flex flex-col gap-4">
    {steps.map(({ words, command }, index) => (
      <li key={words} className="flex gap-3">
        <span aria-hidden="true" className="shrink-0 text-muted-foreground tabular-nums">
          {index + 1}
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <p>{words}</p>
          {command && <CommandBlock label={text.command({ step: index + 1 })} command={command} />}
        </div>
      </li>
    ))}
  </ol>
);

type OriginFixProps = Readonly<{
  /** Gets the focus when the steps open. */
  headingRef: Ref<HTMLHeadingElement>;
  onTestAgain: () => void;
}>;

/** How to let Luddy, and only Luddy, use an Ollama that refuses it. */
export function OriginFix({ headingRef, onTestAgain }: OriginFixProps) {
  const id = useId();
  const [system, setSystem] = useState<string>(thisSystem);
  const origin = `chrome-extension://${chrome.runtime.id}`;
  const steps = stepsFor(origin);
  const tab = (value: System): Readonly<{ value: System; label: string; content: ReactNode }> => ({
    value,
    label: text[value].name,
    content: <Steps steps={steps[value]} />,
  });
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4 border-l border-primary pl-4">
      <h3 id={id} ref={headingRef} tabIndex={-1} className="font-semibold outline-none">
        {text.title}
      </h3>
      <p>{text.intro}</p>
      <CommandBlock label={text.setting} command={`OLLAMA_ORIGINS=${origin}`} />
      <p>{text.existing}</p>
      <p className="font-medium">{text.warning}</p>
      <Tabs
        aria-label={text.systems}
        items={[tab("macOS"), tab("windows"), tab("linux")]}
        value={system}
        onValueChange={setSystem}
      />
      <Button variant="outline" className="self-start" onClick={onTestAgain}>
        {errors.buttons.testAgain}
      </Button>
    </section>
  );
}
