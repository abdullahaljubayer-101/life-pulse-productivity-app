import { dayIn, daysLeftText, homeTexts, sections, type Project } from "@life-pulse/shared";
import { Dots } from "../../components/dots.tsx";
import { useProfile } from "../session/use-session.ts";
import { BigText, HomeTile, TileText } from "./home-tile.tsx";

/** The unfinished project with the next deadline. */
export function ProjectTile({ project }: { project: Project | null }) {
  const { timeZone } = useProfile();
  if (!project) {
    return (
      <HomeTile section="projects" name={sections.projects.name} label={homeTexts.noProject}>
        <TileText>{homeTexts.noProject}</TileText>
      </HomeTile>
    );
  }
  const { id, name, deadline, doneCount, todoCount } = project;
  const left = deadline && daysLeftText(deadline, dayIn(timeZone, new Date()));
  const label = [`${doneCount} of ${todoCount} done`, left].filter(Boolean).join(", ");
  return (
    <HomeTile section="projects" to={`/projects/${id}`} name={name} label={label} detail={left}>
      <BigText isWide>{`${doneCount}/${todoCount}`}</BigText>
      {todoCount > 0 && <Dots done={doneCount} all={todoCount} />}
    </HomeTile>
  );
}
