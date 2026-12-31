import { Flame } from "lucide-react";
import { Block } from "./block.tsx";
import { Logo } from "./logo.tsx";

/** The blocks of the first page. They only decorate, so screen readers skip them. */
export function WelcomeArt({ className = "" }: { className?: string }) {
  return (
    <div aria-hidden className={`grid grid-cols-2 gap-2.5 ${className}`}>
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
  );
}
