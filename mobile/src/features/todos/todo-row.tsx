import { isLate, todoDetail, type Day, type Todo } from "@life-pulse/shared";
import { useRouter } from "expo-router";
import { Check } from "lucide-react-native";
import { memo } from "react";
import { Pressable, View } from "react-native";
import { AppText } from "../../components/app-text.tsx";
import { Icon } from "../../components/icon.tsx";
import { Tag } from "../../components/tag.tsx";
import { useTick, useToday } from "../plans/use-plans.ts";
import { useProfile } from "../session/use-session.ts";

interface TodoRowProps {
  todo: Todo;
  /** The day that the list is about. The line below the title then leaves it out. */
  day?: Day;
  isInProject?: boolean;
}

/** One line of a list: the circle ticks it off, and the title opens it. In a list with hundreds, a tap draws only its own line. */
export const TodoRow = memo(function TodoRow({ todo, day, isInProject }: TodoRowProps) {
  const router = useRouter();
  const { demo, id: myId } = useProfile();
  const today = useToday();
  const tick = useTick(todo.id);
  const { id, title, completedAt, steps, priority, isSample } = todo;
  const isDone = completedAt !== null;
  const detail = todoDetail(todo, { today, day, isInProject, myId });

  return (
    <View className="border-b border-line py-1.5">
      <View className="flex-row items-start gap-2">
        <Pressable
          accessibilityRole="checkbox"
          accessibilityLabel={title}
          accessibilityState={{ checked: isDone }}
          testID={`tick-${title}`}
          onPress={() => tick.todo(!isDone)}
          className="-ml-2 size-11 items-center justify-center active:opacity-70"
        >
          <View className={`size-7 items-center justify-center rounded-full border-2 border-text ${isDone ? "bg-text" : ""}`}>
            {isDone && <Icon icon={Check} size={16} color="background" strokeWidth={3} />}
          </View>
        </Pressable>
        {/* With very big letters, the tags go below the title. */}
        <View className="flex-1 flex-row flex-wrap items-center gap-x-2">
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={detail ? `${title}, ${detail}` : title}
            onPress={() => router.push(`/todos/${id}`)}
            className="min-h-11 min-w-40 flex-1 justify-center py-1 active:opacity-70"
          >
            <AppText weight="medium" color={isDone ? "quiet" : "text"} className={`text-base ${isDone ? "line-through" : ""}`}>
              {title}
            </AppText>
            {detail !== "" && (
              <AppText color={isLate(todo, today) ? "error" : "quiet"} className="text-sm">
                {detail}
              </AppText>
            )}
          </Pressable>
          {priority === "high" && !isDone && <Tag color="habits" title="High" />}
          {/* The bar of the demo says already that nothing in it is real. */}
          {isSample && !demo && <Tag color="quietSurface" title="Sample" />}
        </View>
      </View>
      {!isDone && steps.length > 0 && (
        <View className="pl-11">
          {steps.map((step) => (
            <Pressable
              key={step.id}
              accessibilityRole="checkbox"
              accessibilityLabel={step.title}
              accessibilityState={{ checked: step.isDone }}
              onPress={() => tick.step(step.id, !step.isDone)}
              className="min-h-11 flex-row items-center gap-3 active:opacity-70"
            >
              <View className={`size-6 items-center justify-center rounded-md border-2 ${step.isDone ? "border-todos bg-todos" : "border-text"}`}>
                {step.isDone && <Icon icon={Check} size={14} color="onBlock" strokeWidth={3} />}
              </View>
              <AppText className="shrink text-base">{step.title}</AppText>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
});
