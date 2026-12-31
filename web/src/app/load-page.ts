import type { ComponentType } from "react";

/** The file of a page did not come. The page with the error decides what to do. */
export class PageNotLoaded extends Error {
  override readonly name = "PageNotLoaded";
}

/**
 * For `lazy` in the routes: a page is in a file of its own, and the browser asks for it when somebody opens the page.
 * Until it is there, the page before stays.
 */
export function pageFrom<Name extends string>(load: () => Promise<Record<Name, ComponentType>>, name: Name) {
  return async () => {
    try {
      return { Component: (await load())[name] };
    } catch (cause) {
      throw new PageNotLoaded(`${name} could not be loaded`, { cause });
    }
  };
}

const key = "reloaded-at";
const shortestPause = 60_000;

/**
 * After a new version went live, the files of the old one are gone, and a browser that still shows the old one asks for
 * them. Loading everything again brings the new one. Returns `false` when that would not help.
 */
export async function loadNewVersion(): Promise<boolean> {
  // Without internet, loading again would only bring the error page of the browser.
  const isThere = await fetch("/", { method: "HEAD", cache: "no-store" }).then(({ ok }) => ok, () => false);
  if (!isThere || !isFirstTry()) return false;
  window.location.reload();
  return true;
}

/** Once a minute at most, so a file that never comes does not load the page again for ever. */
function isFirstTry(): boolean {
  try {
    if (Date.now() - Number(sessionStorage.getItem(key)) < shortestPause) return false;
    sessionStorage.setItem(key, String(Date.now()));
    return true;
  } catch {
    // Without the storage of the browser, nothing would stop it.
    return false;
  }
}
