import { accountTexts } from "@life-pulse/shared";
import { DoorOpen } from "lucide-react";
import { useLocation } from "react-router";
import { buttonClass } from "../components/button-look.ts";
import { StateMessage } from "../components/state-message.tsx";
import type { PageState } from "../features/session/use-session.ts";
import { usePageTitle } from "./use-page-title.ts";

/** Where a guest of a demo gets after leaving, and with an address that is not for guests. */
export function GuestOverPage() {
  usePageTitle("Guest");
  const here = useLocation();
  const { notice } = (here.state ?? {}) as PageState;
  return (
    <main className="flex min-h-dvh flex-col justify-center">
      <h1 className="sr-only">Guest</h1>
      <StateMessage icon={DoorOpen} title="Your visit is over" text={(here.pathname === "/" && notice) || accountTexts.guestOver} isNews>
        {/* The pages of the main person are another part of the app, so the browser loads it again. */}
        <a href="/" className={buttonClass("primary")}>
          Go to the start page
        </a>
      </StateMessage>
    </main>
  );
}
