import { accountTexts, emailPreviewsSchema } from "@life-pulse/shared";
import { useQuery } from "@tanstack/react-query";
import { View } from "react-native";
import { getFromApi } from "../../../api/client.ts";
import { AppText } from "../../../components/app-text.tsx";
import { ErrorText } from "../../../components/error-text.tsx";
import { Loading } from "../../../components/loading.tsx";
import { PageHeader } from "../../../components/page-header.tsx";
import { Page } from "../../../components/page.tsx";

/** Shows a visitor of the demo the emails that it does not send. */
export default function EmailsScreen() {
  const { data, error } = useQuery({
    queryKey: ["email-previews"],
    queryFn: () => getFromApi("/demo/emails", emailPreviewsSchema),
    staleTime: Infinity,
  });
  const header = (
    <PageHeader title="Emails" color="quietSurface" withBack backTo="/settings">
      <AppText>{accountTexts.emailPreviews}</AppText>
    </PageHeader>
  );
  return (
    <Page header={header}>
      {error && <ErrorText>{error.message}</ErrorText>}
      {!data && !error && <Loading text="Loading" />}
      {data?.emails.map(({ when, subject, title, lines, code, note }) => (
        <View key={when} className="gap-2 pt-2">
          <AppText accessibilityRole="header" weight="semibold" className="px-1">
            {when}
          </AppText>
          <View className="gap-3 rounded-block border-2 border-line p-5">
            <AppText color="quiet" className="text-sm">{`Subject: ${subject}`}</AppText>
            <AppText weight="semibold" className="text-xl">
              {title}
            </AppText>
            {lines.map((line) => (
              <AppText key={line}>{line}</AppText>
            ))}
            {code && (
              <View className="self-start rounded-block bg-todos px-5 py-3">
                <AppText weight="semibold" color="block" className="text-2xl">
                  {code}
                </AppText>
              </View>
            )}
            <AppText color="quiet" className="text-sm">
              {note}
            </AppText>
          </View>
        </View>
      ))}
    </Page>
  );
}
