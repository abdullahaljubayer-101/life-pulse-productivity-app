import { accountTexts } from "@life-pulse/shared";
import { useLocation } from "react-router";
import { ButtonLink } from "../components/button.tsx";
import { Notice } from "../components/notice.tsx";
import { WelcomeArt } from "../components/welcome-art.tsx";
import { TryDemo } from "../features/session/try-demo.tsx";
import { useSession, type PageState } from "../features/session/use-session.ts";
import { usePageTitle } from "./use-page-title.ts";

export function WelcomePage() {
  usePageTitle("Welcome");
  const { notice } = (useLocation().state ?? {}) as PageState;
  const profile = useSession().data?.profile;

  return (
    <main className="mx-auto grid min-h-dvh max-w-5xl grid-cols-1 gap-6 p-4 md:grid-cols-2 md:items-center md:gap-12 md:p-8">
      <WelcomeArt />
      <div className="flex min-w-0 flex-col gap-4 px-2 pb-4">
        {notice && !profile && <Notice>{notice}</Notice>}
        <h1 className="text-5xl font-semibold tracking-tight">Life Pulse</h1>
        <p className="text-lg text-quiet-text">{accountTexts.tagline}</p>
        {profile ? (
          <>
            <ButtonLink to="/home" className="mt-2 min-h-14 text-lg">
              Open Life Pulse
            </ButtonLink>
            <p className="text-center text-sm text-quiet-text">
              {profile.demo ? "Your demo is still open." : `You are logged in as ${profile.name}.`}
            </p>
          </>
        ) : (
          <>
            <TryDemo />
            <div className="grid grid-pair gap-2.5">
              <ButtonLink to="/signup" look="groups" className="min-h-14">
                Sign up
              </ButtonLink>
              <ButtonLink to="/login" look="quiet" className="min-h-14">
                Log in
              </ButtonLink>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
