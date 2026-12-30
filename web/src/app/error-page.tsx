import { CircleAlert } from "lucide-react";
import { Button } from "../components/button.tsx";
import { StateMessage } from "../components/state-message.tsx";

/** For a mistake in our own code, so nobody ever sees an empty page. */
export function ErrorPage() {
  return (
    <main className="flex min-h-dvh flex-col justify-center">
      <h1 className="sr-only">Something went wrong</h1>
      <StateMessage icon={CircleAlert} title="Something went wrong" text="This page could not be shown. Loading it again often helps.">
        <Button onClick={() => window.location.reload()}>Load the page again</Button>
      </StateMessage>
    </main>
  );
}
