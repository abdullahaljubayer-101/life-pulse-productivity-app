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

/** Without a `form`, this part is not built yet. */
const kinds: { key: SectionKey; name: string; form?: Href }[] = [
  { key: "todos", name: "To-do", form: "/todos/new" },
  { key: "projects", name: "Project", form: "/projects/new" },
  { key: "habits", name: "Habit", form: "/habits/new" },
  { key: "money", name: "Income or spending", form: "/money/new" },
  { key: "groups", name: "Group" },
];

export default function AddScreen() {
  const router = useRouter();
  /** The list is opened below the form, so somebody who has added something then sees it there. */
  const open = (key: SectionKey, form?: Href) => {
    router.navigate(`/${key}`);
    if (form) router.push(form);
  };
  return (
    <Page header={<PageHeader title="Add" color="quietSurface" about="What do you want to add?" />}>
      {kinds.map(({ key, name, form }) => {
        const { color } = sections[key];
        return (
          <Pressable
            key={key}
            accessibilityRole="link"
            onPress={() => open(key, form)}
            className={`min-h-16 flex-row items-center gap-4 rounded-block px-5 py-3 active:opacity-90 ${blockColors[color]}`}
          >
            <Icon icon={sectionIcons[key]} color={iconOn(color)} />
            <AppText weight="semibold" color={textOn(color)} className="flex-1 text-lg">
              {name}
            </AppText>
            {!form && (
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
