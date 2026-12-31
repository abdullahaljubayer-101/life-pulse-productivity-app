import { emptyHabitForm, habitSchema } from "@life-pulse/shared";
import { sendToApi } from "../../../api/client.ts";
import { PageHeader } from "../../../components/page-header.tsx";
import { Page } from "../../../components/page.tsx";
import { HabitForm } from "../../../features/habits/habit-form.tsx";
import { useRefreshPlans } from "../../../features/plans/plans.ts";
import { useLeavePage } from "../../../features/plans/use-leave-page.ts";

export default function NewHabitScreen() {
  const refresh = useRefreshPlans();
  const leave = useLeavePage("/habits");
  return (
    <Page header={<PageHeader title="New habit" color="habits" withBack backTo="/habits" />}>
      <HabitForm
        first={emptyHabitForm}
        button="Add the habit"
        send={(input) => sendToApi("POST", "/habits", habitSchema, input)}
        onDone={async () => {
          await refresh();
          leave();
        }}
      />
    </Page>
  );
}
