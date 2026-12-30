import { useEffect } from "react";

/** The name of the page in the browser tab and in the history. */
export function usePageTitle(name: string): void {
  useEffect(() => {
    document.title = `${name} - Life Pulse`;
  }, [name]);
}
