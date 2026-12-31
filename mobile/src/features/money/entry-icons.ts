import type { EntryPicture } from "@life-pulse/shared";
import { ArrowDownLeft, Bus, House, ShoppingBag, Smartphone, Ticket, Utensils, type LucideIcon } from "lucide-react-native";

export const entryIcons: Record<EntryPicture, LucideIcon> = {
  food: Utensils,
  home: House,
  transport: Bus,
  fun: Ticket,
  phone: Smartphone,
  income: ArrowDownLeft,
  other: ShoppingBag,
};
