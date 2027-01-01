import { dayIn, type Profile } from "@life-pulse/shared";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { AppState } from "react-native";
import type { phone } from "../offline/phone.ts";
import { PlansContext } from "./use-plans.ts";

const minute = 60_000;

interface PlansProviderProps {
  profile: Profile;
  open: NonNullable<typeof phone.open>;
  children: ReactNode;
}

/** Gives the pages the plans of this person. At midnight all of them look again, because "today" is another day then. */
export function PlansProvider({ profile: { timeZone, currency }, open, children }: PlansProviderProps) {
  const now = useNewDay(timeZone);
  const value = useMemo(() => ({ ...open, viewer: { timeZone, currency, now }, today: dayIn(timeZone, now) }), [open, timeZone, currency, now]);
  return <PlansContext value={value}>{children}</PlansContext>;
}

/** A moment of today. It is a new one only when the day is another one. */
function useNewDay(timeZone: string): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const look = () => setNow((before) => (dayIn(timeZone, before) === dayIn(timeZone, new Date()) ? before : new Date()));
    const timer = setInterval(look, minute);
    const subscription = AppState.addEventListener("change", look);
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, [timeZone]);
  return now;
}
