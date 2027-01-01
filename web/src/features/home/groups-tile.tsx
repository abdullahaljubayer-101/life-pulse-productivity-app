import { homeTexts, sections } from "@life-pulse/shared";
import { useQuery } from "@tanstack/react-query";
import { groupsQuery } from "../plans/plans.ts";
import { BigText, HomeTile, TileText } from "./home-tile.tsx";

/** The groups of the person, by name. */
export function GroupsTile({ className }: { className?: string }) {
  const { data } = useQuery(groupsQuery);
  const groups = data?.groups ?? [];
  return (
    <HomeTile section="groups" name={sections.groups.name} className={className}>
      {groups.length > 0 && <BigText>{String(groups.length)}</BigText>}
      <TileText>{groups.length > 0 ? groups.map(({ name }) => name).join(", ") : data ? homeTexts.noGroups : ""}</TileText>
    </HomeTile>
  );
}
