import { sections, type SectionKey } from "@life-pulse/shared";
import { useRouter } from "expo-router";
import { ArrowRight } from "lucide-react-native";
import { Pressable } from "react-native";
import { AppText } from "../../../components/app-text.tsx";
import { blockColors, iconOn, textOn } from "../../../components/block-colors.ts";
import { Icon } from "../../../components/icon.tsx";
import { PageHeader } from "../../../components/page-header.tsx";
import { Page } from "../../../components/page.tsx";
import { sectionIcons } from "../../../components/section-icons.ts";

const kinds: { key: SectionKey; name: string }[] = [
  { key: "todos", name: "To-do" },
  { key: "projects", name: "Project" },
  { key: "habits", name: "Habit" },
  { key: "money", name: "Income or spending" },
  { key: "groups", name: "Group" },
];

export default function AddScreen() {
  const router = useRouter();
  const header = (
    <PageHeader title="Add" color="quietSurface">
      <AppText>You cannot add anything yet. Choose a part to see what it will do.</AppText>
    </PageHeader>
  );
  return (
    <Page header={header}>
      {kinds.map(({ key, name }) => {
        const { color } = sections[key];
        return (
          <Pressable
            key={key}
            accessibilityRole="link"
            onPress={() => router.navigate(`/${key}`)}
            className={`min-h-16 flex-row items-center gap-4 rounded-block px-5 py-3 active:opacity-90 ${blockColors[color]}`}
          >
            <Icon icon={sectionIcons[key]} color={iconOn(color)} />
            <AppText weight="semibold" color={textOn(color)} className="grow text-lg">
              {name}
            </AppText>
            <Icon icon={ArrowRight} size={20} color={iconOn(color)} />
          </Pressable>
        );
      })}
    </Page>
  );
}
