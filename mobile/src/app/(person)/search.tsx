import { dayIn, daysLeftText, maxLengths, membersText, planTexts, searchAnswer, sections, type Found } from "@life-pulse/shared";
import { useRouter, type Href } from "expo-router";
import { SearchX } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { Answer } from "../../components/answer.tsx";
import { AppText } from "../../components/app-text.tsx";
import { PageHeader } from "../../components/page-header.tsx";
import { Page } from "../../components/page.tsx";
import { StateMessage } from "../../components/state-message.tsx";
import { TextField } from "../../components/text-field.tsx";
import { HabitRows } from "../../features/habits/habit-rows.tsx";
import { EntryRow } from "../../features/money/entry-row.tsx";
import { usePlans } from "../../features/plans/use-plans.ts";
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
    <Answer question={usePlans(searchAnswer, text)}>
      {(found) =>
        Object.values(found).every((list) => list.length === 0) ? (
          <StateMessage icon={SearchX} title="Nothing found" text={planTexts.nothingFound} />
        ) : (
          <Lists found={found} />
        )
      }
    </Answer>
  );
}

function Lists({ found: { todos, projects, habits, entries, groups } }: { found: Found }) {
  const { timeZone } = useProfile();
  const today = dayIn(timeZone, new Date());
  return (
    <>
      <TodoList name={sections.todos.name} todos={todos} now={todos} />
      {projects.length > 0 && (
        <LinkRows
          name={sections.projects.name}
          rows={projects.map(({ id, name, deadline, finishedAt }) => ({ id, name, detail: finishedAt ? "Finished" : deadline && daysLeftText(deadline, today), to: `/projects/${id}` }))}
        />
      )}
      <HabitRows name={sections.habits.name} habits={habits} />
      {entries.length > 0 && (
        <View className="px-1">
          <AppText accessibilityRole="header" weight="semibold" className="pb-1 text-xl">
            {sections.money.name}
          </AppText>
          {entries.map((entry) => (
            <EntryRow key={entry.id} entry={entry} today={today} />
          ))}
        </View>
      )}
      {groups.length > 0 && (
        <LinkRows name={sections.groups.name} rows={groups.map(({ id, name, members }) => ({ id, name, detail: membersText(members.length), to: `/groups/${id}/chat` }))} />
      )}
    </>
  );
}

interface LinkRow {
  id: string;
  name: string;
  detail: string | null;
  to: Href;
}
function LinkRows({ name: title, rows }: { name: string; rows: LinkRow[] }) {
  const router = useRouter();
  return (
    <View className="px-1 pb-3">
      <AppText accessibilityRole="header" weight="semibold" className="pb-1 text-xl">
        {title}
      </AppText>
      {rows.map(({ id, name, detail, to }) => (
        <Pressable
          key={id}
          accessibilityRole="link"
          accessibilityLabel={detail ? `${name}, ${detail}` : name}
          onPress={() => router.push(to)}
          className="min-h-14 justify-center border-b border-line py-2 active:opacity-70"
        >
          <AppText weight="medium">{name}</AppText>
          {detail && (
            <AppText color="quiet" className="text-sm">
              {detail}
            </AppText>
          )}
        </Pressable>
      ))}
    </View>
  );
}
