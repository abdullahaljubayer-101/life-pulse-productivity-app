import { dayIn, emptyEntryForm, monthOf, type NewEntry } from "@life-pulse/shared";
import { useRouter } from "expo-router";
import { useState } from "react";
import { PageHeader } from "../../../components/page-header.tsx";
import { Page } from "../../../components/page.tsx";
import { EntryForm } from "../../../features/money/entry-form.tsx";
import { useLeavePage } from "../../../features/plans/use-leave-page.ts";
import { add } from "../../../features/plans/use-plans.ts";
import { useProfile } from "../../../features/session/use-session.ts";

export default function NewEntryScreen() {
  const router = useRouter();
  const leave = useLeavePage("/money");
  const profile = useProfile();
  const today = dayIn(profile.timeZone, new Date());
  // The amount belongs to the currency that stood next to it, also when another device changes it meanwhile.
  const [currency] = useState(profile.currency);
  const save = async (input: NewEntry) => {
    await add("entry.add", input);
    // An entry for last month shows its month, so nobody wonders where it is.
    if (monthOf(input.day) === monthOf(today)) leave();
    else router.dismissTo(`/money?month=${monthOf(input.day)}`);
  };
  return (
    <Page header={<PageHeader title="Spending or income" color="money" withBack backTo="/money" />}>
      <EntryForm first={emptyEntryForm(today)} currency={currency} button="Add it" send={save} />
    </Page>
  );
}
