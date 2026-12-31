import { dayIn, daysLeftText, planTexts, projectOrder, sections, type Project } from "@life-pulse/shared";
import { useQuery } from "@tanstack/react-query";
import { Folder, Plus } from "lucide-react";
import { Link } from "react-router";
import { usePageTitle } from "../../app/use-page-title.ts";
import { Answer } from "../../components/answer.tsx";
import { blockColors } from "../../components/block-colors.ts";
import { ButtonLink } from "../../components/button.tsx";
import { DayTabs } from "../../components/day-tabs.tsx";
import { Dots } from "../../components/dots.tsx";
import { PageHeader } from "../../components/page-header.tsx";
import { SearchLink } from "../../components/search-link.tsx";
import { StateMessage } from "../../components/state-message.tsx";
import { projectsQuery } from "../plans/plans.ts";
import { useProfile } from "../session/use-session.ts";

export function ProjectsPage() {
  const { name, color } = sections.projects;
  usePageTitle(name);
  return (
    <>
      <PageHeader title={name} color={color} action={<SearchLink />}>
        <DayTabs />
      </PageHeader>
      <ButtonLink to="/projects/new" className="mx-1 self-start">
        <Plus aria-hidden size={20} />
        Add a project
      </ButtonLink>
      <Answer question={useQuery(projectsQuery)}>
        {({ projects }) =>
          projects.length === 0 ? (
            <StateMessage icon={Folder} title="No projects yet" text={planTexts.noProjects} />
          ) : (
            <ul className="grid gap-2.5 lg:grid-cols-2">
              {projects.toSorted(projectOrder).map((project) => (
                <li key={project.id} className="flex">
                  <ProjectBlock project={project} />
                </li>
              ))}
            </ul>
          )
        }
      </Answer>
    </>
  );
}

function ProjectBlock({ project }: { project: Project }) {
  const { id, name, deadline, finishedAt, doneCount, todoCount, isSample } = project;
  const { timeZone, demo } = useProfile();
  const isFinished = finishedAt !== null;
  const facts = [
    isFinished ? "Finished" : deadline && daysLeftText(deadline, dayIn(timeZone, new Date())),
    isSample && !demo && "Sample",
  ].filter(Boolean);
  return (
    <Link
      to={`/projects/${id}`}
      className={`flex min-w-0 grow flex-col gap-2 rounded-block p-5 transition-opacity hover:opacity-90 ${blockColors[isFinished ? "quietSurface" : "projects"]}`}
    >
      <span className="flex flex-wrap items-baseline justify-between gap-x-4">
        <span className="min-w-0 text-lg font-semibold wrap-anywhere">{name}</span>
        <span className="text-sm">{facts.join(", ")}</span>
      </span>
      <span className="text-4xl font-semibold">
        {doneCount}/{todoCount}
      </span>
      {!isFinished && todoCount > 0 && <Dots done={doneCount} all={todoCount} />}
    </Link>
  );
}
