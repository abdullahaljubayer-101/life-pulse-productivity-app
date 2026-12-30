import { Compass } from "lucide-react";
import { ButtonLink } from "../components/button.tsx";
import { StateMessage } from "../components/state-message.tsx";
import { usePageTitle } from "./use-page-title.ts";

export function NotFoundPage() {
  usePageTitle("Not found");
  return (
    <main className="flex min-h-dvh flex-col justify-center">
      <h1 className="sr-only">Not found</h1>
      <StateMessage icon={Compass} title="This page does not exist" text="The address may have a typing mistake.">
        <ButtonLink to="/home">Go to Home</ButtonLink>
      </StateMessage>
    </main>
  );
}
