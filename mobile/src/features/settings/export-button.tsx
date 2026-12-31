import { exportSchema } from "@life-pulse/shared";
import { useMutation } from "@tanstack/react-query";
import { getFromApi } from "../../api/client.ts";
import { Button } from "../../components/button.tsx";
import { ErrorText } from "../../components/error-text.tsx";
import { shareExport } from "./export-file.ts";

export function ExportButton() {
  const share = useMutation({ mutationFn: async () => shareExport(await getFromApi("/me/export", exportSchema)) });
  return (
    <>
      <Button title="Save my data" look="outline" disabled={share.isPending} onPress={() => share.mutate()} className="self-start" />
      {share.error && <ErrorText>{share.error.message}</ErrorText>}
    </>
  );
}
