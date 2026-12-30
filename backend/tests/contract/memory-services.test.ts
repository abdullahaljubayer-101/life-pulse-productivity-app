import { MemoryAuthProvider } from "../../src/adapters/memory/auth-provider.ts";
import { MemoryCallProvider } from "../../src/adapters/memory/call-provider.ts";
import { MemoryEmailSender } from "../../src/adapters/memory/email-sender.ts";
import { MemoryFileStorage } from "../../src/adapters/memory/file-storage.ts";
import { MemoryPaymentGateway } from "../../src/adapters/memory/payment-gateway.ts";
import { MemoryPushSender } from "../../src/adapters/memory/push-sender.ts";
import { MemoryRealtimeBroadcaster } from "../../src/adapters/memory/realtime-broadcaster.ts";
import { MemoryTimer } from "../../src/adapters/memory/timer.ts";
import { describeAuthProvider } from "./auth-provider.contract.ts";
import { describeCallProvider } from "./call-provider.contract.ts";
import { describeEmailSender } from "./email-sender.contract.ts";
import { describeFileStorage } from "./file-storage.contract.ts";
import { describePaymentGateway } from "./payment-gateway.contract.ts";
import { describePushSender } from "./push-sender.contract.ts";
import { describeRealtimeBroadcaster } from "./realtime-broadcaster.contract.ts";
import { describeTimer } from "./timer.contract.ts";

// Each adapter of a company runs the same contract, against its real or sandbox service.

const resolved = <T>(value: T) => Promise.resolve(value);

describeAuthProvider("The login service in memory", () => {
  const auth = new MemoryAuthProvider();
  return resolved({ auth, addLogin: auth.addLogin.bind(auth) });
});

describeFileStorage("The storage in memory", () => resolved(new MemoryFileStorage()));

describeEmailSender("The email sender in memory", () => {
  const sender = new MemoryEmailSender();
  return resolved({ sender, received: () => resolved(sender.sent) });
});

describeRealtimeBroadcaster("The live channels in memory", () => {
  const broadcaster = new MemoryRealtimeBroadcaster();
  return resolved({ broadcaster, listen: broadcaster.listen.bind(broadcaster) });
});

describeCallProvider("The call server in memory", () => {
  const calls = new MemoryCallProvider();
  return resolved({ calls, join: calls.join.bind(calls), leave: calls.leave.bind(calls) });
});

describePaymentGateway("The gateway in memory", () => {
  const gateway = new MemoryPaymentGateway();
  return resolved({ gateway, finish: (reference, status) => resolved(gateway.finish(reference, status)) });
});

describePushSender("The push sender in memory", () => {
  const push = new MemoryPushSender();
  const good = { kind: "expo", address: "ExponentPushToken[good]" } as const;
  const gone = { kind: "expo", address: "ExponentPushToken[gone]" } as const;
  push.forget(gone);
  return resolved({ push, targets: { good, gone }, received: () => resolved(push.sent) });
});

describeTimer("The timer in memory", () => {
  const timer = new MemoryTimer();
  return resolved({ timer, arrived: (until) => resolved(timer.takeDue(until)) });
});
