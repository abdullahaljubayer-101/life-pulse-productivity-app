import { useRouter } from "expo-router";
import { Video } from "lucide-react-native";
import { Button } from "../../../components/button.tsx";
import { SectionScreen } from "../../../components/section-screen.tsx";

export default function GroupsScreen() {
  const router = useRouter();
  return (
    <SectionScreen section="groups">
      <Button title="Calls on this phone" icon={Video} look="outline" role="link" onPress={() => router.push("/calls")} />
    </SectionScreen>
  );
}
