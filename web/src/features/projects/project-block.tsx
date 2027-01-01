import { dayIn, daysLeftText, type Project } from "@life-pulse/shared";
import { Link } from "react-router";
import { blockColors } from "../../components/block-colors.ts";
import { Dots } from "../../components/dots.tsx";
import { useProfile } from "../session/use-session.ts";

/** One project in a list. On the page of its group, the name of the group is not said again. */
export function ProjectBlock({ project, isInGroup = false }: { project: Project; isInGroup?: boolean }) {
  const { id, name, deadline, finishedAt, doneCount, todoCount, isSample, group } = project;
  const { timeZone, demo } = useProfile();
  const isFinished = finishedAt !== null;
  const facts = [
    !isInGroup && group?.name,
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
        <span className="min-w-0 text-sm wrap-anywhere">{facts.join(", ")}</span>
      </span>
      <span className="text-4xl font-semibold">
        {doneCount}/{todoCount}
      </span>
      {!isFinished && todoCount > 0 && <Dots done={doneCount} all={todoCount} />}
    </Link>
  );
}
