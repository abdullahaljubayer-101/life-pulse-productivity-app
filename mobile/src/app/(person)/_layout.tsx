import { accountTexts } from "@life-pulse/shared";
import { Redirect, Stack } from "expo-router";
import { CloudOff } from "lucide-react-native";
import { useEffect } from "react";
import { View } from "react-native";
import { Button } from "../../components/button.tsx";
import { Loading } from "../../components/loading.tsx";
import { ProblemBar } from "../../components/problem-bar.tsx";
import { StateMessage } from "../../components/state-message.tsx";
import { usePageOptions } from "../../components/dark-clock.ts";
import { useOpenedReminder, useReminders } from "../../features/notifications/use-reminders.ts";
import { phone } from "../../features/offline/phone.ts";
import { PlansProvider } from "../../features/plans/plans-provider.tsx";
import { OthersFirst } from "../../features/session/others-first.tsx";
import { showTheme } from "../../features/session/theme.ts";
import { ProfileContext, useProfile, useSession } from "../../features/session/use-session.ts";

/** Holds every page that belongs to a person, and sends everybody else away. */
export default function PersonLayout() {
  const { data, error, isFetching, refetch } = useSession();
  const pageOptions = usePageOptions();
  const theme = data?.profile?.theme;
  useEffect(() => {
    if (theme) showTheme(theme);
  }, [theme]);

  if (data?.profile && phone.open) {
    return (
      <ProfileContext value={data.profile}>
        <PlansProvider profile={data.profile} open={phone.open}>
          <Stack screenOptions={pageOptions} />
          <ProblemBar />
          <Reminders />
        </PlansProvider>
      </ProfileContext>
    );
  }
  if (data?.inTheWay) return <OthersFirst count={data.inTheWay} />;
  if (data && !data.profile) return <Redirect href={data.farewell ? "/" : "/login"} />;
  return (
    <View className="flex-1 items-center justify-center bg-background p-4">
      {/* Shows at once that something is going on, because the API needs up to 3 seconds when it has to start first. */}
      {isFetching || !error ? (
        <Loading text={accountTexts.wakingUp} />
      ) : (
        <StateMessage icon={CloudOff} title="Life Pulse cannot open" text={error.message}>
          <Button title="Try again" onPress={() => void refetch()} />
        </StateMessage>
      )}
    </View>
  );
}

/** Shows nothing. It is a component because it needs somebody who is logged in. */
function Reminders() {
  useReminders(useProfile());
  useOpenedReminder();
  return null;
}
