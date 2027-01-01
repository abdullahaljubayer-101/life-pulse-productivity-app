import type { EmailPreview } from "@life-pulse/shared";

/** An email that was not sent, for the demo. */
export function EmailCard({ email: { subject, title, lines, code, note } }: { email: EmailPreview }) {
  return (
    <article className="flex min-w-0 flex-col gap-3 rounded-block border-2 border-line bg-background p-5 wrap-anywhere">
      <p className="text-sm text-quiet-text">Subject: {subject}</p>
      <h3 className="text-xl font-semibold">{title}</h3>
      {lines.map((line) => (
        <p key={line}>{line}</p>
      ))}
      {code && <p className="self-start rounded-block bg-todos px-5 py-3 text-2xl font-semibold tracking-wide text-on-block">{code}</p>}
      <p className="text-sm text-quiet-text">{note}</p>
    </article>
  );
}
