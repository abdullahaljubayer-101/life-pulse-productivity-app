import {
  changedParts, dayIn, habitFormOf, habitInputOf, habitSchema, habitTexts, longestStreakOf, nothingSchema, streakOf, streakText, weekOfHabit,
  type ChangeHabit, type Day, type Habit, type NewHabit,
} from "@life-pulse/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { sendToApi } from "../../../api/client.ts";
import { Answer } from "../../../components/answer.tsx";
import { AppText } from "../../../components/app-text.tsx";
import { AskFirst } from "../../../components/ask-first.tsx";
import { textOn } from "../../../components/block-colors.ts";
import { Block } from "../../../components/block.tsx";
import { Button } from "../../../components/button.tsx";
import { ErrorText } from "../../../components/error-text.tsx";
import { PageHeader } from "../../../components/page-header.tsx";
import { Page } from "../../../components/page.tsx";
import { Part } from "../../../components/part.tsx";
import { WeekCircles } from "../../../components/week-circles.tsx";
import { DaysPart } from "../../../features/habits/days-part.tsx";
import { HabitForm } from "../../../features/habits/habit-form.tsx";
import { habitQuery, useRefreshPlans } from "../../../features/plans/plans.ts";
import { useLeavePage } from "../../../features/plans/use-leave-page.ts";
import { usePlans } from "../../../features/plans/use-plans.ts";
import { useProfile } from "../../../features/session/use-session.ts";

export default function HabitScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const question = usePlans(habitQuery(id));
  const habit = question.data?.habits[0];
  const color = habit?.stoppedAt ? "quietSurface" : "habits";
  return (
    <Page header={<PageHeader title={habit?.name ?? "Habit"} color={color} withBack backTo="/habits" />}>
      <Answer question={question}>{({ habits: [loaded] }) => loaded && <OneHabit key={loaded.id} habit={loaded} />}</Answer>
    </Page>
  );
}

function OneHabit({ habit }: { habit: Habit }) {
  const { id, stoppedAt } = habit;
  const { timeZone } = useProfile();
  const today = dayIn(timeZone, new Date());
  const refresh = useRefreshPlans();
  const leavePage = useLeavePage("/habits");
  // The habit can change while the page is open. The inputs stay as they were when it was opened.
  const [first] = useState(() => habitFormOf(habit));

  const save = (input: NewHabit) => {
    const change = changedParts(habitInputOf(first), input);
    return Object.keys(change).length > 0 ? sendToApi("PATCH", `/habits/${id}`, habitSchema, change) : Promise.resolve(habit);
  };
  return (
    <>
      <StreakBlock habit={habit} today={today} />
      {stoppedAt === null && <DaysPart habit={habit} today={today} />}
      <Part title="The habit">
        <HabitForm
          first={first}
          button="Save"
          send={save}
          onDone={async () => {
            await refresh();
            leavePage();
          }}
        />
      </Part>
      <EndPart habit={habit} />
    </>
  );
}

/** Scrolls with the page, because the header has to leave room for the keyboard. */
function StreakBlock({ habit, today }: { habit: Habit; today: Day }) {
  const isStopped = habit.stoppedAt !== null;
  const color = isStopped ? "quietSurface" : "habits";
  return (
    <Block color={color} className="gap-3">
      {isStopped ? (
        <AppText>{habitTexts.stopped}</AppText>
      ) : (
        <>
          <AppText weight="semibold" color="block" className="text-3xl">
            {streakText(streakOf(habit, today))}
          </AppText>
          <AppText color="block" className="text-sm">
            {habitTexts.todayIsOpen}
          </AppText>
          <WeekCircles week={weekOfHabit(habit, today)} on="block" />
        </>
      )}
      <AppText weight="medium" color={textOn(color)}>
        {`Longest streak: ${streakText(longestStreakOf(habit, today)).toLowerCase()}`}
      </AppText>
    </Block>
  );
}

function EndPart({ habit: { id, stoppedAt } }: { habit: Habit }) {
  const queryClient = useQueryClient();
  const refresh = useRefreshPlans();
  const leavePage = useLeavePage("/habits");
  const change = useMutation({
    mutationFn: (input: ChangeHabit) => sendToApi("PATCH", `/habits/${id}`, habitSchema, input),
    onSuccess: refresh,
  });
  const remove = useMutation({
    mutationFn: () => sendToApi("DELETE", `/habits/${id}`, nothingSchema),
    onSuccess: async () => {
      leavePage();
      queryClient.removeQueries({ queryKey: habitQuery(id).queryKey });
      await refresh();
    },
  });
  const isStopped = stoppedAt !== null;
  return (
    <Part title={isStopped ? "Start again" : "Stop"}>
      {!isStopped && <AppText color="quiet">{habitTexts.stop}</AppText>}
      <Button
        title={isStopped ? "Start the habit again" : "Stop the habit"}
        look="outline"
        disabled={change.isPending}
        onPress={() => change.mutate({ isStopped: !isStopped })}
        className="self-start"
      />
      {change.error && <ErrorText>{change.error.message}</ErrorText>}
      <AskFirst
        button="Delete the habit"
        question={<AppText>{habitTexts.delete}</AppText>}
        confirm="Delete"
        isSending={remove.isPending || remove.isSuccess}
        error={remove.error}
        onConfirm={() => remove.mutate()}
      />
    </Part>
  );
}
