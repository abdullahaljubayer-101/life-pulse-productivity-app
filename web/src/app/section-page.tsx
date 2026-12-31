import { sections, type SectionKey } from "@life-pulse/shared";
import { Hammer } from "lucide-react";
import { PageHeader } from "../components/page-header.tsx";
import { StateMessage } from "../components/state-message.tsx";
import { usePageTitle } from "./use-page-title.ts";

/** The parts that have no pages yet. */
type NotBuilt = Extract<SectionKey, "groups">;

/** Holds the place of a part that is not built yet, and says so. */
export function SectionPage({ section }: { section: NotBuilt }) {
  const { name, color, soon } = sections[section];
  usePageTitle(name);

  return (
    <>
      <PageHeader title={name} color={color} />
      <StateMessage icon={Hammer} title="Not built yet" text={soon} />
    </>
  );
}
