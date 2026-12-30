import { sections, type SectionKey } from "@life-pulse/shared";
import { Hammer } from "lucide-react-native";
import type { ReactNode } from "react";
import { DayTabs } from "./day-tabs.tsx";
import { PageHeader } from "./page-header.tsx";
import { Page } from "./page.tsx";
import { StateMessage } from "./state-message.tsx";

const withTabs: SectionKey[] = ["todos", "calendar", "projects", "habits"];

/** Holds the place of a part that is not built yet, and says so. */
export function SectionScreen({ section, children }: { section: SectionKey; children?: ReactNode }) {
  const { name, color, soon } = sections[section];
  const header = (
    <PageHeader title={name} color={color}>
      {withTabs.includes(section) && <DayTabs on={color === "quietSurface" ? "quiet" : "block"} />}
    </PageHeader>
  );
  return (
    <Page header={header}>
      <StateMessage icon={Hammer} title="Not built yet" text={soon}>
        {children}
      </StateMessage>
    </Page>
  );
}
