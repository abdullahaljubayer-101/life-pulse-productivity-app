import { useQuery } from "@tanstack/react-query";
import { fetchHello } from "./api.ts";
import { Logo } from "./logo.tsx";

export function App() {
  const hello = useQuery({ queryKey: ["hello"], queryFn: fetchHello, enabled: false, retry: false });

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-8 p-4">
      <div className="flex min-h-72 grow items-center justify-center rounded-block bg-todos">
        <Logo height={140} />
      </div>
      <div className="flex flex-col gap-4 px-2 pb-4">
        <h1 className="text-5xl font-bold tracking-tight">Life Pulse</h1>
        <p className="text-lg text-quiet-text">To-dos, money, habits and group plans in one app.</p>
        <button
          type="button"
          disabled={hello.isFetching}
          onClick={() => void hello.refetch()}
          className="min-h-touch cursor-pointer rounded-full bg-text px-6 py-4 text-lg font-semibold text-background disabled:cursor-default"
        >
          {hello.isFetching ? "Asking the API..." : "Say hello to the API"}
        </button>
        <p role="status" className="min-h-7 text-center">
          {hello.isError ? "The API did not answer. Please try again." : hello.data?.message}
        </p>
      </div>
    </main>
  );
}
