import { usePathname, useRouter } from "expo-router";
import { Pressable, View } from "react-native";
import { AppText } from "./app-text.tsx";

const tabs = [
  { href: "/todos", name: "Today" },
  { href: "/calendar", name: "Calendar" },
  { href: "/projects", name: "Projects" },
  { href: "/habits", name: "Habits" },
] as const;

/** The four views that share the place "To-dos" in the bottom bar. */
export function DayTabs({ on }: { on: "block" | "quiet" }) {
  const router = useRouter();
  const pathname = usePathname();
  const looks =
    on === "block"
      ? { border: "border-on-block", here: "bg-on-block", text: "block", textHere: "white" }
      : { border: "border-text", here: "bg-text", text: "text", textHere: "inverse" };

  return (
    <View accessibilityRole="tablist" className="flex-row flex-wrap gap-1.5">
      {tabs.map(({ href, name }) => {
        const isHere = pathname === href;
        return (
          <Pressable
            key={href}
            accessibilityRole="tab"
            testID={`view-${name}`}
            accessibilityState={{ selected: isHere }}
            onPress={() => router.navigate(href)}
            className={`min-h-touch justify-center rounded-full border-2 px-3 active:opacity-80 ${looks.border} ${isHere ? looks.here : ""}`}
          >
            <AppText
              weight="semibold"
              color={(isHere ? looks.textHere : looks.text) as "white" | "block" | "inverse" | "text"}
              className="text-sm"
            >
              {name}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}
