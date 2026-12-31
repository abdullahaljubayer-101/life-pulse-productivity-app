import { greetingAt, homeTexts, hourOf, longDate, sections, type Home } from "@life-pulse/shared";
import { Link } from "react-router";
import { Answer } from "../components/answer.tsx";
import { ButtonLink } from "../components/button.tsx";
import { HomeTile, TileText } from "../features/home/home-tile.tsx";
import { HabitTile } from "../features/home/habit-tile.tsx";
import { MoneyTile } from "../features/home/money-tile.tsx";
import { ProjectTile } from "../features/home/project-tile.tsx";
import { TodosTile } from "../features/home/todos-tile.tsx";
import { homeQuery } from "../features/plans/plans.ts";
import { usePlans } from "../features/plans/use-plans.ts";
import { MyAvatar } from "../features/session/my-avatar.tsx";
import { useProfile } from "../features/session/use-session.ts";
import { usePageTitle } from "./use-page-title.ts";

export function HomePage() {
  usePageTitle("Home");
  const { name, timeZone } = useProfile();
  const now = new Date();

  return (
    <>
      <header className="flex items-start justify-between gap-4 px-1 pt-4 md:pt-0">
        <div className="min-w-0 wrap-anywhere">
          <h1 className="text-3xl font-semibold md:text-4xl">{`${greetingAt(hourOf(now, timeZone))}, ${name}`}</h1>
          <p className="text-quiet-text">{longDate(now, timeZone)}</p>
        </div>
        {/* On a phone, the round button in the bottom bar does the same. */}
        <div className="hidden shrink-0 md:block">
          <ButtonLink to="/add">Add new</ButtonLink>
        </div>
        {/* On a computer, the settings are in the side menu. */}
        <Link to="/settings" aria-label="Settings" className="shrink-0 rounded-full md:hidden">
          <MyAvatar size={48} />
        </Link>
      </header>
      <Answer question={usePlans(homeQuery)}>{(home) => <Tiles home={home} />}</Answer>
    </>
  );
}

function Tiles({ home: { todos, habits, money, project } }: { home: Home }) {
  return (
    <div className="grid grid-pair gap-2.5 lg:grid-cols-3">
      <TodosTile todos={todos} className="col-span-full lg:col-span-1 lg:row-span-2" />
      <MoneyTile money={money} className="order-2 lg:order-none lg:row-span-2" />
      <HabitTile habits={habits} className="order-1 lg:order-none" />
      <ProjectTile project={project} className="order-4 col-span-full lg:order-none lg:col-span-1" />
      <HomeTile section="groups" name={sections.groups.name} className="order-3 col-span-full lg:order-none">
        <TileText>{homeTexts.notBuilt}</TileText>
      </HomeTile>
    </div>
  );
}
