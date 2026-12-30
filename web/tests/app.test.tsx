import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { App } from "../src/app.tsx";

function openApp(answer: () => Promise<Response>) {
  vi.stubGlobal("fetch", vi.fn(answer));
  render(
    <QueryClientProvider client={new QueryClient()}>
      <App />
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test("shows the answer of the API", async () => {
  openApp(() => Promise.resolve(Response.json({ message: "Hello from the test" })));
  expect(screen.getByRole("img", { name: "Life Pulse logo" })).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: "Say hello to the API" }));
  expect(await screen.findByText("Hello from the test")).toBeTruthy();
  expect(fetch).toHaveBeenCalledExactlyOnceWith("/api/hello");
});

test.each([
  ["the API is down", () => Promise.reject(new TypeError("Failed to fetch"))],
  ["the API has an error", () => Promise.resolve(new Response("", { status: 500 }))],
  ["the answer has another shape", () => Promise.resolve(Response.json({ text: "Hello" }))],
])("says so when %s", async (_, answer) => {
  openApp(answer);
  fireEvent.click(screen.getByRole("button"));
  expect(await screen.findByText("The API did not answer. Please try again.")).toBeTruthy();
});
