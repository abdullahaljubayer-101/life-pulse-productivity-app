import { greetingAt, hourOf, longDate, sections, type SectionKey } from "@life-pulse/shared";
import { Link } from "react-router";
import { Avatar } from "../components/avatar.tsx";
import { blockColors } from "../components/block-colors.ts";
import { ButtonLink } from "../components/button.tsx";
import { sectionIcons } from "../components/section-icons.ts";
import { useProfile } from "../features/session/use-session.ts";
import { usePageTitle } from "./use-page-title.ts";

const tiles: { key: SectionKey; place: string }[] = [
  { key: "todos", place: "col-span-full min-h-44 lg:col-span-2" },
  { key: "habits", place: "min-h-36" },
  { key: "money", place: "min-h-36" },
  { key: "groups", place: "col-span-full min-h-24 lg:col-span-2 lg:min-h-36" },
  { key: "projects", place: "col-span-full min-h-24 lg:col-span-2 lg:min-h-36" },
];

export function HomePage() {
  usePageTitle("Home");
  const { name, photoUrl, timeZone } = useProfile();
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
          <Avatar name={name} photoUrl={photoUrl} size={48} />
        </Link>
      </header>
      <ul className="grid grid-pair gap-2.5 lg:grid-cols-4">
        {tiles.map(({ key, place }) => {
          const Icon = sectionIcons[key];
          return (
            <li key={key} className={`flex ${place}`}>
              <Link
                to={`/${key}`}
                className={`flex grow flex-col justify-between gap-4 rounded-block p-5 transition-opacity hover:opacity-90 ${blockColors[sections[key].color]}`}
              >
                <Icon aria-hidden size={28} />
                <span className="text-2xl font-semibold">{sections[key].name}</span>
              </Link>
            </li>
          );
        })}
      </ul>
      <p className="px-1 text-quiet-text">
        These parts are built one after the other. The{" "}
        <Link to="/design" className="font-medium text-text underline">
          building blocks
        </Link>{" "}
        are ready.
      </p>
    </>
  );
}
