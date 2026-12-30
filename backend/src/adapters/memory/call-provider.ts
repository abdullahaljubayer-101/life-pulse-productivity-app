import { createHmac, randomBytes, randomUUID } from "node:crypto";
import type { CallEvent, CallPass, CallPerson, CallProvider } from "../../ports/call-provider.ts";

/** Rooms without sound and pictures. `join` and `leave` play the part of an app in a call. */
export class MemoryCallProvider implements CallProvider {
  private readonly rooms = new Map<string, { maxPeople: number; people: Set<string> }>();
  private readonly passes = new Map<string, { room: string; personId: string; expiresAt: Date }>();
  private readonly signingKey = randomBytes(32);

  openRoom(room: string, maxPeople: number): Promise<void> {
    if (!this.rooms.has(room)) this.rooms.set(room, { maxPeople, people: new Set() });
    return Promise.resolve();
  }

  createPass(room: string, person: CallPerson, seconds: number): Promise<CallPass> {
    const token = randomUUID();
    const expiresAt = new Date(Date.now() + seconds * 1000);
    this.passes.set(token, { room, personId: person.id, expiresAt });
    return Promise.resolve({ url: "memory://calls", token, expiresAt });
  }

  closeRoom(room: string): Promise<void> {
    this.rooms.delete(room);
    return Promise.resolve();
  }

  readWebhook(body: string, signature: string): Promise<CallEvent | null> {
    if (signature !== this.sign(body)) return Promise.resolve(null);
    const event = JSON.parse(body) as Omit<CallEvent, "at"> & { at: string };
    return Promise.resolve({ ...event, at: new Date(event.at) } as CallEvent);
  }

  /** Rejects like the real server: without a good pass, in a closed room, and when the room is full. */
  join(token: string): Promise<{ body: string; signature: string }> {
    const pass = this.passes.get(token);
    const room = pass && this.rooms.get(pass.room);
    if (!pass || pass.expiresAt.getTime() <= Date.now()) return Promise.reject(new Error("The pass is not valid"));
    if (!room) return Promise.reject(new Error("The room is closed"));
    if (!room.people.has(pass.personId) && room.people.size >= room.maxPeople) {
      return Promise.reject(new Error("The room is full"));
    }
    room.people.add(pass.personId);
    return Promise.resolve(this.webhook("joined", pass));
  }

  leave(token: string): Promise<{ body: string; signature: string }> {
    const pass = this.passes.get(token);
    if (!pass) return Promise.reject(new Error("The pass is not valid"));
    this.rooms.get(pass.room)?.people.delete(pass.personId);
    return Promise.resolve(this.webhook("left", pass));
  }

  private webhook(kind: "joined" | "left", { room, personId }: { room: string; personId: string }) {
    const body = JSON.stringify({ kind, room, personId, at: new Date() } satisfies CallEvent);
    return { body, signature: this.sign(body) };
  }

  private sign(body: string): string {
    return createHmac("sha256", this.signingKey).update(body).digest("hex");
  }
}
