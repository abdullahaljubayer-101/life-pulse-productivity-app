import { useRouter } from "expo-router";
import { Search } from "lucide-react-native";
import { Pressable } from "react-native";
import type { IconColor } from "./use-colors.ts";
import { Icon } from "./icon.tsx";

/** Opens the search, from the top of a page. */
export function HeaderSearch({ color = "onBlock" }: { color?: IconColor }) {
  const router = useRouter();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel="Search"
      testID="open-search"
      onPress={() => router.push("/search")}
      className="-my-1 -mr-2 size-11 items-center justify-center active:opacity-70"
    >
      <Icon icon={Search} color={color} />
    </Pressable>
  );
}
