import { dayIn, daysLeftText, homeTexts, sections, type Project } from "@life-pulse/shared";
import { Dots } from "../../components/dots.tsx";
import { useProfile } from "../session/use-session.ts";
import { BigText, HomeTile, TileText } from "./home-tile.tsx";

/** The unfinished project with the next deadline. */
export function ProjectTile({ project, className }: { project: Project | null; className?: string }) {
  const { timeZone } = useProfile();
  if (!project) {
    return (
      <HomeTile section="projects" name={sections.projects.name} className={className}>
        <TileText>{homeTexts.noProject}</TileText>
      </HomeTile>
    );
  }
  const { id, name, deadline, doneCount, todoCount } = project;
  const left = deadline && daysLeftText(deadline, dayIn(timeZone, new Date()));
  return (
    <HomeTile section="projects" to={`/projects/${id}`} name={name} detail={left} className={className}>
      <BigText>{`${doneCount}/${todoCount}`}</BigText>
      {todoCount > 0 && <Dots done={doneCount} all={todoCount} />}
    </HomeTile>
  );
}
