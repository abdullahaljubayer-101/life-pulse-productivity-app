import { readdirSync, readFileSync } from "node:fs";
import { chromium } from "@playwright/test";

// Puts all pictures of one theme and width next to each other, to look at the whole app at once.
const browser = await chromium.launch();
for (const folder of readdirSync("screenshots", { withFileTypes: true }).filter((entry) => entry.isDirectory())) {
  const width = Number(folder.name.split("-")[1]);
  const shown = Math.min(width, 640);
  const pictures = readdirSync(`screenshots/${folder.name}`).map((file) => {
    const data = readFileSync(`screenshots/${folder.name}/${file}`).toString("base64");
    return `<figure style="margin:0"><figcaption>${file}</figcaption><img width="${shown}" src="data:image/png;base64,${data}"></figure>`;
  });
  const page = await browser.newPage({ viewport: { width: (shown + 16) * (width < 768 ? 6 : 3), height: 800 } });
  await page.setContent(
    `<body style="margin:8px;background:#999;font:14px sans-serif;display:flex;flex-wrap:wrap;gap:12px;align-items:start">${pictures.join("")}`,
  );
  await page.screenshot({ path: `screenshots/${folder.name}.jpg`, type: "jpeg", quality: 70, fullPage: true });
  await page.close();
}
await browser.close();
