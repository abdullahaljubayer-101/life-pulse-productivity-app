import { accountTexts, emailPreviewsSchema } from "@life-pulse/shared";
import { useQuery } from "@tanstack/react-query";
import { getFromApi } from "../../api/client.ts";
import { usePageTitle } from "../../app/use-page-title.ts";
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
        {data?.emails.map(({ when, subject, title, lines, code, note }) => (
          <li key={when} className="flex min-w-0 flex-col gap-2">
            <h2 className="px-1 font-semibold">{when}</h2>
            <article className="flex flex-col gap-3 rounded-block border-2 border-line p-5">
              <p className="text-sm text-quiet-text">Subject: {subject}</p>
              <h3 className="text-xl font-semibold">{title}</h3>
              {lines.map((line) => (
                <p key={line}>{line}</p>
              ))}
              {code && (
                <p className="self-start rounded-block bg-todos px-5 py-3 text-2xl font-semibold tracking-wide text-on-block">{code}</p>
              )}
              <p className="text-sm text-quiet-text">{note}</p>
            </article>
          </li>
        ))}
      </ul>
    </>
  );
}
