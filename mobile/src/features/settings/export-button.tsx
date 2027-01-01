import { exportSchema } from "@life-pulse/shared";
import { useMutation } from "@tanstack/react-query";
import { getFromApi } from "../../api/client.ts";
import { Button } from "../../components/button.tsx";
import { ErrorText } from "../../components/error-text.tsx";
import { phone } from "../offline/phone.ts";
import { shareExport } from "./export-file.ts";

export function ExportButton() {
  const share = useMutation({
    mutationFn: async () => {
      // The API makes the file, so it has to know everything first.
      await phone.open?.loop.now();
      await shareExport(await getFromApi("/me/export", exportSchema));
    },
  });
  return (
    <>
      <Button title="Save my data" look="outline" disabled={share.isPending} onPress={() => share.mutate()} className="self-start" />
      {share.error && <ErrorText>{share.error.message}</ErrorText>}
    </>
  );
}
