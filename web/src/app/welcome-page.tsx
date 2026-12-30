import { Flame } from "lucide-react";
import { Block } from "../components/block.tsx";
import { ButtonLink } from "../components/button.tsx";
import { Logo } from "../components/logo.tsx";
import { usePageTitle } from "./use-page-title.ts";

export function WelcomePage() {
  usePageTitle("Welcome");
  return (
    <main className="mx-auto grid min-h-dvh max-w-5xl gap-6 p-4 md:grid-cols-2 md:items-center md:gap-12 md:p-8">
      <div aria-hidden className="grid grid-cols-2 gap-2.5">
        <Block color="todos" className="col-span-2 flex h-72 items-center justify-center">
          <Logo height={140} on="block" />
        </Block>
        <Block color="habits" className="flex h-32 items-center justify-center">
          <Flame size={44} strokeWidth={2.2} />
        </Block>
        <Block color="money" className="flex h-32 items-center justify-center text-6xl font-semibold">
          ৳
        </Block>
      </div>
      <div className="flex flex-col gap-4 px-2 pb-4">
        <h1 className="text-5xl font-semibold tracking-tight">Life Pulse</h1>
        <p className="text-lg text-quiet-text">To-dos, money, habits and group plans in one app.</p>
        <ButtonLink to="/home" className="mt-2 min-h-14 text-lg">
          Look around
        </ButtonLink>
        <p className="text-balance text-center text-sm text-quiet-text">
          The new version is being built. Accounts and the demo are not ready yet.
        </p>
      </div>
    </main>
  );
}
