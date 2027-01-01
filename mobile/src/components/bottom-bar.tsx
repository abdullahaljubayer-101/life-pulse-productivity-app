import { allUnread, sections, unreadLabel } from "@life-pulse/shared";
import { usePathname, useRouter, type Href } from "expo-router";
import { House, Plus, type LucideIcon } from "lucide-react-native";
import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useChats } from "../features/plans/use-plans.ts";
import { AppText } from "./app-text.tsx";
import { Icon } from "./icon.tsx";
import { sectionIcons } from "./section-icons.ts";
import { Unread } from "./unread.tsx";

/** Calendar, projects and habits are inside To-dos. */
const insideTodos = ["/todos", "/calendar", "/projects", "/habits"];

export function BottomBar() {
  const router = useRouter();
  const pathname = usePathname();
  const { bottom } = useSafeAreaInsets();
  const unread = allUnread(useChats().chats);

  return (
    <View
      accessibilityRole="tablist"
      className="flex-row items-center border-t border-line bg-background px-2 pt-2"
      style={{ paddingBottom: Math.max(bottom, 8) }}
    >
      <Place href="/home" name="Home" icon={House} isHere={pathname === "/home"} />
      <Place href="/todos" name={sections.todos.name} icon={sectionIcons.todos} isHere={insideTodos.includes(pathname)} />
      <View className="flex-1 items-center">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add"
          testID="place-add"
          onPress={() => router.navigate("/add")}
          className="size-14 items-center justify-center rounded-full bg-text active:opacity-80"
        >
          <Icon icon={Plus} size={26} color="background" />
        </Pressable>
      </View>
      <Place href="/groups" name={sections.groups.name} icon={sectionIcons.groups} isHere={pathname === "/groups"} unread={unread} />
      <Place href="/money" name={sections.money.name} icon={sectionIcons.money} isHere={pathname === "/money"} />
    </View>
  );
}

function Place({ href, name, icon, isHere, unread = 0 }: { href: Href; name: string; icon: LucideIcon; isHere: boolean; unread?: number }) {
  const router = useRouter();
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={unread > 0 ? `${name}, ${unreadLabel(unread)}` : name}
      testID={`place-${name}`}
      accessibilityState={{ selected: isHere }}
      onPress={() => router.navigate(href)}
      className="min-h-14 flex-1 items-center justify-center gap-1 active:opacity-70"
    >
      <Icon icon={icon} size={22} color={isHere ? "text" : "quietText"} />
      {/* Five places have to fit next to each other, so this text grows less than the others. */}
      <AppText
        maxFontSizeMultiplier={1.3}
        numberOfLines={1}
        weight={isHere ? "semibold" : "medium"}
        color={isHere ? "text" : "quiet"}
        className="text-xs"
      >
        {name}
      </AppText>
      {unread > 0 && (
        <View className="absolute left-1/2 top-0 ml-1">
          <Unread count={unread} />
        </View>
      )}
    </Pressable>
  );
}
