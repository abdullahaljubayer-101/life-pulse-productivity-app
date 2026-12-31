import { CircleAlert, CloudOff } from "lucide-react";
import { useEffect, useState } from "react";
import { useRouteError } from "react-router";
import { Button } from "../components/button.tsx";
import { Loading } from "../components/loading.tsx";
import { StateMessage } from "../components/state-message.tsx";
import { Waiting } from "../components/waiting.tsx";
import { loadNewVersion, PageNotLoaded } from "./load-page.ts";

/** Nobody ever sees an empty page, also after a mistake in our own code. */
export function ErrorPage() {
  if (useRouteError() instanceof PageNotLoaded) return <MissingPage />;
  return (
    <Waiting>
      <StateMessage icon={CircleAlert} title="Something went wrong" text="This page could not be shown. Loading it again often helps.">
        <LoadAgain />
      </StateMessage>
    </Waiting>
  );
}

function MissingPage() {
  const [isStuck, setIsStuck] = useState(false);
  useEffect(() => {
    void loadNewVersion().then((isComing) => setIsStuck(!isComing));
  }, []);
  return (
    <Waiting>
      {isStuck ? (
        <StateMessage icon={CloudOff} title="This page could not be loaded" text="Please check your internet connection, and then load it again." isNews>
          <LoadAgain />
        </StateMessage>
      ) : (
        <Loading text="Loading" />
      )}
    </Waiting>
  );
}

const LoadAgain = () => <Button onClick={() => window.location.reload()}>Load the page again</Button>;
