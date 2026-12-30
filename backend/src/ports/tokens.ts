// NestJS finds a class by its name, but an interface is gone when the code runs. So each interface has a token here:
// `constructor(@Inject(DATABASE) private readonly database: Database) {}`

export const DATABASE = Symbol("Database");
export const AUTH_PROVIDER = Symbol("AuthProvider");
export const FILE_STORAGE = Symbol("FileStorage");
export const EMAIL_SENDER = Symbol("EmailSender");
export const REALTIME_BROADCASTER = Symbol("RealtimeBroadcaster");
export const CALL_PROVIDER = Symbol("CallProvider");
export const PAYMENT_GATEWAY = Symbol("PaymentGateway");
export const PUSH_SENDER = Symbol("PushSender");
export const TIMER = Symbol("Timer");
export const BACKGROUND_TASKS = Symbol("BackgroundTasks");
