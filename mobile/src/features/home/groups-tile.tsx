import { groupsAnswer, homeTexts, sections } from "@life-pulse/shared";
import { usePlans } from "../plans/use-plans.ts";
import { BigText, HomeTile, TileText } from "./home-tile.tsx";

/** The groups of the person, by name. */
export function GroupsTile() {
  const { data: { groups } = { groups: [] } } = usePlans(groupsAnswer);
  const names = groups.map(({ name }) => name).join(", ") || homeTexts.noGroups;
  return (
    <HomeTile section="groups" name={sections.groups.name} label={names}>
      {groups.length > 0 && <BigText>{String(groups.length)}</BigText>}
      <TileText>{names}</TileText>
    </HomeTile>
  );
}
