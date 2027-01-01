import { accountTexts } from "@life-pulse/shared";
import { LogOutButton } from "./log-out-button.tsx";
import { useProfile } from "./use-session.ts";

/** Above every page of the demo, so nobody takes it for a real account. */
export function DemoBar() {
  const { demo, timeZone } = useProfile();
  if (!demo) return null;
  return (
    <aside
      aria-label="Demo"
      className="-mx-4 -mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 bg-text px-5 py-2.5 text-background md:mx-0 md:mt-0 md:rounded-block"
    >
      <p className="min-w-[min(100%,9rem)] grow basis-0 text-sm">{(demo.isGuest ? accountTexts.guestUntil : accountTexts.demoEnds)(demo.endsAt, timeZone)}</p>
      <LogOutButton look="inverted" />
    </aside>
  );
}
