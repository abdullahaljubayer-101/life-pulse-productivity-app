import { dayIn, daysLeftText, planTexts, projectOrder, sections, type Project } from "@life-pulse/shared";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { Folder, Plus } from "lucide-react-native";
import { Pressable, View } from "react-native";
import { Answer } from "../../../components/answer.tsx";
import { AppText } from "../../../components/app-text.tsx";
import { blockColors, textOn } from "../../../components/block-colors.ts";
import { Button } from "../../../components/button.tsx";
import { DayTabs } from "../../../components/day-tabs.tsx";
import { Dots } from "../../../components/dots.tsx";
import { HeaderSearch } from "../../../components/header-search.tsx";
import { PageHeader } from "../../../components/page-header.tsx";
import { Page } from "../../../components/page.tsx";
import { StateMessage } from "../../../components/state-message.tsx";
import { projectsQuery } from "../../../features/plans/plans.ts";
import { useProfile } from "../../../features/session/use-session.ts";

export default function ProjectsScreen() {
  const router = useRouter();
  const { name, color } = sections.projects;
  const header = (
    <PageHeader title={name} color={color} action={<HeaderSearch />}>
      <DayTabs on="block" />
    </PageHeader>
  );
  return (
    <Page header={header}>
      <Button title="Add a project" icon={Plus} role="link" onPress={() => router.push("/projects/new")} className="mx-1 self-start" />
      <Answer question={useQuery(projectsQuery)}>
        {({ projects }) =>
          projects.length === 0 ? (
            <StateMessage icon={Folder} title="No projects yet" text={planTexts.noProjects} />
          ) : (
            [...projects].sort(projectOrder).map((project) => <ProjectBlock key={project.id} project={project} />)
          )
        }
      </Answer>
    </Page>
  );
}

function ProjectBlock({ project }: { project: Project }) {
  const { id, name, deadline, finishedAt, doneCount, todoCount, isSample } = project;
  const router = useRouter();
  const { timeZone, demo } = useProfile();
  const isFinished = finishedAt !== null;
  const color = isFinished ? "quietSurface" : "projects";
  const facts = [
    isFinished ? "Finished" : deadline && daysLeftText(deadline, dayIn(timeZone, new Date())),
    isSample && !demo && "Sample",
  ].filter(Boolean);
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={[name, `${doneCount} of ${todoCount} done`, ...facts].join(", ")}
      onPress={() => router.push(`/projects/${id}`)}
      className={`gap-2 rounded-block p-5 active:opacity-90 ${blockColors[color]}`}
    >
      <View className="flex-row flex-wrap items-center justify-between gap-x-4">
        <AppText weight="semibold" color={textOn(color)} className="shrink text-lg">
          {name}
        </AppText>
        <AppText color={textOn(color)} className="text-sm">
          {facts.join(", ")}
        </AppText>
      </View>
      <AppText maxFontSizeMultiplier={1.6} weight="semibold" color={textOn(color)} className="text-4xl">
        {`${doneCount}/${todoCount}`}
      </AppText>
      {!isFinished && todoCount > 0 && <Dots done={doneCount} all={todoCount} />}
    </Pressable>
  );
}
