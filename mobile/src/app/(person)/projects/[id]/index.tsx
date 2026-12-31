import {
  dayIn, daysLeftText, longDayText, planTexts, projectListsOf, projectSchema, type ChangeProject, type Project, type Todo,
} from "@life-pulse/shared";
import { useMutation } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ListPlus, Pencil, Plus } from "lucide-react-native";
import { View } from "react-native";
import { sendToApi } from "../../../../api/client.ts";
import { Answer } from "../../../../components/answer.tsx";
import { AppText } from "../../../../components/app-text.tsx";
import { Button } from "../../../../components/button.tsx";
import { Dots } from "../../../../components/dots.tsx";
import { ErrorText } from "../../../../components/error-text.tsx";
import { PageHeader } from "../../../../components/page-header.tsx";
import { Page } from "../../../../components/page.tsx";
import { StateMessage } from "../../../../components/state-message.tsx";
import { projectQuery, useRefreshPlans } from "../../../../features/plans/plans.ts";
import { useCalmTodos, usePlans } from "../../../../features/plans/use-plans.ts";
import { useProfile } from "../../../../features/session/use-session.ts";
import { TodoList } from "../../../../features/todos/todo-list.tsx";

interface Loaded {
  project: Project;
  todos: Todo[];
}

export default function ProjectScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const question = usePlans(projectQuery(id));
  const header = question.data ? (
    <ProjectHeader {...question.data} />
  ) : (
    <PageHeader title="Project" color="projects" withBack backTo="/projects" />
  );
  return (
    <Page header={header}>
      <Answer question={question}>{(loaded) => <Content {...loaded} />}</Answer>
    </Page>
  );
}

function ProjectHeader({ project: { name, deadline, finishedAt }, todos }: Loaded) {
  const { timeZone } = useProfile();
  const today = dayIn(timeZone, new Date());
  // Counted here and not by the API, so the number moves with the first tap.
  const doneCount = todos.filter(({ completedAt }) => completedAt !== null).length;
  const when = finishedAt ? "Finished" : deadline && `${longDayText(deadline, today)}, ${daysLeftText(deadline, today)}`;
  return (
    <PageHeader title={name} color="projects" withBack backTo="/projects">
      <View className="flex-row flex-wrap items-end justify-between gap-x-6">
        <AppText maxFontSizeMultiplier={1.3} weight="semibold" color="block" className="text-5xl">
          {`${doneCount}/${todos.length}`}
        </AppText>
        {when && (
          <AppText maxFontSizeMultiplier={1.6} weight="medium" color="block">
            {when}
          </AppText>
        )}
      </View>
      {todos.length > 0 && <Dots done={doneCount} all={todos.length} />}
    </PageHeader>
  );
}

function Content({ project: { id, finishedAt }, todos }: Loaded) {
  const router = useRouter();
  const refresh = useRefreshPlans();
  const isFinished = finishedAt !== null;
  const finish = useMutation({
    mutationFn: (change: ChangeProject) => sendToApi("PATCH", `/projects/${id}`, projectSchema, change),
    onSuccess: refresh,
  });
  const { next, done } = projectListsOf(useCalmTodos(todos));
  return (
    <>
      <View className="flex-row flex-wrap gap-2.5 px-1">
        <Button title="Add a to-do" icon={Plus} role="link" onPress={() => router.push(`/todos/new?project=${id}`)} />
        <Button title="Edit" icon={Pencil} look="quiet" role="link" onPress={() => router.push(`/projects/${id}/edit`)} />
        <Button
          title={isFinished ? "Open it again" : "Finish the project"}
          look="quiet"
          disabled={finish.isPending}
          onPress={() => finish.mutate({ isFinished: !isFinished })}
        />
      </View>
      {finish.error && <ErrorText>{finish.error.message}</ErrorText>}
      <AppText color="quiet" className="px-1 text-sm">
        {planTexts.privateProject}
      </AppText>
      <TodoList name="Next" todos={next} now={todos} isInProject />
      <TodoList name="Done" todos={done} now={todos} isInProject />
      {todos.length === 0 && <StateMessage icon={ListPlus} title="No to-dos yet" text={planTexts.noTodosInProject} />}
    </>
  );
}
