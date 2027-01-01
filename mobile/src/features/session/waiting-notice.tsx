import { offlineTexts } from "@life-pulse/shared";
import { Notice } from "../../components/notice.tsx";
import { useWaitingForLogin } from "./use-session.ts";

/** For somebody whose login has ended by itself. It says only how many, because anybody can look at this page. */
export function WaitingNotice() {
  const count = useWaitingForLogin();
  return count > 0 && <Notice>{offlineTexts.waitsForLogin(count)}</Notice>;
}
