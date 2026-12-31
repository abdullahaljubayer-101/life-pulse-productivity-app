import type { Server } from "node:http";
import type { INestApplication } from "@nestjs/common";
import type { MemoryAuthProvider } from "../../src/adapters/memory/auth-provider.ts";
import { openBrowser, type Device } from "./devices.ts";

const password = "right password 1";

/** A device where this person is signed in. The account is made with the first use of the name. */
export async function signedIn(app: INestApplication<Server>, auth: MemoryAuthProvider, name: string, device: Device = openBrowser(app)) {
  const email = `${name}@example.com`;
  if (!(await auth.findLogin(email))) auth.addLogin(email, password, true);
  await device.send("post", "/auth/sign-in", { email, password });
  return device;
}
