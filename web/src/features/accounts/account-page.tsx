import type { ReactNode } from "react";
import { useLocation } from "react-router";
import type { BlockColor } from "../../components/block-colors.ts";
import { ButtonLink } from "../../components/button.tsx";
import { Notice } from "../../components/notice.tsx";
import { PageHeader } from "../../components/page-header.tsx";
import { StateMessage } from "../../components/state-message.tsx";
import { WelcomeArt } from "../../components/welcome-art.tsx";
import { UserCheck } from "lucide-react";
import { usePageTitle } from "../../app/use-page-title.ts";
import { useSession, type PageState } from "../session/use-session.ts";

interface AccountPageProps {
  title: string;
  color: BlockColor;
  /** Also for somebody who has an account already, like an invite link. */
  isForAll?: boolean;
  children: ReactNode;
}

/** The frame of sign-up, log-in and a forgotten password. A demo visitor may use them, somebody with an account has no need to. */
export function AccountPage({ title, color, isForAll = false, children }: AccountPageProps) {
  usePageTitle(title);
  const { notice } = (useLocation().state ?? {}) as PageState;
  const profile = useSession().data?.profile;

  return (
    <main className="mx-auto grid min-h-dvh max-w-5xl grid-cols-1 content-start gap-6 p-4 md:grid-cols-2 md:content-center md:items-center md:gap-12 md:p-8">
      <WelcomeArt className="hidden md:grid" />
      <div className="flex min-w-0 flex-col gap-5">
        <PageHeader title={title} color={color} back={isForAll && profile ? { to: "/groups", name: "Groups" } : { to: "/", name: "Start" }} />
        {profile && !profile.demo && !isForAll ? (
          <StateMessage icon={UserCheck} title={`You are logged in as ${profile.name}`} text="To use another account, log out in the settings first.">
            <ButtonLink to="/home">Open Life Pulse</ButtonLink>
          </StateMessage>
        ) : (
          <>
            {notice && <Notice>{notice}</Notice>}
            {children}
          </>
        )}
      </div>
    </main>
  );
}
