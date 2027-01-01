import { accountTexts, emailPreviewsSchema } from "@life-pulse/shared";
import { useQuery } from "@tanstack/react-query";
import { getFromApi } from "../../api/client.ts";
import { usePageTitle } from "../../app/use-page-title.ts";
import { EmailCard } from "../../components/email-card.tsx";
import { ErrorText } from "../../components/error-text.tsx";
import { Loading } from "../../components/loading.tsx";
import { PageHeader } from "../../components/page-header.tsx";

/** Shows a visitor of the demo the emails that it does not send. */
export function EmailsPage() {
  usePageTitle("Emails");
  const { data, error } = useQuery({
    queryKey: ["email-previews"],
    queryFn: () => getFromApi("/demo/emails", emailPreviewsSchema),
    staleTime: Infinity,
  });

  return (
    <>
      <PageHeader title="Emails" color="quietSurface" back={{ to: "/settings", name: "Settings" }}>
        <p>{accountTexts.emailPreviews}</p>
      </PageHeader>
      {error && <ErrorText>{error.message}</ErrorText>}
      {!data && !error && <Loading text="Loading" />}
      <ul className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        {data?.emails.map((email) => (
          <li key={email.when} className="flex min-w-0 flex-col gap-2">
            <h2 className="px-1 font-semibold">{email.when}</h2>
            <EmailCard email={email} />
          </li>
        ))}
      </ul>
    </>
  );
}
