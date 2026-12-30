import { createContext, useContext, useEffect, type Dispatch, type SetStateAction } from "react";

/** Counts the pages on the screen that need a dark clock. The first layout has the number. */
export const DarkClocks = createContext<Dispatch<SetStateAction<number>>>(() => undefined);

/**
 * The clock of the phone needs dark letters on a coloured block, also in the dark theme.
 * Counting works in any order, because the next page can appear before the last one has gone.
 */
export function useDarkClock(isNeeded: boolean) {
  const setDarkClocks = useContext(DarkClocks);
  useEffect(() => {
    if (!isNeeded) return;
    setDarkClocks((count) => count + 1);
    return () => setDarkClocks((count) => count - 1);
  }, [isNeeded, setDarkClocks]);
}
