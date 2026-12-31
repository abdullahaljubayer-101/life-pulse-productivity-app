import { useRouter, type Href } from "expo-router";

/** Goes back to the page before. A link from outside can open a page first, and then there is only the usual one. */
export function useLeavePage(usual: Href) {
  const router = useRouter();
  return () => (router.canGoBack() ? router.back() : router.replace(usual));
}
