import { emptyHabitForm, habitSchema, sections } from "@life-pulse/shared";
import { useNavigate } from "react-router";
import { sendToApi } from "../../api/client.ts";
import { usePageTitle } from "../../app/use-page-title.ts";
import { PageHeader } from "../../components/page-header.tsx";
import { useRefreshPlans } from "../plans/plans.ts";
import { HabitForm } from "./habit-form.tsx";

export function NewHabitPage() {
  usePageTitle("New habit");
  const navigate = useNavigate();
  const refresh = useRefreshPlans();
  return (
    <>
      <PageHeader title="New habit" color="habits" back={{ to: "/habits", name: sections.habits.name }} />
      <div className="px-1">
        <HabitForm
          first={emptyHabitForm}
          button="Add the habit"
          send={(input) => sendToApi("POST", "/habits", habitSchema, input)}
          onDone={async () => {
            await refresh();
            await navigate("/habits", { replace: true });
          }}
        />
      </div>
    </>
  );
}
