import { sections, type SectionKey } from "@life-pulse/shared";
import { useRouter, type Href } from "expo-router";
import { ArrowRight } from "lucide-react-native";
import { Pressable } from "react-native";
import { AppText } from "../../../components/app-text.tsx";
import { blockColors, iconOn, textOn } from "../../../components/block-colors.ts";
import { Icon } from "../../../components/icon.tsx";
import { PageHeader } from "../../../components/page-header.tsx";
import { Page } from "../../../components/page.tsx";
import { sectionIcons } from "../../../components/section-icons.ts";

const kinds: { key: SectionKey; name: string; href: Href; isSoon?: boolean }[] = [
  { key: "todos", name: "To-do", href: "/todos/new" },
  { key: "projects", name: "Project", href: "/projects/new" },
  { key: "habits", name: "Habit", href: "/habits", isSoon: true },
  { key: "money", name: "Income or spending", href: "/money", isSoon: true },
  { key: "groups", name: "Group", href: "/groups", isSoon: true },
];

export default function AddScreen() {
  const router = useRouter();
  return (
    <Page header={<PageHeader title="Add" color="quietSurface" about="What do you want to add?" />}>
      {kinds.map(({ key, name, href, isSoon }) => {
        const { color } = sections[key];
        return (
          <Pressable
            key={key}
            accessibilityRole="link"
            onPress={() => router.navigate(href)}
            className={`min-h-16 flex-row items-center gap-4 rounded-block px-5 py-3 active:opacity-90 ${blockColors[color]}`}
          >
            <Icon icon={sectionIcons[key]} color={iconOn(color)} />
            <AppText weight="semibold" color={textOn(color)} className="flex-1 text-lg">
              {name}
            </AppText>
            {isSoon && (
              <AppText color={textOn(color)} className="text-sm">
                Not built yet
              </AppText>
            )}
            <Icon icon={ArrowRight} size={20} color={iconOn(color)} />
          </Pressable>
        );
      })}
    </Page>
  );
}
