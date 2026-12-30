import type { FileStorage } from "../../ports/file-storage.ts";
import { connect, type SupabaseOptions } from "./client.ts";

/** What the library gives back. It does not export the type. */
type StorageError = Error & { status?: number | undefined; statusCode?: string | undefined };

/** Keeps files in one private bucket. The person who deploys makes it with database/bucket.sql. */
export class SupabaseFileStorage implements FileStorage {
  private readonly files;

  constructor(options: SupabaseOptions, bucket: string) {
    this.files = connect(options).storage.from(bucket);
  }

  async put(key: string, bytes: Uint8Array, type: string): Promise<void> {
    const { error } = await this.files.upload(key, bytes, { contentType: type, upsert: true });
    if (error) throw failure("save a file", error);
  }

  async read(key: string): Promise<Uint8Array | null> {
    const { data, error } = await this.files.download(key);
    if (error && isMissing(error)) return null;
    if (error) throw failure("read a file", error);
    return new Uint8Array(await data.arrayBuffer());
  }

  async temporaryLink(key: string, seconds: number): Promise<string | null> {
    const { data, error } = await this.files.createSignedUrl(key, seconds);
    if (error && isMissing(error)) return null;
    if (error) throw failure("make a link", error);
    return data.signedUrl;
  }

  async remove(keys: string[]): Promise<void> {
    if (keys.length === 0) return;
    const { error } = await this.files.remove(keys);
    if (error) throw failure("remove files", error);
  }
}

const isMissing = ({ statusCode, message }: StorageError) => statusCode === "404" && message === "Object not found";

/** Without the message of the service, which could repeat the name of a file. */
const failure = (step: string, { name, status, statusCode }: StorageError) =>
  new Error(`Supabase Storage could not ${step} (${name}, status ${statusCode ?? status ?? "none"})`);
