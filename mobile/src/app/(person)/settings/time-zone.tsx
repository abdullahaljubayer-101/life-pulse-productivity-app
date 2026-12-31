import { timeZoneChoices } from "@life-pulse/shared";
import { useProfile } from "../../../features/session/use-session.ts";
import { ChoicePage } from "../../../features/settings/choice-page.tsx";

export default function TimeZoneScreen() {
  const { timeZone } = useProfile();
  return (
    <ChoicePage
      title="Time zone"
      search="Search a city"
      choices={timeZoneChoices(timeZone)}
      value={timeZone}
      changeFor={(value) => ({ timeZone: value })}
    />
  );
}
