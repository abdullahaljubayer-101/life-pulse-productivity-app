import { allUnread, sections, unreadLabel } from "@life-pulse/shared";
import { useQuery } from "@tanstack/react-query";
import { House, Plus, Search, type LucideIcon } from "lucide-react";
import { useLayoutEffect, useRef } from "react";
import { Link, NavLink, Outlet, ScrollRestoration, useLocation, useMatch } from "react-router";
import { Logo } from "../components/logo.tsx";
import { ProblemBar } from "../components/problem-bar.tsx";
import { sectionIcons } from "../components/section-icons.ts";
import { Unread } from "../components/unread.tsx";
import { chatsQuery } from "../features/plans/plans.ts";
import { DemoBar } from "../features/session/demo-bar.tsx";
import { MyAvatar } from "../features/session/my-avatar.tsx";
import { useProfile } from "../features/session/use-session.ts";

interface Place {
  to: string;
  name: string;
  icon: LucideIcon;
}

const home: Place = { to: "/home", name: "Home", icon: House };
const search: Place = { to: "/search", name: "Search", icon: Search };
const place = (key: keyof typeof sections): Place => ({ to: `/${key}`, name: sections[key].name, icon: sectionIcons[key] });

/** Everything after the start page: a side menu on a computer, and the same bottom bar as in the phone app below that. */
export function AppFrame() {
  const { pathname } = useLocation();
  const content = useRef<HTMLElement>(null);
  const shownPath = useRef(pathname);
  // A chat is as high as the window. Its messages scroll, and the field stays where it is.
  const isChat = useMatch("/groups/:id/chat") !== null;

  // The browser does not notice that the page has changed. Moving the focus lets a screen reader read the new one.
  // It happens before the page is shown, so it never takes an input away from somebody who types already. A page like
  // the search has put the focus into its input by then, and keeps it.
  useLayoutEffect(() => {
    if (shownPath.current === pathname) return;
    shownPath.current = pathname;
    if (!content.current?.contains(document.activeElement)) content.current?.focus({ preventScroll: true });
  }, [pathname]);

  return (
    <div className={`mx-auto flex max-w-7xl ${isChat ? "h-dvh" : "min-h-dvh"}`}>
      <a
        href="#content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-20 focus:rounded-full focus:bg-text focus:px-5 focus:py-3 focus:text-background"
      >
        Skip to the content
      </a>
      <SideMenu />
      <main ref={content} id="content" tabIndex={-1} className={`outline-none flex min-w-0 grow flex-col p-4 md:gap-4 md:py-6 md:pr-6 ${isChat ? "pb-0" : "gap-4 pb-28"} md:pb-6`}>
        <DemoBar />
        <Outlet />
      </main>
      <ProblemBar />
      {!isChat && <BottomBar />}
      <ScrollRestoration />
    </div>
  );
}

function SideMenu() {
  const { name } = useProfile();
  const places = [home, place("todos"), place("calendar"), place("projects"), place("habits"), place("groups"), place("money"), search];
  return (
    <header className="sticky top-0 hidden h-dvh w-54 shrink-0 flex-col gap-6 overflow-y-auto p-4 md:flex">
      <Link to="/home" className="flex min-h-touch items-center gap-3 px-1 text-2xl font-semibold">
        <Logo height={32} />
        Life Pulse
      </Link>
      <nav aria-label="Main">
        <ul className="flex flex-col gap-1">
          {places.map(({ to, name, icon: Icon }) => (
            <li key={to}>
              <NavLink
                to={to}
                className="flex min-h-12 items-center gap-3 rounded-full px-4 font-medium hover:bg-quiet-surface aria-[current=page]:bg-text aria-[current=page]:text-background"
              >
                <Icon aria-hidden size={20} />
                {name}
                {to === "/groups" && <NewMessages className="ml-auto" />}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <NavLink
        to="/settings"
        className="mt-auto flex min-h-14 items-center gap-3 rounded-full px-2 font-medium hover:bg-quiet-surface aria-[current=page]:bg-text aria-[current=page]:text-background"
      >
        <MyAvatar size={40} />
        <span className="flex min-w-0 flex-col">
          <span className="truncate">{name}</span>
          <span className="text-sm">Settings</span>
        </span>
      </NavLink>
    </header>
  );
}

/** How many messages are new in all groups together. */
function NewMessages({ className }: { className: string }) {
  const { data } = useQuery(chatsQuery);
  const unread = allUnread(data?.chats ?? []);
  return <Unread count={unread} label={unreadLabel(unread)} className={className} />;
}

/** Calendar, projects and habits are inside To-dos on a phone. */
const insideTodos = ["/todos", "/calendar", "/projects", "/habits"];

function BottomBar() {
  const { pathname } = useLocation();
  const item = ({ to, name, icon: Icon }: Place) => {
    const isHere = to === "/todos" ? insideTodos.includes(`/${pathname.split("/")[1]}`) : pathname === to;
    return (
      <li key={to} className="flex-1">
        <Link
          to={to}
          aria-current={isHere ? "page" : undefined}
          className={`relative flex min-h-14 flex-col items-center justify-center gap-1 text-xs ${isHere ? "font-semibold" : "text-quiet-text"}`}
        >
          <Icon aria-hidden size={22} />
          {name}
          {to === "/groups" && <NewMessages className="absolute top-0.5 left-[calc(50%+0.35rem)]" />}
        </Link>
      </li>
    );
  };

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-background px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] md:hidden"
    >
      <ul className="mx-auto flex max-w-lg items-center">
        {item(home)}
        {item(place("todos"))}
        <li className="flex flex-1 justify-center">
          <NavLink
            to="/add"
            aria-label="Add"
            className="flex size-14 items-center justify-center rounded-full bg-text text-background"
          >
            <Plus aria-hidden size={26} />
          </NavLink>
        </li>
        {item(place("groups"))}
        {item(place("money"))}
      </ul>
    </nav>
  );
}
