import type { Export } from "@life-pulse/shared";
import { Directory, File, Paths } from "expo-file-system";
import { shareAsync } from "expo-sharing";

const folder = () => new Directory(Paths.cache, "export");

/** Hands the file to the share menu of the phone, where somebody can save it or send it. */
export async function shareExport(data: Export): Promise<void> {
  removeExports();
  folder().create();
  const file = new File(folder(), `life-pulse-${data.exportedAt.slice(0, 10)}.json`);
  await file.write(JSON.stringify(data, null, 2));
  await shareAsync(file.uri, { mimeType: "application/json", UTI: "public.json", dialogTitle: "Life Pulse data" });
}

/**
 * The file is personal, so it does not stay for long. But the other app can still read it after the menu has closed.
 * So it goes with the next start of the app, or when somebody logs out.
 */
export function removeExports(): void {
  if (folder().exists) folder().delete();
}
