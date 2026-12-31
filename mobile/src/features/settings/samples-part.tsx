import { countAllSamples, missingSamples, planTexts, samplesSchema, type Samples } from "@life-pulse/shared";
import { useMutation, useQuery } from "@tanstack/react-query";
import { View } from "react-native";
import { sendToApi } from "../../api/client.ts";
import { Answer } from "../../components/answer.tsx";
import { AppText } from "../../components/app-text.tsx";
import { AskFirst } from "../../components/ask-first.tsx";
import { Button } from "../../components/button.tsx";
import { ErrorText } from "../../components/error-text.tsx";
import { Part } from "../../components/part.tsx";
import { samplesQuery, useRefreshPlans } from "../plans/plans.ts";

/** The examples of a new account. One tap shows what would go, and the second one removes it. */
export function SamplesPart() {
  const refresh = useRefreshPlans();
  const change = useMutation({
    mutationFn: (method: "POST" | "DELETE") => sendToApi(method, "/me/sample-data", samplesSchema),
    onSuccess: () => refresh(),
  });
  const add = (title: string) => (
    <>
      <Button title={title} look="outline" disabled={change.isPending} onPress={() => change.mutate("POST")} className="self-start" />
      {change.error && change.variables === "POST" && <ErrorText>{change.error.message}</ErrorText>}
    </>
  );
  const done = change.isSuccess ? (change.variables === "DELETE" ? planTexts.samplesRemoved : planTexts.samplesAdded) : "";

  return (
    <Part title="Sample data">
      <Answer question={useQuery(samplesQuery)}>
        {(samples) =>
          countAllSamples(samples) > 0 ? (
            <>
              <Remove samples={samples} change={change} />
              {missingSamples(samples).length > 0 && (
                <>
                  <AppText color="quiet">{planTexts.missingSamples(samples)}</AppText>
                  {add("Add the missing samples")}
                </>
              )}
            </>
          ) : (
            <>
              <AppText color="quiet">{planTexts.noSamples}</AppText>
              {add("Add sample data")}
            </>
          )
        }
      </Answer>
      <AppText accessibilityLiveRegion="polite">{done}</AppText>
    </Part>
  );
}

interface RemoveProps {
  samples: Samples;
  change: { isPending: boolean; error: Error | null; variables: string | undefined; mutate: (method: "DELETE") => void };
}

function Remove({ samples, change }: RemoveProps) {
  return (
    <>
      <AppText color="quiet">{planTexts.samples(samples)}</AppText>
      <AskFirst
        button="Remove the sample data"
        question={
          <View>
            <AppText weight="medium">{`${planTexts.removeSamples(samples)}?`}</AppText>
            <AppText>{planTexts.samplesChanged(samples.changed)}</AppText>
          </View>
        }
        confirm={planTexts.removeSamples(samples)}
        isSending={change.isPending}
        error={change.variables === "DELETE" ? change.error : null}
        onConfirm={() => change.mutate("DELETE")}
      />
    </>
  );
}
