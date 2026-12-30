import { renderRouter } from "expo-router/testing-library";

/** Opens the whole app at one address, with an API that answers like this. Without an answer, the API is still starting. */
export async function openApp(path: string, answer: () => Promise<Response> = () => new Promise(() => undefined)) {
  const ask = jest.fn<Promise<Response>, [string, RequestInit?]>(() => answer());
  globalThis.fetch = ask as unknown as typeof fetch;
  await renderRouter("./src/app", { initialUrl: path });
  return ask;
}
