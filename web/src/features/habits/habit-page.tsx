import {
  changedParts, dayIn, habitFormOf, habitInputOf, habitSchema, habitTexts, longestStreakOf, nothingSchema, sections, streakOf, streakText,
  weekOfHabit, type ChangeHabit, type Habit, type NewHabit,
} from "@life-pulse/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useNavigate, useParams } from "react-router";
import { sendToApi } from "../../api/client.ts";
import { usePageTitle } from "../../app/use-page-title.ts";
import { Answer } from "../../components/answer.tsx";
import { AskFirst } from "../../components/ask-first.tsx";
import { Button } from "../../components/button.tsx";
import { ErrorText } from "../../components/error-text.tsx";
import { PageHeader } from "../../components/page-header.tsx";
import { Part } from "../../components/part.tsx";
import { WeekCircles } from "../../components/week-circles.tsx";
import { habitQuery, useRefreshPlans } from "../plans/plans.ts";
import { useBack } from "../plans/use-back.ts";
import { usePlans } from "../plans/use-plans.ts";
import { useProfile } from "../session/use-session.ts";
import { DaysPart } from "./days-part.tsx";
import { HabitForm } from "./habit-form.tsx";

export function HabitPage() {
  const { id = "" } = useParams();
  usePageTitle("Habit");
  return <Answer question={usePlans(habitQuery(id))}>{({ habits: [habit] }) => habit && <OneHabit key={habit.id} habit={habit} />}</Answer>;
}

function OneHabit({ habit }: { habit: Habit }) {
  const { id, name, stoppedAt } = habit;
  const { timeZone } = useProfile();
  const today = dayIn(timeZone, new Date());
  const navigate = useNavigate();
  const refresh = useRefreshPlans();
  const back = useBack({ to: "/habits", name: sections.habits.name });
  const isStopped = stoppedAt !== null;

  // The habit can change while the page is open. The inputs stay as they were when it was opened.
  const [first] = useState(() => habitFormOf(habit));
  const save = (input: NewHabit) => {
    const change = changedParts(habitInputOf(first), input);
    return Object.keys(change).length > 0 ? sendToApi("PATCH", `/habits/${id}`, habitSchema, change) : Promise.resolve(habit);
  };
  const leave = async () => {
    await refresh();
    await navigate(back.to, { replace: true });
  };

  return (
    <>
      <PageHeader title={name} color={isStopped ? "quietSurface" : "habits"} back={back}>
        {isStopped ? (
          <p>{habitTexts.stopped}</p>
        ) : (
          <>
            <div>
              <p className="text-4xl font-semibold">{streakText(streakOf(habit, today))}</p>
              <p>{habitTexts.todayIsOpen}</p>
            </div>
            <WeekCircles week={weekOfHabit(habit, today)} />
          </>
        )}
        <p className="font-medium">Longest streak: {streakText(longestStreakOf(habit, today)).toLowerCase()}</p>
      </PageHeader>
      <div className="grid items-start gap-8 px-1 lg:grid-cols-2 lg:gap-x-12">
        {!isStopped && <DaysPart habit={habit} today={today} />}
        <Part title="The habit">
          <HabitForm first={first} button="Save" send={save} onDone={leave} />
        </Part>
        <EndPart habit={habit} onDeleted={leave} />
      </div>
    </>
  );
}

function EndPart({ habit: { id, stoppedAt }, onDeleted }: { habit: Habit; onDeleted: () => Promise<void> }) {
  const queryClient = useQueryClient();
  const refresh = useRefreshPlans();
  const change = useMutation({
    mutationFn: (input: ChangeHabit) => sendToApi("PATCH", `/habits/${id}`, habitSchema, input),
    onSuccess: refresh,
  });
  const remove = useMutation({
    mutationFn: () => sendToApi("DELETE", `/habits/${id}`, nothingSchema),
    onSuccess: async () => {
      queryClient.removeQueries({ queryKey: habitQuery(id).queryKey });
      await onDeleted();
    },
  });
  const isStopped = stoppedAt !== null;
  return (
    <Part title={isStopped ? "Start again" : "Stop"}>
      {!isStopped && <p className="text-quiet-text">{habitTexts.stop}</p>}
      <Button look="outline" className="self-start" disabled={change.isPending} onClick={() => change.mutate({ isStopped: !isStopped })}>
        {isStopped ? "Start the habit again" : "Stop the habit"}
      </Button>
      {change.error && <ErrorText>{change.error.message}</ErrorText>}
      <AskFirst
        button="Delete the habit"
        question={<p>{habitTexts.delete}</p>}
        confirm="Delete"
        isSending={remove.isPending || remove.isSuccess}
        error={remove.error}
        onConfirm={() => remove.mutate()}
      />
    </Part>
  );
}
