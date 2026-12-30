import { CircleAlert, Smartphone, Video } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Block } from "../components/block.tsx";
import { Loading } from "../components/loading.tsx";
import { PageHeader } from "../components/page-header.tsx";
import { Page } from "../components/page.tsx";
import { StateMessage } from "../components/state-message.tsx";
import { callsWorkHere, prepareCalls } from "../features/calls/calls.ts";

export default function CallsScreen() {
  return (
    <Page header={<PageHeader title="Calls" color="groups" withBack />}>
      {callsWorkHere() ? (
        <CallsHere />
      ) : (
        <StateMessage
          icon={Smartphone}
          title="Calls need the installed app"
          text="You have opened Life Pulse in Expo Go, and Expo Go cannot make calls. Everything else works here."
        />
      )}
    </Page>
  );
}

function CallsHere() {
  const [state, setState] = useState<"preparing" | "ready" | "failed">("preparing");

  useEffect(() => {
    prepareCalls().then(
      () => setState("ready"),
      () => setState("failed"),
    );
  }, []);

  if (state === "preparing") {
    return (
      <Block color="quietSurface">
        <Loading text="Getting sound and video ready" />
      </Block>
    );
  }
  return state === "ready" ? (
    <StateMessage
      icon={Video}
      title="Sound and video are ready"
      text="Calls can run on this phone. You can call a group as soon as groups are built."
    />
  ) : (
    <StateMessage icon={CircleAlert} title="Calls do not work here" text="Sound and video could not start on this phone." />
  );
}
