import { dayIn, emptyEntryForm, entrySchema, monthOf } from "@life-pulse/shared";
import { useRouter } from "expo-router";
import { useState } from "react";
import { useAdd } from "../../../api/use-add.ts";
import { PageHeader } from "../../../components/page-header.tsx";
import { Page } from "../../../components/page.tsx";
import { EntryForm } from "../../../features/money/entry-form.tsx";
import { useRefreshPlans } from "../../../features/plans/plans.ts";
import { useLeavePage } from "../../../features/plans/use-leave-page.ts";
import { useProfile } from "../../../features/session/use-session.ts";

export default function NewEntryScreen() {
  const router = useRouter();
  const refresh = useRefreshPlans();
  const add = useAdd("/money/entries", entrySchema);
  const leave = useLeavePage("/money");
  const profile = useProfile();
  const today = dayIn(profile.timeZone, new Date());
  // The amount belongs to the currency that stood next to it, also when another device changes it meanwhile.
  const [currency] = useState(profile.currency);
  return (
    <Page header={<PageHeader title="Spending or income" color="money" withBack backTo="/money" />}>
      <EntryForm
        first={emptyEntryForm(today)}
        currency={currency}
        button="Add it"
        send={add}
        onDone={async ({ day }) => {
          await refresh();
          // An entry for last month shows its month, so nobody wonders where it is.
          if (monthOf(day) === monthOf(today)) leave();
          else router.dismissTo(`/money?month=${monthOf(day)}`);
        }}
      />
    </Page>
  );
}
