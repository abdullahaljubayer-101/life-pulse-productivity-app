import { dayIn, daysLeftText, maxLengths, planTexts, type Project, type Todo } from "@life-pulse/shared";
import { useRouter } from "expo-router";
import { SearchX } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { Answer } from "../../components/answer.tsx";
import { AppText } from "../../components/app-text.tsx";
import { PageHeader } from "../../components/page-header.tsx";
import { Page } from "../../components/page.tsx";
import { StateMessage } from "../../components/state-message.tsx";
import { TextField } from "../../components/text-field.tsx";
import { searchQuery } from "../../features/plans/plans.ts";
import { useTodos } from "../../features/plans/use-todos.ts";
import { useProfile } from "../../features/session/use-session.ts";
import { TodoList } from "../../features/todos/todo-list.tsx";

const typingPause = 300;

export default function SearchScreen() {
  const [text, setText] = useState("");
  const [wanted, setWanted] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setWanted(text.trim()), typingPause);
    return () => clearTimeout(timer);
  }, [text]);

  return (
    <Page header={<PageHeader title="Search" color="quietSurface" withBack />}>
      <TextField
        label="What are you looking for?"
        hint={planTexts.search}
        autoFocus
        autoCorrect={false}
        returnKeyType="search"
        maxLength={maxLengths.search}
        value={text}
        onChangeText={setText}
      />
      {wanted !== "" && <Results key={wanted} text={wanted} />}
    </Page>
  );
}

function Results({ text }: { text: string }) {
  return (
    <Answer question={useTodos(searchQuery(text))}>
      {({ todos, projects }) =>
        todos.length + projects.length === 0 ? (
          <StateMessage icon={SearchX} title="Nothing found" text={planTexts.nothingFound} />
        ) : (
          <Found todos={todos} projects={projects} />
        )
      }
    </Answer>
  );
}

function Found({ todos, projects }: { todos: Todo[]; projects: Project[] }) {
  const router = useRouter();
  const { timeZone } = useProfile();
  const today = dayIn(timeZone, new Date());
  return (
    <>
      <TodoList name="To-dos" todos={todos} now={todos} />
      {projects.length > 0 && (
        <View className="px-1">
          <AppText accessibilityRole="header" weight="semibold" className="pb-1 text-xl">
            Projects
          </AppText>
          {projects.map(({ id, name, deadline, finishedAt }) => {
            const detail = finishedAt ? "Finished" : deadline && daysLeftText(deadline, today);
            return (
              <Pressable
                key={id}
                accessibilityRole="link"
                accessibilityLabel={detail ? `${name}, ${detail}` : name}
                onPress={() => router.push(`/projects/${id}`)}
                className="min-h-14 justify-center border-b border-line py-2 active:opacity-70"
              >
                <AppText weight="medium">{name}</AppText>
                {detail && (
                  <AppText color="quiet" className="text-sm">
                    {detail}
                  </AppText>
                )}
              </Pressable>
            );
          })}
        </View>
      )}
    </>
  );
}
