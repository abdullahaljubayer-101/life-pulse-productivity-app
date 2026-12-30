import { sections, type SectionKey } from "@life-pulse/shared";
import { Hammer } from "lucide-react";
import { DayTabs } from "../components/day-tabs.tsx";
import { PageHeader } from "../components/page-header.tsx";
import { StateMessage } from "../components/state-message.tsx";
import { usePageTitle } from "./use-page-title.ts";

const withTabs: SectionKey[] = ["todos", "calendar", "projects", "habits"];

/** Holds the place of a part that is not built yet, and says so. */
export function SectionPage({ section }: { section: SectionKey }) {
  const { name, color, soon } = sections[section];
  usePageTitle(name);

  return (
    <>
      <PageHeader title={name} color={color}>
        {withTabs.includes(section) && <DayTabs on={color === "quietSurface" ? "quiet" : "block"} />}
      </PageHeader>
      <StateMessage icon={Hammer} title="Not built yet" text={soon} />
    </>
  );
}
