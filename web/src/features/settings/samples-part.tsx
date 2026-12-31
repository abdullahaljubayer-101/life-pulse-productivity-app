import { countAllSamples, missingSamples, planTexts, samplesSchema, type Samples } from "@life-pulse/shared";
import { useMutation, useQuery } from "@tanstack/react-query";
import { sendToApi } from "../../api/client.ts";
import { Answer } from "../../components/answer.tsx";
import { AskFirst } from "../../components/ask-first.tsx";
import { Button } from "../../components/button.tsx";
import { ErrorText } from "../../components/error-text.tsx";
import { Part } from "../../components/part.tsx";
import { samplesQuery, useRefreshPlans } from "../plans/plans.ts";

/** The examples of a new account. One press shows what would go, and the second one removes it. */
export function SamplesPart() {
  const refresh = useRefreshPlans();
  const change = useMutation({
    mutationFn: (method: "POST" | "DELETE") => sendToApi(method, "/me/sample-data", samplesSchema),
    onSuccess: () => refresh(),
  });
  const add = (name: string) => (
    <>
      <Button look="outline" className="self-start" disabled={change.isPending} onClick={() => change.mutate("POST")}>
        {name}
      </Button>
      {change.error && change.variables === "POST" && <ErrorText>{change.error.message}</ErrorText>}
    </>
  );
  const done = change.isSuccess && (change.variables === "DELETE" ? planTexts.samplesRemoved : planTexts.samplesAdded);

  return (
    <Part title="Sample data">
      <Answer question={useQuery(samplesQuery)}>
        {(samples) =>
          countAllSamples(samples) > 0 ? (
            <>
              <Remove samples={samples} change={change} />
              {missingSamples(samples).length > 0 && (
                <>
                  <p className="text-quiet-text">{planTexts.missingSamples(samples)}</p>
                  {add("Add the missing samples")}
                </>
              )}
            </>
          ) : (
            <>
              <p className="text-quiet-text">{planTexts.noSamples}</p>
              {add("Add sample data")}
            </>
          )
        }
      </Answer>
      <p role="status">{done}</p>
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
      <p className="text-quiet-text">{planTexts.samples(samples)}</p>
      <AskFirst
        button="Remove the sample data"
        question={
          <div>
            <p className="font-medium">{planTexts.removeSamples(samples)}?</p>
            <p>{planTexts.samplesChanged(samples.changed)}</p>
          </div>
        }
        confirm={planTexts.removeSamples(samples)}
        isSending={change.isPending}
        error={change.variables === "DELETE" ? change.error : null}
        onConfirm={() => change.mutate("DELETE")}
      />
    </>
  );
}
