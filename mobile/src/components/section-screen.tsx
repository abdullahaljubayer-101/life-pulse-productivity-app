import { sections, type SectionKey } from "@life-pulse/shared";
import { Hammer } from "lucide-react-native";
import type { ReactNode } from "react";
import { PageHeader } from "./page-header.tsx";
import { Page } from "./page.tsx";
import { StateMessage } from "./state-message.tsx";

/** The parts that have no pages yet. */
type NotBuilt = Extract<SectionKey, "groups">;

/** Holds the place of a part that is not built yet, and says so. */
export function SectionScreen({ section, children }: { section: NotBuilt; children?: ReactNode }) {
  const { name, color, soon } = sections[section];
  return (
    <Page header={<PageHeader title={name} color={color} />}>
      <StateMessage icon={Hammer} title="Not built yet" text={soon}>
        {children}
      </StateMessage>
    </Page>
  );
}
