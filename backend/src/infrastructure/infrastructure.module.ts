import { Global, Inject, Logger, Module, type OnApplicationShutdown } from "@nestjs/common";
import { attachDatabasePool } from "@vercel/functions";
import { MemoryAuthProvider } from "../adapters/memory/auth-provider.ts";
import { MemoryCallProvider } from "../adapters/memory/call-provider.ts";
import { createMemoryDatabase } from "../adapters/memory/database.ts";
import { MemoryEmailSender } from "../adapters/memory/email-sender.ts";
import { MemoryFileStorage } from "../adapters/memory/file-storage.ts";
import { MemoryPaymentGateway } from "../adapters/memory/payment-gateway.ts";
import { MemoryPushSender } from "../adapters/memory/push-sender.ts";
import { MemoryRealtimeBroadcaster } from "../adapters/memory/realtime-broadcaster.ts";
import { MemoryTimer } from "../adapters/memory/timer.ts";
import { notSetUp } from "../adapters/not-set-up.ts";
import { createKyselyForPool, createPool } from "../adapters/postgres/connection.ts";
import { createPostgresDatabase } from "../adapters/postgres/database.ts";
import { describeError } from "../common/errors/describe-error.ts";
import { SETTINGS } from "../config/config.module.ts";
import type { Settings } from "../config/settings.ts";
import type { AuthProvider } from "../ports/auth-provider.ts";
import type { CallProvider } from "../ports/call-provider.ts";
import type { Database } from "../ports/database.ts";
import type { EmailSender } from "../ports/email-sender.ts";
import type { FileStorage } from "../ports/file-storage.ts";
import type { PaymentGateway } from "../ports/payment-gateway.ts";
import type { PushSender } from "../ports/push-sender.ts";
import type { RealtimeBroadcaster } from "../ports/realtime-broadcaster.ts";
import type { Timer } from "../ports/timer.ts";
import {
  AUTH_PROVIDER,
  CALL_PROVIDER,
  DATABASE,
  EMAIL_SENDER,
  FILE_STORAGE,
  PAYMENT_GATEWAY,
  PUSH_SENDER,
  REALTIME_BROADCASTER,
  TIMER,
} from "../ports/tokens.ts";

/** Makes one adapter, after a look at the settings. */
const choose = <Port>(token: symbol, useFactory: (settings: Settings) => Port) => ({
  provide: token,
  inject: [SETTINGS],
  useFactory,
});

/** Picks one adapter for each interface. This is the only place that knows which company is behind it. */
const adapters = [
  choose<Database>(DATABASE, chooseDatabase),
  choose<AuthProvider>(AUTH_PROVIDER, ({ isOnVercel }) =>
    isOnVercel
      ? notSetUp<AuthProvider>("sign-in", { findLogin: true, createLogin: true, checkPassword: true, setPassword: true })
      : new MemoryAuthProvider(),
  ),
  choose<FileStorage>(FILE_STORAGE, ({ isOnVercel }) =>
    isOnVercel
      ? notSetUp<FileStorage>("photos", { put: true, temporaryLink: true, remove: true })
      : new MemoryFileStorage(),
  ),
  choose<EmailSender>(EMAIL_SENDER, ({ isOnVercel }) =>
    isOnVercel ? notSetUp<EmailSender>("emails", { send: true }) : new MemoryEmailSender(),
  ),
  choose<RealtimeBroadcaster>(REALTIME_BROADCASTER, ({ isOnVercel }) =>
    isOnVercel
      ? notSetUp<RealtimeBroadcaster>("live chat", { createPass: true, send: true })
      : new MemoryRealtimeBroadcaster(),
  ),
  choose<CallProvider>(CALL_PROVIDER, ({ isOnVercel }) =>
    isOnVercel
      ? notSetUp<CallProvider>("calls", { openRoom: true, createPass: true, closeRoom: true, readWebhook: true })
      : new MemoryCallProvider(),
  ),
  choose<PaymentGateway>(PAYMENT_GATEWAY, ({ isOnVercel }) =>
    isOnVercel ? notSetUp<PaymentGateway>("payments", { start: true, check: true }) : new MemoryPaymentGateway(),
  ),
  choose<PushSender>(PUSH_SENDER, ({ isOnVercel }) =>
    isOnVercel ? notSetUp<PushSender>("push messages", { send: true }) : new MemoryPushSender(),
  ),
  choose<Timer>(TIMER, ({ isOnVercel }) =>
    isOnVercel ? notSetUp<Timer>("timed tasks", { runAt: true }) : new MemoryTimer(),
  ),
];

@Global()
@Module({ providers: adapters, exports: adapters.map(({ provide }) => provide) })
export class InfrastructureModule implements OnApplicationShutdown {
  constructor(@Inject(DATABASE) private readonly database: Database) {}

  onApplicationShutdown(): Promise<void> {
    return this.database.close();
  }
}

function chooseDatabase({ database, isOnVercel }: Settings): Database {
  if (!database) return createMemoryDatabase();

  const logger = new Logger("Database");
  const pool = createPool(database, (error) =>
    logger.error({ message: "Lost an idle connection", error: describeError(error) }),
  );
  // Vercel stops a quiet copy of the API. This closes its connections before that, so they do not stay open for nothing.
  if (isOnVercel) attachDatabasePool(pool);
  return createPostgresDatabase(createKyselyForPool(pool));
}
