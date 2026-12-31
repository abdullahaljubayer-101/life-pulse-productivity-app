import { useRouter, type Href } from "expo-router";
import { ChevronRight } from "lucide-react-native";
import { Pressable, View } from "react-native";
import { AppText } from "../../components/app-text.tsx";
import { Icon } from "../../components/icon.tsx";

/** Shows what is chosen, and opens the list to change it. */
export function SettingRow({ title, value, href }: { title: string; value: string; href: Href }) {
  const router = useRouter();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${title}, ${value}`}
      onPress={() => router.push(href)}
      className="min-h-14 flex-row items-center gap-3 rounded-block bg-quiet-surface px-5 py-3 active:opacity-80"
    >
      <View className="flex-1">
        <AppText weight="medium">{title}</AppText>
        <AppText color="quiet">{value}</AppText>
      </View>
      <Icon icon={ChevronRight} size={20} />
    </Pressable>
  );
}
