import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { SupabaseAuthProvider } from "../../src/adapters/supabase/auth-provider.ts";
import { connect } from "../../src/adapters/supabase/client.ts";
import { SupabaseFileStorage } from "../../src/adapters/supabase/file-storage.ts";
import { createTestBucket, hasSupabaseServers, startProject, testSecretKey } from "../helpers/supabase-servers.ts";
import { describeAuthProvider } from "./auth-provider.contract.ts";
import { describeFileStorage } from "./file-storage.contract.ts";

describe.skipIf(!hasSupabaseServers)("with the real servers of Supabase", () => {
  let project: Awaited<ReturnType<typeof startProject>>;
  beforeAll(async () => {
    project = await startProject();
  });
  afterAll(() => project.close());

  const options = () => ({ url: project.url, secretKey: testSecretKey });

  describeAuthProvider("Supabase Auth", () => {
    const addLogin = async (email: string, password: string, isConfirmed: boolean) => {
      const { error } = await connect(options()).auth.admin.createUser({ email, password, email_confirm: isConfirmed });
      if (error) throw error;
    };
    return Promise.resolve({ auth: new SupabaseAuthProvider(options()), addLogin });
  });

  it("leaves the sessions of my other apps open, and marks the logins that it has made", async () => {
    const auth = new SupabaseAuthProvider(options());
    const email = `person-${crypto.randomUUID()}@example.com`;
    const login = await auth.createLogin(email, "right password 1");
    const { data } = await connect(options()).auth.admin.getUserById(login!.subject);
    expect(data.user?.app_metadata).toMatchObject({ app: "life-pulse" });

    const otherApp = connect(options());
    const { data: signedIn } = await otherApp.auth.signInWithPassword({ email, password: "right password 1" });
    await auth.checkPassword(email, "right password 1");
    await auth.checkPassword(email, "wrong password 1");
    await auth.findLogin(email);
    expect((await otherApp.auth.getUser(signedIn.session!.access_token)).error).toBeNull();
  });

  describeFileStorage("Supabase Storage", async () => new SupabaseFileStorage(options(), await createTestBucket(project.url)));

  it("gives a file to nobody without a link, and the link opens only this file", async () => {
    const bucket = await createTestBucket(project.url);
    const files = new SupabaseFileStorage(options(), bucket);
    await files.put("photos/one", Uint8Array.of(1), "image/webp");
    await files.put("photos/two", Uint8Array.of(2), "image/webp");
    for (const path of ["public", "authenticated"]) {
      expect((await fetch(`${project.url}/storage/v1/object/${path}/${bucket}/photos/one`)).ok).toBe(false);
    }
    const link = (await files.temporaryLink("photos/one", 60))!;
    expect((await fetch(link)).ok).toBe(true);
    expect((await fetch(link.replace("photos/one", "photos/two"))).ok).toBe(false);
  });

  it("lets nobody keep a copy for longer than the link lives, and the link opens nothing after its file is deleted", async () => {
    const bucket = await createTestBucket(project.url);
    const files = new SupabaseFileStorage(options(), bucket);
    await files.put("photos/one", Uint8Array.of(1), "image/webp");
    const { data } = await connect(options()).storage.from(bucket).info("photos/one");
    expect(data?.cacheControl).toBe("max-age=0, no-store");

    const link = (await files.temporaryLink("photos/one", 60))!;
    const linkEnds = Date.now() + 60_000;
    const { status, headers } = await fetch(link);
    expect(status).toBe(200);
    expect(headers.get("cache-control") ?? "").not.toMatch(/max-age=[1-9]/);
    expect(Date.parse(headers.get("expires")!)).toBeLessThanOrEqual(linkEnds + 1_000);

    await files.remove(["photos/one"]);
    expect((await fetch(link)).ok).toBe(false);
  });

  it("stops opening a link when its time is over", async () => {
    const files = new SupabaseFileStorage(options(), await createTestBucket(project.url));
    await files.put("photos/one", Uint8Array.of(1), "image/webp");
    const link = (await files.temporaryLink("photos/one", 1))!;
    await new Promise((resolve) => setTimeout(resolve, 2_100));
    expect((await fetch(link)).ok).toBe(false);
  });

  it("says that something is wrong when the bucket is missing, and not that the file is gone", async () => {
    const files = new SupabaseFileStorage(options(), "no-such-bucket");
    await expect(files.read("photos/one")).rejects.toThrow("could not read a file");
    await expect(files.put("photos/one", Uint8Array.of(1), "image/webp")).rejects.toThrow("could not save a file");
  });

  it("repeats no email and no file name when something fails", async () => {
    const closed = { url: project.url, secretKey: "wrong" };
    const auth = new SupabaseAuthProvider(closed).findLogin("someone@example.com");
    await expect(auth).rejects.toThrow("Supabase Auth could not look up a login");
    await expect(auth).rejects.not.toThrow("someone");
    const files = new SupabaseFileStorage(options(), await createTestBucket(project.url)).put(
      "photos/secret-name",
      Uint8Array.of(1),
      "text/plain",
    );
    await expect(files).rejects.toThrow("could not save a file");
    await expect(files).rejects.not.toThrow("secret-name");
  });
});
