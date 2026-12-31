import { exportSchema } from "@life-pulse/shared";
import { useMutation } from "@tanstack/react-query";
import { getFromApi } from "../../api/client.ts";
import { Button } from "../../components/button.tsx";
import { ErrorText } from "../../components/error-text.tsx";

export function DownloadButton() {
  const download = useMutation({
    mutationFn: () => getFromApi("/me/export", exportSchema),
    onSuccess: (data) => saveFile(`life-pulse-${data.exportedAt.slice(0, 10)}.json`, JSON.stringify(data, null, 2)),
  });
  return (
    <div className="flex flex-wrap items-center gap-4">
      <Button look="outline" disabled={download.isPending} onClick={() => download.mutate()}>
        Download my data
      </Button>
      <span role="status">{download.isSuccess && "Downloaded."}</span>
      {download.error && <ErrorText>{download.error.message}</ErrorText>}
    </div>
  );
}

function saveFile(name: string, text: string): void {
  const address = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = address;
  link.download = name;
  link.click();
  // Not at once, because some browsers read the file a moment later.
  setTimeout(() => URL.revokeObjectURL(address), 60_000);
}
