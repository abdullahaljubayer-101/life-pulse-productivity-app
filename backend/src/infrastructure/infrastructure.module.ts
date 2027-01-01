import { Global, Inject, Logger, Module, type OnApplicationShutdown, type OnModuleInit } from "@nestjs/common";
import { attachDatabasePool, waitUntil } from "@vercel/functions";
import { BackgroundRunner } from "../adapters/background-runner.ts";
import { FolderEmailSender } from "../adapters/local/folder-email-sender.ts";
import { MemoryAuthProvider } from "../adapters/memory/auth-provider.ts";
import { MemoryCallProvider } from "../adapters/memory/call-provider.ts";
import { createMemoryDatabase } from "../adapters/memory/database.ts";
import { MemoryFileStorage } from "../adapters/memory/file-storage.ts";
import { MemoryPaymentGateway } from "../adapters/memory/payment-gateway.ts";
import { MemoryPushSender } from "../adapters/memory/push-sender.ts";
import { MemoryRealtimeBroadcaster } from "../adapters/memory/realtime-broadcaster.ts";
import { MemoryTimer } from "../adapters/memory/timer.ts";
import { NoRealtimeBroadcaster } from "../adapters/no-realtime-broadcaster.ts";
import { notSetUp } from "../adapters/not-set-up.ts";
import { createKyselyForPool, createPool } from "../adapters/postgres/connection.ts";
import { createPostgresDatabase } from "../adapters/postgres/database.ts";
import { gmail, SmtpEmailSender } from "../adapters/smtp/smtp-email-sender.ts";
import { SupabaseAuthProvider } from "../adapters/supabase/auth-provider.ts";
import { SupabaseFileStorage } from "../adapters/supabase/file-storage.ts";
import { SupabaseRealtimeBroadcaster } from "../adapters/supabase/realtime-broadcaster.ts";
import { describeError } from "../common/errors/describe-error.ts";
import { SETTINGS } from "../config/config.module.ts";
import { describeMissingParts, type Settings } from "../config/settings.ts";
import type { AuthProvider } from "../ports/auth-provider.ts";
import type { BackgroundTasks } from "../ports/background-tasks.ts";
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
  BACKGROUND_TASKS,
  CALL_PROVIDER,
  DATABASE,
  EMAIL_SENDER,
  FILE_STORAGE,
  PAYMENT_GATEWAY,
  PUSH_SENDER,
  REALTIME_BROADCASTER,
  TIMER,
} from "../ports/tokens.ts";

/** The private bucket in the shared Supabase project, see database/bucket.sql. */
const bucket = "life-pulse";

/** On a computer without a mail account, the emails are written here. */
const emailFolder = ".emails";

/** Makes one adapter, after a look at the settings. */
const choose = <Port>(token: symbol, useFactory: (settings: Settings) => Port) => ({
  provide: token,
  inject: [SETTINGS],
  useFactory,
});

/** Picks one adapter for each interface. This is the only place that knows which company is behind it. */
const adapters = [
  choose<Database>(DATABASE, chooseDatabase),
  choose<AuthProvider>(AUTH_PROVIDER, ({ supabase, isOnVercel }) => {
    if (supabase) return new SupabaseAuthProvider(supabase);
    if (!isOnVercel) return new MemoryAuthProvider();
    return notSetUp<AuthProvider>("sign-in", {
      check: true,
      findLogin: true,
      createLogin: true,
      checkPassword: true,
      setPassword: true,
    });
  }),
  choose<FileStorage>(FILE_STORAGE, ({ supabase, isOnVercel }) => {
    if (supabase) return new SupabaseFileStorage(supabase, bucket);
    if (!isOnVercel) return new MemoryFileStorage();
    return notSetUp<FileStorage>("photos", { put: true, read: true, temporaryLink: true, remove: true });
  }),
  choose<EmailSender>(EMAIL_SENDER, (settings) => {
    if (settings.gmail) {
      return new SmtpEmailSender({ ...gmail, user: settings.gmail.user, password: settings.gmail.appPassword });
    }
    if (!settings.isOnVercel) return new FolderEmailSender(emailFolder);
    return notSetUp<EmailSender>("emails", { check: true, send: true });
  }),
  // The chat works without live messages too. So on the live site, a missing key is no error here.
  choose<RealtimeBroadcaster>(REALTIME_BROADCASTER, ({ realtime, isOnVercel }) => {
    if (realtime) return new SupabaseRealtimeBroadcaster(realtime);
    return isOnVercel ? new NoRealtimeBroadcaster() : new MemoryRealtimeBroadcaster();
  }),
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
  // Vercel stops a copy of the API after its answer. This keeps it alive until the rest is done.
  choose<BackgroundTasks>(BACKGROUND_TASKS, ({ isOnVercel }) => new BackgroundRunner(isOnVercel ? waitUntil : undefined)),
  choose<Timer>(TIMER, ({ isOnVercel }) =>
    isOnVercel ? notSetUp<Timer>("timed tasks", { runAt: true }) : new MemoryTimer(),
  ),
];

@Global()
@Module({ providers: adapters, exports: adapters.map(({ provide }) => provide) })
export class InfrastructureModule implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(InfrastructureModule.name);

  constructor(
    @Inject(DATABASE) private readonly database: Database,
    @Inject(SETTINGS) private readonly settings: Settings,
    @Inject(BACKGROUND_TASKS) private readonly background: BackgroundTasks,
  ) {}

  onModuleInit(): void {
    const missing = this.settings.isOnVercel ? describeMissingParts(this.settings) : [];
    if (missing.length > 0) this.logger.warn({ message: "These parts are not set up yet", missing });
  }

  async onApplicationShutdown(): Promise<void> {
    await this.background.finish();
    await this.database.close();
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
