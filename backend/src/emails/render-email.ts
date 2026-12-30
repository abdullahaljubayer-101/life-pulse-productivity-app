import { colors, siteUrl, textOnBlock } from "@life-pulse/shared";
import type { Email } from "../ports/email-sender.ts";
import type { EmailContent } from "./email-contents.ts";

const { background, quietSurface, quietText, text: dark, todos } = colors.light;
const font = "Outfit,Helvetica,Arial,sans-serif";

/** Mail programs know only old HTML: tables, and styles written on each element. */
export function renderEmail({ subject, title, lines, code, note }: EmailContent): Omit<Email, "to"> {
  const text = [title, ...lines, ...(code ? [code] : []), note, `Life Pulse, ${siteUrl}`].join("\n\n");

  const paragraph = (line: string) =>
    `<p style="margin:0 0 16px;font-size:16px;line-height:24px;color:${dark}">${escapeHtml(line)}</p>`;
  const codeBlock = (digits: string) =>
    `<p style="margin:8px 0 24px;padding:20px;border-radius:28px;background-color:${todos};text-align:center;` +
    `font-size:36px;line-height:44px;font-weight:bold;letter-spacing:8px;color:${textOnBlock}">${digits}</p>`;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:${quietSurface}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:${quietSurface}">
<tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;font-family:${font}">
<tr><td style="padding:0 8px 20px;font-size:22px;font-weight:bold;color:${dark}">Life Pulse</td></tr>
<tr><td style="padding:28px 24px;background-color:${background};border-radius:28px">
<h1 style="margin:0 0 16px;font-size:24px;line-height:32px;color:${dark}">${escapeHtml(title)}</h1>
${lines.map(paragraph).join("\n")}
${code ? codeBlock(escapeHtml(code)) : ""}
<p style="margin:0;font-size:14px;line-height:20px;color:${quietText}">${escapeHtml(note)}</p>
</td></tr>
<tr><td style="padding:20px 8px 0;font-size:14px;line-height:20px"><a href="${siteUrl}" style="color:${quietText}">${new URL(siteUrl).host}</a></td></tr>
</table>
</td></tr>
</table>
</body>
</html>
`;
  return { subject, text, html };
}

const names: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const escapeHtml = (text: string) => text.replaceAll(/[&<>"']/g, (letter) => names[letter]!);
