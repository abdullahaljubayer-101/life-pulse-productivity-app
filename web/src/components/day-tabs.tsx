import { NavLink } from "react-router";

const tabs = [
  { to: "/todos", name: "Today" },
  { to: "/calendar", name: "Calendar" },
  { to: "/projects", name: "Projects" },
  { to: "/habits", name: "Habits" },
];

/** The four views that share the place "To-dos" in the bottom bar. On a computer, the side menu has them all. */
export function DayTabs({ on = "block" }: { on?: "block" | "quiet" }) {
  const look =
    on === "block"
      ? "border-on-block aria-[current=page]:bg-on-block aria-[current=page]:text-white"
      : "border-text aria-[current=page]:bg-text aria-[current=page]:text-background";
  return (
    <nav aria-label="Views" className="md:hidden">
      <ul className="flex flex-wrap gap-2">
        {tabs.map(({ to, name }) => (
          <li key={to}>
            <NavLink
              to={to}
              className={`flex min-h-touch items-center rounded-full border-2 px-3.5 text-sm font-semibold ${look}`}
            >
              {name}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
