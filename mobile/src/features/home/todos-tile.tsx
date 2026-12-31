import { homeTexts, nextText, todayTodos, type Todo } from "@life-pulse/shared";
import { useRouter } from "expo-router";
import { Check } from "lucide-react-native";
import { Pressable, View } from "react-native";
import { AppText } from "../../components/app-text.tsx";
import { Icon } from "../../components/icon.tsx";
import { useCalmTodos, useTick } from "../plans/use-plans.ts";
import { useProfile } from "../session/use-session.ts";
import { BigText, HomeTile, TileText } from "./home-tile.tsx";
import { PulseBars } from "./pulse-bars.tsx";

export function TodosTile({ todos }: { todos: Todo[] }) {
  const { timeZone } = useProfile();
  const when = { timeZone, now: new Date() };
  const { open, done, text } = todayTodos(todos, when);
  const all = open.length + done.length;
  // The next one as it was before the last tap, so nothing changes under the finger.
  const [calm] = todayTodos(useCalmTodos(todos), when).open;
  const next = todos.find(({ id }) => id === calm?.id);
  const message = all === 0 ? homeTexts.noTodos : open.length === 0 ? homeTexts.allDone : null;

  // The next to-do lies in the block and is not a part of its link, because a screen reader reads a link as one thing.
  return (
    <View className="rounded-block bg-todos">
      <HomeTile section="todos" name="To-dos today" label={[text, message].filter(Boolean).join(", ")} className="min-h-32">
        <View className="flex-row flex-wrap items-start justify-between gap-4">
          <BigText isWide>{text}</BigText>
          <PulseBars done={done.length} all={all} />
        </View>
        {message && <TileText>{message}</TileText>}
      </HomeTile>
      {next && <NextTodo todo={next} />}
    </View>
  );
}

function NextTodo({ todo }: { todo: Todo }) {
  const { id, title, completedAt } = todo;
  const router = useRouter();
  const tick = useTick(id);
  const isDone = completedAt !== null;
  const detail = isDone ? "Done" : nextText(todo);
  return (
    <View className="mx-3 mb-3 flex-row items-center gap-1 rounded-3xl bg-on-block py-1.5 pr-4 pl-2">
      <Pressable
        accessibilityRole="checkbox"
        accessibilityLabel={title}
        accessibilityState={{ checked: isDone }}
        testID="tick-next"
        onPress={() => tick.todo(!isDone)}
        className="size-11 items-center justify-center active:opacity-70"
      >
        <View className={`size-7 items-center justify-center rounded-full border-2 border-todos ${isDone ? "bg-todos" : ""}`}>
          {isDone && <Icon icon={Check} size={16} color="onBlock" strokeWidth={3} />}
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={`${title}, ${detail}`}
        onPress={() => router.push(`/todos/${id}`)}
        className="min-h-11 flex-1 justify-center py-1 active:opacity-70"
      >
        <AppText weight="medium" color="white" className={`text-base ${isDone ? "line-through" : ""}`}>
          {title}
        </AppText>
        <AppText color="white" className="text-sm">
          {detail}
        </AppText>
      </Pressable>
    </View>
  );
}
