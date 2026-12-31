import { AppText } from "./app-text.tsx";

/** Something did not work. Screen readers read it at once. */
export function ErrorText({ children }: { children: string }) {
  return (
    <AppText accessibilityRole="alert" accessibilityLiveRegion="assertive" weight="medium" color="error">
      {children}
    </AppText>
  );
}
