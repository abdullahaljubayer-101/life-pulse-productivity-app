import { useRouter, type Href } from "expo-router";
import { Plus } from "lucide-react-native";
import { View } from "react-native";
import { Button } from "./button.tsx";

/** Above a list, leads to the form for something new. */
export function AddLink({ title, href }: { title: string; href: Href }) {
  const router = useRouter();
  // The space is around the button and not a margin of it, because `max-w-full` does not count margins.
  return (
    <View className="px-1">
      <Button title={title} icon={Plus} role="link" onPress={() => router.push(href)} className="self-start" />
    </View>
  );
}
