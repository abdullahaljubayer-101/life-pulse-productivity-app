import { Outlet, useNavigation } from "react-router";
import { Loading } from "../components/loading.tsx";

/** Around every page. While the next one is on its way, the page before stays, and a slow connection gets a sign of life. */
export function Root() {
  const isLoading = useNavigation().state !== "idle";
  return (
    <>
      <Outlet />
      {isLoading && (
        <div className="animate-late pointer-events-none fixed inset-x-0 top-3 z-20 flex justify-center">
          <div className="rounded-full bg-text px-5 py-2 text-background">
            <Loading text="Loading" />
          </div>
        </div>
      )}
    </>
  );
}
