import type { PushMessage, PushSender, PushTarget } from "../../ports/push-sender.ts";

/** Sends nothing and remembers who would have got what. `forget` plays the part of a phone without the app. */
export class MemoryPushSender implements PushSender {
  readonly sent: { target: PushTarget; message: PushMessage }[] = [];
  private readonly gone = new Set<string>();

  send(targets: PushTarget[], message: PushMessage): Promise<PushTarget[]> {
    const isGone = ({ address }: PushTarget) => this.gone.has(address);
    this.sent.push(...targets.filter((target) => !isGone(target)).map((target) => ({ target, message })));
    return Promise.resolve(targets.filter(isGone));
  }

  forget(target: PushTarget): void {
    this.gone.add(target.address);
  }
}
