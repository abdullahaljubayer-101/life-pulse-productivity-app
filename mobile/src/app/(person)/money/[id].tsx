import {
  changedParts, dayIn, dayText, entryAmount, entryFormOf, entryInputOf, entrySchema, entryTitle, moneyTexts, nothingSchema, type Entry, type NewEntry,
} from "@life-pulse/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { sendToApi } from "../../../api/client.ts";
import { Answer } from "../../../components/answer.tsx";
import { AppText } from "../../../components/app-text.tsx";
import { AskFirst } from "../../../components/ask-first.tsx";
import { PageHeader } from "../../../components/page-header.tsx";
import { Page } from "../../../components/page.tsx";
import { EntryForm } from "../../../features/money/entry-form.tsx";
import { entryQuery, useRefreshPlans } from "../../../features/plans/plans.ts";
import { useLeavePage } from "../../../features/plans/use-leave-page.ts";
import { useProfile } from "../../../features/session/use-session.ts";

export default function EntryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const question = useQuery(entryQuery(id));
  const { data: entry } = question;
  const header = (
    <PageHeader title={entry ? entryTitle(entry) : "Money entry"} color="money" withBack backTo="/money">
      {entry && <Amount entry={entry} />}
    </PageHeader>
  );
  return (
    <Page header={header}>
      <Answer question={question}>{(loaded) => <OneEntry key={loaded.id} entry={loaded} />}</Answer>
    </Page>
  );
}

function Amount({ entry }: { entry: Entry }) {
  const { timeZone } = useProfile();
  return (
    <View>
      <AppText maxFontSizeMultiplier={1.4} weight="semibold" color="block" className="text-3xl">
        {entryAmount(entry)}
      </AppText>
      <AppText maxFontSizeMultiplier={1.4} color="block">
        {dayText(entry.day, dayIn(timeZone, new Date()))}
      </AppText>
    </View>
  );
}

function OneEntry({ entry }: { entry: Entry }) {
  const { id, currency } = entry;
  const queryClient = useQueryClient();
  const refresh = useRefreshPlans();
  const leavePage = useLeavePage("/money");
  // The entry can change while the page is open. The inputs stay as they were when it was opened.
  const [first] = useState(() => entryFormOf(entry));

  const save = (input: NewEntry) => {
    const change = changedParts(entryInputOf(first, currency), input);
    return Object.keys(change).length > 0 ? sendToApi("PATCH", `/money/entries/${id}`, entrySchema, change) : Promise.resolve(entry);
  };
  const remove = useMutation({
    mutationFn: () => sendToApi("DELETE", `/money/entries/${id}`, nothingSchema),
    onSuccess: async () => {
      leavePage();
      queryClient.removeQueries({ queryKey: entryQuery(id).queryKey });
      await refresh();
    },
  });

  return (
    <>
      <EntryForm
        first={first}
        currency={currency}
        button="Save"
        send={save}
        onDone={async () => {
          await refresh();
          leavePage();
        }}
      />
      <AskFirst
        button="Delete the entry"
        question={<AppText>{moneyTexts.delete}</AppText>}
        confirm="Delete"
        isSending={remove.isPending || remove.isSuccess}
        error={remove.error}
        onConfirm={() => remove.mutate()}
      />
    </>
  );
}
