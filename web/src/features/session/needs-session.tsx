import { accountTexts } from "@life-pulse/shared";
import { CloudOff } from "lucide-react";
import { useEffect } from "react";
import { Navigate, Outlet, useLocation } from "react-router";
import { isGuestTab } from "../../api/client.ts";
import { Button } from "../../components/button.tsx";
import { Loading } from "../../components/loading.tsx";
import { StateMessage } from "../../components/state-message.tsx";
import { Waiting } from "../../components/waiting.tsx";
import { showTheme } from "./theme.ts";
import { ProfileContext, useSession, type PageState } from "./use-session.ts";

/** Holds every page that belongs to a person, and sends everybody else to the log-in. */
export function NeedsSession() {
  const { data, error, isFetching, refetch } = useSession();
  const { pathname } = useLocation();
  // The next person on this device may like another theme. A guest gets the one of the main person in this browser.
  const theme = data && !isGuestTab() && (data.profile?.theme ?? "system");
  useEffect(() => {
    if (theme) showTheme(theme);
  }, [theme]);

  if (data?.profile) {
    return (
      <ProfileContext value={data.profile}>
        <Outlet />
      </ProfileContext>
    );
  }
  if (data?.farewell) return <Navigate to="/" replace state={{ notice: data.farewell } satisfies PageState} />;
  if (data) {
    return <Navigate to="/login" replace state={{ notice: accountTexts.sessionOver, from: pathname } satisfies PageState} />;
  }
  return (
    <Waiting>
      {/* Shows at once that something is going on, because the API needs up to 3 seconds when it has to start first. */}
      {isFetching || !error ? (
        <Loading text={accountTexts.wakingUp} />
      ) : (
        <StateMessage icon={CloudOff} title="Life Pulse cannot open" text={error.message} isNews>
          <Button onClick={() => void refetch()}>Try again</Button>
        </StateMessage>
      )}
    </Waiting>
  );
}
