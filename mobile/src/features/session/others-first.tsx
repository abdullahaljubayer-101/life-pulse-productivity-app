import { offlineTexts } from "@life-pulse/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AppText } from "../../components/app-text.tsx";
import { Button } from "../../components/button.tsx";
import { ErrorText } from "../../components/error-text.tsx";
import { PageHeader } from "../../components/page-header.tsx";
import { Page } from "../../components/page.tsx";
import { phone } from "../offline/phone.ts";
import { goAwayAgain, sessionQuery } from "./session.ts";

/** Somebody has logged in on a phone where changes of somebody else still wait. They are deleted only after a yes. */
export function OthersFirst({ count }: { count: number }) {
  const queryClient = useQueryClient();
  const decide = useMutation({
    mutationFn: async (goesOn: boolean) => {
      if (!goesOn) return goAwayAgain(queryClient);
      phone.forgetAll();
      await queryClient.refetchQueries(sessionQuery);
    },
  });
  return (
    <Page header={<PageHeader title={offlineTexts.othersTitle} color="quietSurface" />}>
      <AppText accessibilityLiveRegion="polite">{offlineTexts.others(count)}</AppText>
      {decide.error && <ErrorText>{decide.error.message}</ErrorText>}
      <Button title={offlineTexts.othersConfirm(count)} look="danger" disabled={decide.isPending} onPress={() => decide.mutate(true)} className="self-start" />
      <Button title="Log out again" look="outline" disabled={decide.isPending} onPress={() => decide.mutate(false)} className="self-start" />
    </Page>
  );
}
