import { chatTexts } from "@life-pulse/shared";
import { X } from "lucide-react-native";
import { Pressable, ScrollView, View } from "react-native";
import { AppText } from "../../components/app-text.tsx";
import { Icon } from "../../components/icon.tsx";
import { usePlanState } from "../plans/use-plans.ts";

/** The open to-dos of the group, to show one of them in the chat. */
export function TodoPicker({ groupId, onPick, onClose }: { groupId: string; onPick: (todoId: string) => void; onClose: () => void }) {
  const { data } = usePlanState();
  const todos = [...(data?.todos.values() ?? [])]
    .filter((todo) => todo.groupId === groupId && todo.completedAt === null)
    .map(({ id, title, projectId }) => ({ id, title, project: data?.projects.get(projectId ?? "")?.name ?? "" }));
  return (
    <View testID="todo-picker" className="max-h-64 rounded-block bg-quiet-surface px-4 pb-3 pt-1">
      <View className="flex-row items-center justify-between">
        <AppText accessibilityRole="header" weight="semibold">
          Send a to-do
        </AppText>
        <Pressable accessibilityRole="button" accessibilityLabel="Close the to-dos" onPress={onClose} className="-mr-2 size-11 items-center justify-center active:opacity-70">
          <Icon icon={X} size={20} />
        </Pressable>
      </View>
      {todos.length === 0 ? (
        <AppText color="quiet">{chatTexts.noTodos}</AppText>
      ) : (
        <ScrollView keyboardShouldPersistTaps="handled">
          {todos.map(({ id, title, project }) => (
            <Pressable key={id} accessibilityRole="button" accessibilityLabel={`${title}, ${project}`} onPress={() => onPick(id)} className="min-h-11 justify-center border-b border-line py-1.5 active:opacity-70">
              <AppText weight="medium">{title}</AppText>
              <AppText color="quiet" className="text-sm">
                {project}
              </AppText>
            </Pressable>
          ))}
        </ScrollView>
      )}
    </View>
  );
}
