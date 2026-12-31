import type { Day, Todo } from "@life-pulse/shared";
import { View } from "react-native";
import { AppText } from "../../components/app-text.tsx";
import { TodoRow } from "./todo-row.tsx";

interface TodoListProps {
  name: string;
  /** Which ones, in which order. */
  todos: Todo[];
  /** How they are right now. What is not in here any more has been deleted. */
  now: Todo[];
  day?: Day;
  isInProject?: boolean;
}

export function TodoList({ name, todos, now, day, isInProject }: TodoListProps) {
  const newest = new Map(now.map((todo) => [todo.id, todo]));
  const shown = todos.flatMap(({ id }) => newest.get(id) ?? []);
  if (shown.length === 0) return null;
  return (
    <View className="px-1 pb-3">
      <AppText accessibilityRole="header" weight="semibold" className="pb-1 text-xl">
        {name}
      </AppText>
      {shown.map((todo) => (
        <TodoRow key={todo.id} todo={todo} day={day} isInProject={isInProject} />
      ))}
    </View>
  );
}
