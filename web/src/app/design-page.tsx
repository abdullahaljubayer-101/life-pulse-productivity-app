import { sections } from "@life-pulse/shared";
import { CloudOff, Inbox, Pencil } from "lucide-react";
import { useState } from "react";
import { Block } from "../components/block.tsx";
import { Button } from "../components/button.tsx";
import { Loading } from "../components/loading.tsx";
import { PageHeader } from "../components/page-header.tsx";
import { ProgressBar } from "../components/progress-bar.tsx";
import { RoundCheck } from "../components/round-check.tsx";
import { StateMessage } from "../components/state-message.tsx";
import { Tag } from "../components/tag.tsx";
import { TextField } from "../components/text-field.tsx";
import { usePageTitle } from "./use-page-title.ts";

/** All building blocks on one page, to look at them in both themes. */
export function DesignPage() {
  usePageTitle("Building blocks");
  const [taps, setTaps] = useState(0);
  const [isDone, setIsDone] = useState(false);
  const [name, setName] = useState("");
  const count = () => setTaps((before) => before + 1);

  return (
    <>
      <PageHeader title="Building blocks" color="projects">
        <p>The pieces that every page is made of. Everything here is an example and not your data.</p>
      </PageHeader>

      <Part title="Blocks">
        <div className="grid grid-pair gap-2.5 lg:grid-cols-3">
          {Object.values(sections).map(({ name, color }) => (
            <Block key={name} color={color} className="flex min-h-28 flex-col justify-between">
              <span className="font-medium">{name}</span>
              <span className="text-4xl font-semibold">{color === "money" ? "৳199" : "3/5"}</span>
            </Block>
          ))}
        </div>
      </Part>

      <Part title="Buttons">
        <div className="flex flex-wrap items-center gap-2.5">
          <Button onClick={count}>Primary</Button>
          <Button look="outline" onClick={count}>
            Outline
          </Button>
          <Button look="quiet" onClick={count}>
            Quiet
          </Button>
          <Button disabled>Switched off</Button>
        </div>
        <Block color="habits" className="flex flex-wrap items-center gap-2.5">
          <Button look="block-primary" onClick={count}>
            On a block
          </Button>
          <Button look="block-outline" onClick={count}>
            On a block
          </Button>
        </Block>
        <p role="status" className="text-quiet-text">
          {taps === 1 ? "Tapped once" : `Tapped ${taps} times`}
        </p>
      </Part>

      <Part title="To-do">
        <RoundCheck label="Buy groceries" detail="4:00 pm, Home" checked={isDone} onChange={setIsDone} />
        <div className="flex flex-wrap gap-2">
          <Tag color="habits">High</Tag>
          <Tag color="quietSurface">Low</Tag>
        </div>
      </Part>

      <Part title="Progress">
        <Block color="money" className="flex flex-col gap-3">
          <ProgressBar label="Example: spent of the budget" share={0.72} />
          <span>৳14,350 of ৳20,000 spent</span>
        </Block>
      </Part>

      <Part title="Inputs">
        <div className="grid gap-4 lg:grid-cols-2">
          <TextField
            label="Name"
            placeholder="Nadia"
            hint="Your friends see this name."
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <TextField label="Email" defaultValue="nadia@example" error="Please enter a whole email address." type="email" />
        </div>
      </Part>

      <Part title="When there is nothing to show">
        <Block color="quietSurface">
          <Loading text="Loading" />
        </Block>
        <div className="grid lg:grid-cols-3">
          <StateMessage icon={Inbox} title="Nothing here" text="An empty list says what will be here.">
            <Button look="quiet" onClick={count}>
              <Pencil aria-hidden size={18} />
              Add the first one
            </Button>
          </StateMessage>
          <StateMessage icon={CloudOff} title="No internet" text="Without internet, the page says so." />
        </div>
      </Part>
    </>
  );
}

function Part({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3 pt-2">
      <h2 className="text-xl font-semibold">{title}</h2>
      {children}
    </section>
  );
}
