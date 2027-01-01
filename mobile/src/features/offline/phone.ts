import {
  PhoneChats,
  PhonePlans,
  rowKinds,
  SyncLoop,
  syncAnswerSchema,
  type InputOf,
  type AskApi,
  type ChangeKind,
  type NewChange,
  type NotSaved,
  type PhoneFile,
  type Profile,
} from "@life-pulse/shared";
import { AppState } from "react-native";
import { askTheApi, sendToApi } from "../../api/client.ts";
import { network } from "./network.ts";
import { openLive } from "../chat/open-live.ts";
import { deletePhoneFile, openPhoneFile } from "./phone-database.ts";

/** The API can have to start first, and then it has up to 100 changes to save. */
const longestSync = 60_000;
/** Somebody who logs out waits for the last changes, but not for ever. */
const longestGoodbye = 10_000;

interface Visit {
  profile: Profile;
  file: PhoneFile;
  plans: PhonePlans;
  chats: PhoneChats;
  loop: SyncLoop;
  /** For a demo, which ends by itself. */
  timer?: ReturnType<typeof setTimeout>;
}
interface Ends {
  /** The API does not know this login any more. */
  onLoginOver: () => void;
  onDemoOver: () => void;
}

/** The clock of a phone can be a day ahead. So this counts by the one of the server, as soon as it is known. */
const timeLeft = ({ demo }: Profile, { clockDifference }: PhoneFile) =>
  demo ? new Date(demo.endsAt).getTime() - Date.now() - (clockDifference ?? 0) : Infinity;

/**
 * Everything that this phone keeps of the person who uses it. There is one file, and it belongs to one person. Nobody
 * else ever sees or sends what is in it.
 */
class Phone {
  private visit: Visit | null = null;
  /** `false` when the file could not be opened yet. */
  isStarted = false;
  /** How many changes wait in the file while nobody is logged in. */
  private waitingForLogin = 0;
  private ends: Ends = { onLoginOver: () => undefined, onDemoOver: () => undefined };
  private readonly listeners = new Set<() => void>();

  /** In milliseconds, for the page "What works on this phone". */
  readonly speed = { open: 0, written: 0, shown: 0 };

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  readonly countWaitingForLogin = (): number => this.waitingForLogin;
  /** The plans that are open now. It stays the same object for as long as nobody else logs in. */
  get open(): Visit | null {
    return this.visit;
  }

  /**
   * When the app opens. Gives the person whose plans can be shown at once, also without internet. Without a login
   * nobody sees anything, also not in a file that has come with a backup from another phone.
   */
  start(session: string | null, ends: Ends): { profile: Profile | null; isDemoOver: boolean } {
    this.stop();
    this.ends = ends;
    const begin = performance.now();
    const file = openFile();
    this.isStarted = true;
    const { profile } = file;
    if (session && profile && timeLeft(profile, file) > 0) {
      this.show(file, profile, session);
      this.speed.open = performance.now() - begin;
      return { profile, isDemoOver: false };
    }
    if (session && !profile) {
      // The API says who it is in a moment.
      this.setWaiting(file.countUnsent());
      file.close();
    } else this.putAway(file, profile);
    return { profile: null, isDemoOver: session !== null && profile !== null };
  }
  /** What is kept here, and how fast it is. `null` when nobody is logged in. */
  describe(): string | null {
    const data = this.visit?.plans.getState().data;
    if (!data) return null;
    const count = rowKinds.reduce((sum, kind) => sum + data[kind].size, 0);
    const { open, written, shown } = this.speed;
    const texts = [
      `${count.toLocaleString("en")} things are kept here, for when there is no internet.`,
      open > 0 && `The app has read them in ${Math.ceil(open)} ms.`,
      shown > 0 && `Your last change was written after ${Math.ceil(written)} ms, and the page showed it after ${Math.ceil(shown)} ms.`,
    ];
    return texts.filter(Boolean).join(" ");
  }
  /** When the app is closed. What is in the file stays. */
  stop(): void {
    this.isStarted = false;
    if (!this.visit) return;
    const { file } = this.visit;
    this.leave();
    file.close();
  }

  /** The API has said who is logged in. Gives how many changes of somebody else are in the way. */
  welcome(profile: Profile, session: string): number {
    if (this.visit?.profile.id === profile.id) {
      this.saveProfile(profile);
      return 0;
    }
    this.end();
    let file = openFile();
    if (file.personId !== null && file.personId !== profile.id) {
      const count = file.countUnsent();
      file.close();
      if (count > 0) return count;
      deletePhoneFile();
      file = openFile();
    }
    file.saveProfile(profile);
    this.show(file, profile, session);
    return 0;
  }
  /** So that a new name or currency is also there after a start without internet. */
  saveProfile(profile: Profile): void {
    if (this.visit?.profile.id !== profile.id) return;
    this.visit.profile = profile;
    this.visit.file.saveProfile(profile);
  }

  /** The login has ended. What was not sent waits in the file, until the same person logs in again. */
  end(): void {
    if (!this.visit) return;
    const { file, profile } = this.visit;
    this.leave();
    this.putAway(file, profile);
  }
  /** Removes everything, also what was not sent. */
  forgetAll(): void {
    this.stop();
    this.isStarted = true;
    deletePhoneFile();
    this.setWaiting(0);
  }

  /** Changes something at once, and sends it in a moment. Throws when a rule says no. */
  change<Kind extends ChangeKind>(kind: Kind, rowId: string, input: InputOf<Kind>): void {
    const start = performance.now();
    const { plans, loop, profile } = this.visitOrThrow();
    plans.change({ kind, rowId, input } as NewChange, profile.timeZone);
    this.speed.written = performance.now() - start;
    loop.soon();
    // The page draws right after this, and then comes what has waited for it.
    setTimeout(() => (this.speed.shown = performance.now() - start), 0);
  }
  tryAgain(ones: NotSaved[]): void {
    const { plans, loop } = this.visitOrThrow();
    for (const one of ones) plans.tryAgain(one);
    loop.quietly();
  }

  forget(one: NotSaved): void {
    this.visitOrThrow().plans.forget(one);
  }

  /** Sends what waits. Gives how many changes and messages are still only on this phone. */
  async sendAll(): Promise<number> {
    if (!this.visit) return 0;
    const { plans, chats, loop } = this.visit;
    const count = () => plans.unsentCount + chats.getState().unsentCount;
    if (count() > 0 && network.isConnected()) {
      const isLate = new Promise((resolve) => setTimeout(resolve, longestGoodbye));
      await Promise.race([loop.now().catch(() => undefined), isLate]);
    }
    return count();
  }

  private show(file: PhoneFile, profile: Profile, session: string): void {
    const plans = new PhonePlans(file);
    const ask: AskApi = (method, path, schema, body) => askTheApi(method, path, schema, body, { session });
    const chats = new PhoneChats({
      file,
      myId: profile.id,
      ask,
      openLive,
      groupIds: () => [...(plans.getState().data?.groups.keys() ?? [])],
      onGroupChanged: () => {
        chats.hurry();
        loop.soon();
      },
    });
    const loop: SyncLoop = new SyncLoop({
      plans,
      alsoAsk: () => chats.sync(),
      ask: (question) => sendToApi("POST", "/sync", syncAnswerSchema, question, { session, longestWait: longestSync }),
      onLoginOver: () => this.ends.onLoginOver(),
    });
    this.visit = { profile, file, plans, chats, loop };
    this.setWaiting(0);
    if (profile.demo) this.watchDemo(this.visit);
    loop.setAwake(AppState.currentState !== "background");
  }
  /** Without this, a demo that is over would stay on the phone until there is internet again. */
  private watchDemo(visit: Visit): void {
    const left = timeLeft(visit.profile, visit.file);
    // The API has just opened this demo. If it looks over already, the clock is wrong, and the next answer shows by how much.
    if (left <= 0 && visit.file.clockDifference !== null) return this.ends.onDemoOver();
    visit.timer = setTimeout(() => this.watchDemo(visit), Math.min(Math.max(left, 1000), 60_000));
  }
  /** Nothing of this person happens any more, also when an answer is still on its way. */
  private leave(): void {
    this.visit?.loop.stop();
    this.visit?.chats.stop();
    clearTimeout(this.visit?.timer);
    this.visit = null;
  }
  private putAway(file: PhoneFile, profile: Profile | null): void {
    const count = profile?.demo ? 0 : file.countUnsent();
    if (count > 0) file.forgetAllButUnsent();
    file.close();
    if (count === 0) deletePhoneFile();
    this.setWaiting(count);
  }
  private visitOrThrow(): Visit {
    if (!this.visit) throw new Error("Nobody is logged in");
    return this.visit;
  }
  private setWaiting(count: number): void {
    if (count === this.waitingForLogin) return;
    this.waitingForLogin = count;
    for (const listener of this.listeners) listener();
  }
}

/** A problem of the phone can be over in a moment. The file stays as it is, and the page has a button to try again. */
function openFile(): PhoneFile {
  try {
    return openPhoneFile();
  } catch (error) {
    console.warn("The file with the plans could not be opened", error);
    throw new Error("This phone cannot open your plans right now. Maybe its storage is full. Nothing is lost.", { cause: error });
  }
}

export const phone = new Phone();
