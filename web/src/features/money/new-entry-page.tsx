import { dayIn, emptyEntryForm, entrySchema, monthOf, sections } from "@life-pulse/shared";
import { useState } from "react";
import { useNavigate } from "react-router";
import { sendToApi } from "../../api/client.ts";
import { usePageTitle } from "../../app/use-page-title.ts";
import { PageHeader } from "../../components/page-header.tsx";
import { useRefreshPlans } from "../plans/plans.ts";
import { useProfile } from "../session/use-session.ts";
import { EntryForm } from "./entry-form.tsx";

export function NewEntryPage() {
  usePageTitle("Spending or income");
  const navigate = useNavigate();
  const refresh = useRefreshPlans();
  const profile = useProfile();
  const today = dayIn(profile.timeZone, new Date());
  // The amount belongs to the currency that stood next to it, also when another device changes it meanwhile.
  const [currency] = useState(profile.currency);
  return (
    <>
      <PageHeader title="Spending or income" color="money" back={{ to: "/money", name: sections.money.name }} />
      <EntryForm
        first={emptyEntryForm(today)}
        currency={currency}
        button="Add it"
        send={(input) => sendToApi("POST", "/money/entries", entrySchema, input)}
        onDone={async ({ day }) => {
          await refresh();
          // An entry for last month shows its month, so nobody wonders where it is.
          await navigate(monthOf(day) === monthOf(today) ? "/money" : `/money?month=${monthOf(day)}`, { replace: true });
        }}
      />
    </>
  );
}
