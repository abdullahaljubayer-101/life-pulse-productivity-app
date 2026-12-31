import {
  changedParts, dayIn, dayText, entryAmount, entryFormOf, entryInputOf, entrySchema, entryTitle, moneyTexts, nothingSchema, sections, type Entry,
  type NewEntry,
} from "@life-pulse/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useNavigate, useParams } from "react-router";
import { sendToApi } from "../../api/client.ts";
import { usePageTitle } from "../../app/use-page-title.ts";
import { Answer } from "../../components/answer.tsx";
import { AskFirst } from "../../components/ask-first.tsx";
import { PageHeader } from "../../components/page-header.tsx";
import { entryQuery, useRefreshPlans } from "../plans/plans.ts";
import { useBack } from "../plans/use-back.ts";
import { useProfile } from "../session/use-session.ts";
import { EntryForm } from "./entry-form.tsx";

export function EntryPage() {
  const { id = "" } = useParams();
  usePageTitle("Money entry");
  return <Answer question={useQuery(entryQuery(id))}>{(entry) => <OneEntry key={entry.id} entry={entry} />}</Answer>;
}

function OneEntry({ entry }: { entry: Entry }) {
  const { id, currency, day } = entry;
  const { timeZone } = useProfile();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const refresh = useRefreshPlans();
  const back = useBack({ to: "/money", name: sections.money.name });

  // The entry can change while the page is open. The inputs stay as they were when it was opened.
  const [first] = useState(() => entryFormOf(entry));
  const save = (input: NewEntry) => {
    const change = changedParts(entryInputOf(first, currency), input);
    return Object.keys(change).length > 0 ? sendToApi("PATCH", `/money/entries/${id}`, entrySchema, change) : Promise.resolve(entry);
  };
  const leave = async () => {
    await refresh();
    await navigate(back.to, { replace: true });
  };
  const remove = useMutation({
    mutationFn: () => sendToApi("DELETE", `/money/entries/${id}`, nothingSchema),
    onSuccess: async () => {
      queryClient.removeQueries({ queryKey: entryQuery(id).queryKey });
      await leave();
    },
  });

  return (
    <>
      <PageHeader title={entryTitle(entry)} color="money" back={back}>
        <div>
          <p className="text-4xl font-semibold wrap-anywhere">{entryAmount(entry)}</p>
          <p>{dayText(day, dayIn(timeZone, new Date()))}</p>
        </div>
      </PageHeader>
      <EntryForm first={first} currency={currency} button="Save" send={save} onDone={leave} />
      <div className="flex max-w-2xl flex-col border-t border-line px-1 pt-5">
        <AskFirst
          button="Delete the entry"
          question={<p>{moneyTexts.delete}</p>}
          confirm="Delete"
          isSending={remove.isPending || remove.isSuccess}
          error={remove.error}
          onConfirm={() => remove.mutate()}
        />
      </div>
    </>
  );
}
