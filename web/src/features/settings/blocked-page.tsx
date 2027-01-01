import { blockTexts, type Blocked } from "@life-pulse/shared";
import { useQuery } from "@tanstack/react-query";
import { usePageTitle } from "../../app/use-page-title.ts";
import { Answer } from "../../components/answer.tsx";
import { Button } from "../../components/button.tsx";
import { ErrorText } from "../../components/error-text.tsx";
import { PageHeader } from "../../components/page-header.tsx";
import { useBlocking } from "../chat/use-blocks.ts";
import { chatsQuery } from "../plans/plans.ts";

export function BlockedPage() {
  usePageTitle("Blocked people");
  return (
    <>
      <PageHeader title="Blocked people" color="quietSurface" back={{ to: "/settings", name: "Settings" }}>
        <p>{blockTexts.about}</p>
      </PageHeader>
      <Answer question={useQuery(chatsQuery)}>
        {({ blocked }) =>
          blocked.length === 0 ? (
            <p className="px-1 text-quiet-text">{blockTexts.none}</p>
          ) : (
            <ul className="flex max-w-xl flex-col px-1">
              {blocked.map((person) => (
                <PersonRow key={person.id} person={person} />
              ))}
            </ul>
          )
        }
      </Answer>
    </>
  );
}

function PersonRow({ person }: { person: Blocked }) {
  const blocking = useBlocking();
  return (
    <li className="flex flex-col gap-2 border-b border-line py-3">
      <div className="flex items-center justify-between gap-3">
        <span className="min-w-0 wrap-anywhere">{person.name}</span>
        <Button look="outline" aria-label={`Unblock ${person.name}`} disabled={blocking.isPending} onClick={() => blocking.mutate({ person, isBlocked: false })}>
          Unblock
        </Button>
      </div>
      {blocking.error && <ErrorText>{blocking.error.message}</ErrorText>}
    </li>
  );
}
