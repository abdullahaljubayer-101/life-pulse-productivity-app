import { dayIn, daysLeftText, maxLengths, membersText, planTexts, sections, type Day, type Found, type Group, type Project } from "@life-pulse/shared";
import { SearchX } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router";
import { usePageTitle } from "../../app/use-page-title.ts";
import { Answer } from "../../components/answer.tsx";
import { PageHeader } from "../../components/page-header.tsx";
import { StateMessage } from "../../components/state-message.tsx";
import { TextField } from "../../components/text-field.tsx";
import { HabitRows } from "../habits/habit-rows.tsx";
import { EntryRow } from "../money/entry-row.tsx";
import { searchQuery } from "../plans/plans.ts";
import { usePlans } from "../plans/use-plans.ts";
import { useProfile } from "../session/use-session.ts";
import { TodoList } from "../todos/todo-list.tsx";

const typingPause = 300;

/** The words are in the address, so they are still there after a look at something that was found. */
export function SearchPage() {
  usePageTitle("Search");
  const [params, setParams] = useSearchParams();
  const [text, setText] = useState(params.get("text") ?? "");
  const wanted = (params.get("text") ?? "").trim();

  useEffect(() => {
    if (text.trim() === wanted) return;
    const timer = setTimeout(() => setParams(text.trim() ? { text: text.trim() } : {}, { replace: true }), typingPause);
    return () => clearTimeout(timer);
  }, [text, wanted, setParams]);

  return (
    <>
      <PageHeader title="Search" color="quietSurface" />
      <TextField
        label="What are you looking for?"
        type="search"
        autoFocus
        maxLength={maxLengths.search}
        hint={planTexts.search}
        value={text}
        className="max-w-2xl px-1"
        onChange={(event) => setText(event.target.value)}
      />
      {wanted && <Results key={wanted} text={wanted} />}
    </>
  );
}

function Results({ text }: { text: string }) {
  return (
    <div aria-live="polite" className="flex max-w-2xl flex-col gap-6 px-1">
      <Answer question={usePlans(searchQuery(text))}>
        {(found) =>
          Object.values(found).every((list) => list.length === 0) ? (
            <StateMessage icon={SearchX} title="Nothing found" text={planTexts.nothingFound} />
          ) : (
            <Lists found={found} />
          )
        }
      </Answer>
    </div>
  );
}

function Lists({ found: { todos, projects, habits, entries, groups } }: { found: Found }) {
  const { timeZone } = useProfile();
  const today = dayIn(timeZone, new Date());
  return (
    <>
      <TodoList name={sections.todos.name} todos={todos} now={todos} />
      {projects.length > 0 && (
        <FoundPart name={sections.projects.name}>
          <ProjectRows projects={projects} today={today} />
        </FoundPart>
      )}
      {habits.length > 0 && (
        <FoundPart name={sections.habits.name}>
          <HabitRows habits={habits} />
        </FoundPart>
      )}
      {entries.length > 0 && (
        <FoundPart name={sections.money.name}>
          <ul>
            {entries.map((entry) => (
              <EntryRow key={entry.id} entry={entry} today={today} />
            ))}
          </ul>
        </FoundPart>
      )}
      {groups.length > 0 && (
        <FoundPart name={sections.groups.name}>
          <GroupRows groups={groups} />
        </FoundPart>
      )}
    </>
  );
}

function GroupRows({ groups }: { groups: Group[] }) {
  return (
    <ul>
      {groups.map(({ id, name, members }) => (
        <li key={id} className="border-b border-line">
          <Link to={`/groups/${id}/chat`} className="flex min-h-14 flex-col justify-center py-2">
            <span className="font-medium wrap-anywhere">{name}</span>
            <span className="text-sm text-quiet-text">{membersText(members.length)}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function FoundPart({ name, children }: { name: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="pb-1 text-xl font-semibold">{name}</h2>
      {children}
    </section>
  );
}

function ProjectRows({ projects, today }: { projects: Project[]; today: Day }) {
  return (
    <ul>
      {projects.map(({ id, name, deadline, finishedAt }) => (
        <li key={id} className="border-b border-line">
          <Link to={`/projects/${id}`} className="flex min-h-14 flex-col justify-center py-2">
            <span className="font-medium wrap-anywhere">{name}</span>
            <span className="text-sm text-quiet-text">{finishedAt ? "Finished" : deadline && daysLeftText(deadline, today)}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
