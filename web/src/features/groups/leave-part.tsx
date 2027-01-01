import { leavingOf, leftGroupSchema, type Group, type Project } from "@life-pulse/shared";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { useNavigate } from "react-router";
import { sendToApi } from "../../api/client.ts";
import { AskFirst } from "../../components/ask-first.tsx";
import { SelectField } from "../../components/select-field.tsx";
import { useRefreshPlans } from "../plans/plans.ts";
import { useProfile } from "../session/use-session.ts";

/** An owner chooses who comes next. Nobody leaves without knowing what happens with the shared projects. */
export function LeavePart({ group, projects }: { group: Group; projects: Project[] }) {
  const { id: myId } = useProfile();
  const { text, choices, isEnd } = leavingOf(group, myId, projects);
  const [chosen, setChosen] = useState("");
  const navigate = useNavigate();
  const refresh = useRefreshPlans();
  const newOwnerId = choices.some(({ id }) => id === chosen) ? chosen : choices[0]?.id;
  const leave = useMutation({
    mutationFn: () => sendToApi("POST", `/groups/${group.id}/leave`, leftGroupSchema, { newOwnerId }),
    onSuccess: async () => {
      await navigate("/groups", { replace: true });
      await refresh();
    },
  });
  return (
    <AskFirst
      button={isEnd ? "Leave and delete the group" : "Leave the group"}
      question={
        <>
          <p>{text}</p>
          {choices.length > 0 && (
            <SelectField
              label="Who is the owner after you?"
              choices={choices.map(({ id, name }) => ({ value: id, name }))}
              value={newOwnerId}
              onChange={(event) => setChosen(event.target.value)}
            />
          )}
        </>
      }
      confirm={isEnd ? "Delete the group" : "Leave the group"}
      isSending={leave.isPending || leave.isSuccess}
      error={leave.error}
      onConfirm={() => leave.mutate()}
    />
  );
}
