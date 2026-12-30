import type { SectionKey } from "@life-pulse/shared";
import { CalendarDays, Flame, Folder, ListChecks, Users, Wallet, type LucideIcon } from "lucide-react-native";

export const sectionIcons: Record<SectionKey, LucideIcon> = {
  todos: ListChecks,
  calendar: CalendarDays,
  projects: Folder,
  habits: Flame,
  groups: Users,
  money: Wallet,
};
