import { accountTexts, emailPreviewsSchema } from "@life-pulse/shared";
import { useQuery } from "@tanstack/react-query";
import { View } from "react-native";
import { getFromApi } from "../../../api/client.ts";
import { AppText } from "../../../components/app-text.tsx";
import { EmailCard } from "../../../components/email-card.tsx";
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
    <PageHeader title="Emails" color="quietSurface" withBack backTo="/settings" about={accountTexts.emailPreviews} />
  );
  return (
    <Page header={header}>
      {error && <ErrorText>{error.message}</ErrorText>}
      {!data && !error && <Loading text="Loading" />}
      {data?.emails.map((email) => (
        <View key={email.when} className="gap-2 pt-2">
          <AppText accessibilityRole="header" weight="semibold" className="px-1">
            {email.when}
          </AppText>
          <EmailCard email={email} />
        </View>
      ))}
    </Page>
  );
}
