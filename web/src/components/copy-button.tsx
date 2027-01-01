import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "./button.tsx";

/** Copies a text, and says for a moment that it has worked. */
export function CopyButton({ text, name }: { text: string; name: string }) {
  const [state, setState] = useState<"copied" | "failed" | null>(null);
  useEffect(() => {
    if (state !== "copied") return;
    const timer = setTimeout(() => setState(null), 3000);
    return () => clearTimeout(timer);
  }, [state]);
  const copy = () => {
    navigator.clipboard.writeText(text).then(
      () => setState("copied"),
      () => setState("failed"),
    );
  };
  const Icon = state === "copied" ? Check : Copy;
  return (
    <>
      <Button onClick={copy}>
        <Icon aria-hidden size={18} />
        {state === "copied" ? "Copied" : name}
      </Button>
      <p role="status" className={state === "failed" ? "text-sm" : "sr-only"}>
        {state === "copied" && "Copied"}
        {state === "failed" && "Your browser does not allow this. Please copy it by hand."}
      </p>
    </>
  );
}
