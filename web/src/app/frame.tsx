import { useLayoutEffect, useRef, type ReactNode } from "react";
import { Outlet, ScrollRestoration, useLocation, useMatch } from "react-router";
import { ProblemBar } from "../components/problem-bar.tsx";
import { DemoBar } from "../features/session/demo-bar.tsx";

interface FrameProps {
  /** On a computer, at the side. */
  menu?: ReactNode;
  /** On a phone, at the bottom. */
  bar?: ReactNode;
}

/** What is around every page of somebody who is logged in. */
export function Frame({ menu, bar }: FrameProps) {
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
      {menu}
      <main
        ref={content}
        id="content"
        tabIndex={-1}
        className={`outline-none flex min-w-0 grow flex-col p-4 md:gap-4 md:py-6 md:pr-6 ${isChat ? "pb-0" : `gap-4 ${bar ? "pb-28" : ""}`} md:pb-6`}
      >
        <DemoBar />
        <Outlet />
      </main>
      <ProblemBar />
      {!isChat && bar}
      <ScrollRestoration />
    </div>
  );
}
