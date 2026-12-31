import { entryAmount, entryDetail, entryTitle, pictureOf, type Day, type Entry } from "@life-pulse/shared";
import { useRouter } from "expo-router";
import { Pressable, View } from "react-native";
import { AppText } from "../../components/app-text.tsx";
import { Icon } from "../../components/icon.tsx";
import { useProfile } from "../session/use-session.ts";
import { entryIcons } from "./entry-icons.ts";

/** One line of a list. With `today`, it says its day too. */
export function EntryRow({ entry, today }: { entry: Entry; today?: Day }) {
  const router = useRouter();
  const { demo } = useProfile();
  const [title, amount] = [entryTitle(entry), entryAmount(entry)];
  const detail = [entryDetail(entry, today), entry.isSample && !demo && "Sample"].filter(Boolean).join(", ");
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={[title, amount, detail].filter(Boolean).join(", ")}
      onPress={() => router.push(`/money/${entry.id}`)}
      className="min-h-14 flex-row items-center gap-3 py-1.5 active:opacity-70"
    >
      <View className="size-10 items-center justify-center rounded-full bg-money">
        <Icon icon={entryIcons[pictureOf(entry)]} size={20} color="onBlock" />
      </View>
      {/* With big letters or a big amount, the amount goes below the title. */}
      <View className="flex-1 flex-row flex-wrap items-center justify-between gap-x-4">
        <View className="min-w-28 flex-1">
          <AppText weight="medium">{title}</AppText>
          {detail !== "" && (
            <AppText color="quiet" className="text-sm">
              {detail}
            </AppText>
          )}
        </View>
        <AppText weight="semibold">{amount}</AppText>
      </View>
    </Pressable>
  );
}
