import { greetingAt, longDate, sections, type SectionKey } from "@life-pulse/shared";
import { Link } from "react-router";
import { blockColors } from "../components/block-colors.ts";
import { sectionIcons } from "../components/section-icons.ts";
import { ServerBlock } from "../features/server/server-block.tsx";
import { usePageTitle } from "./use-page-title.ts";

const tiles: { key: SectionKey; place: string }[] = [
  { key: "todos", place: "col-span-full min-h-44 lg:col-span-2" },
  { key: "habits", place: "min-h-36" },
  { key: "money", place: "min-h-36" },
  { key: "groups", place: "col-span-full min-h-24 lg:col-span-1 lg:min-h-36" },
  { key: "projects", place: "col-span-full min-h-24 lg:col-span-1 lg:min-h-36" },
];

export function HomePage() {
  usePageTitle("Home");
  const now = new Date();

  return (
    <>
      <header className="px-1 pt-4 md:pt-0">
        <h1 className="text-3xl font-semibold md:text-4xl">{greetingAt(now.getHours())}</h1>
        <p className="text-quiet-text">{longDate(now)}</p>
      </header>
      <ServerBlock />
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
