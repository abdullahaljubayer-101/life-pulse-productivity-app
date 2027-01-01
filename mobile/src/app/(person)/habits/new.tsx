import { emptyHabitForm } from "@life-pulse/shared";
import { PageHeader } from "../../../components/page-header.tsx";
import { Page } from "../../../components/page.tsx";
import { HabitForm } from "../../../features/habits/habit-form.tsx";
import { useLeavePage } from "../../../features/plans/use-leave-page.ts";
import { add } from "../../../features/plans/use-plans.ts";

export default function NewHabitScreen() {
  const leave = useLeavePage("/habits");
  return (
    <Page header={<PageHeader title="New habit" color="habits" withBack backTo="/habits" />}>
      <HabitForm first={emptyHabitForm} button="Add the habit" send={(input) => add("habit.add", input).then(leave)} />
    </Page>
  );
}
