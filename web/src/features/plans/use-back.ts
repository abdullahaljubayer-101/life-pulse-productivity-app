import { useLocation } from "react-router";

/** A page to go back to. */
interface Back {
  to: string;
  name: string;
}

const names: Record<string, string> = {
  home: "Home", todos: "To-dos", projects: "Project", groups: "Group", habits: "Habits", money: "Money", calendar: "Calendar", search: "Search",
};

/** Give it to a link as its state. The next page then knows where somebody has come from. */
export function useHere(): { back: Back } {
  const { pathname, search } = useLocation();
  return { back: { to: pathname + search, name: pathname.endsWith("/chat") ? "Chat" : (names[pathname.split("/")[1]!] ?? "Back") } };
}

/** One to-do can be opened from many pages. `usual` is for somebody who opens its address directly. */
export function useBack(usual: Back): Back {
  const { back } = (useLocation().state ?? {}) as { back?: Back };
  return back ?? usual;
}
