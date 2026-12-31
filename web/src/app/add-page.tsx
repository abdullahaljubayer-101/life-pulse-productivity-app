import { sections, type SectionKey } from "@life-pulse/shared";
import { ArrowRight } from "lucide-react";
import { Link } from "react-router";
import { blockColors } from "../components/block-colors.ts";
import { PageHeader } from "../components/page-header.tsx";
import { sectionIcons } from "../components/section-icons.ts";
import { usePageTitle } from "./use-page-title.ts";

const kinds: { key: SectionKey; name: string; to: string; isSoon?: boolean }[] = [
  { key: "todos", name: "To-do", to: "/todos/new" },
  { key: "projects", name: "Project", to: "/projects/new" },
  { key: "habits", name: "Habit", to: "/habits", isSoon: true },
  { key: "money", name: "Income or spending", to: "/money", isSoon: true },
  { key: "groups", name: "Group", to: "/groups", isSoon: true },
];

export function AddPage() {
  usePageTitle("Add");
  return (
    <>
      <PageHeader title="Add" color="quietSurface">
        <p>What do you want to add?</p>
      </PageHeader>
      <ul className="flex flex-col gap-2.5">
        {kinds.map(({ key, name, to, isSoon }) => {
          const Icon = sectionIcons[key];
          return (
            <li key={key}>
              <Link
                to={to}
                className={`flex min-h-16 items-center gap-4 rounded-block px-5 text-lg font-semibold transition-opacity hover:opacity-90 ${blockColors[sections[key].color]}`}
              >
                <Icon aria-hidden size={24} />
                <span className="grow">{name}</span>
                {isSoon && <span className="text-sm font-normal">Not built yet</span>}
                <ArrowRight aria-hidden size={20} />
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}
