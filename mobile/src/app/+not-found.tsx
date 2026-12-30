import { useRouter } from "expo-router";
import { Compass } from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button } from "../components/button.tsx";
import { StateMessage } from "../components/state-message.tsx";

/** A link from outside can have a typing mistake, or be for a newer app. */
export default function NotFoundScreen() {
  const router = useRouter();
  return (
    <SafeAreaView className="flex-1 justify-center bg-background">
      <StateMessage icon={Compass} title="This page does not exist" text="The link may have a typing mistake.">
        <Button title="Go to Home" role="link" onPress={() => router.replace("/home")} />
      </StateMessage>
    </SafeAreaView>
  );
}
