import { randomBytes } from "node:crypto";
import { z } from "zod";

const localHosts = ["localhost", "127.0.0.1", "[::1]"];
const databaseUrl = z.url({ protocol: /^postgres(ql)?$/ });

/** Hosting pages often store a certificate on one line, with `\n` written out. */
const certificate = z
  .string()
  .transform((text) => text.replaceAll("\\n", "\n").trim())
  .pipe(z.string().startsWith("-----BEGIN CERTIFICATE-----"));

/** Without these, the live API would forget everything, or hide addresses with a key that changes all the time. */
const neededOnVercel = ["DATABASE_URL", "SECRET_KEY"] as const;

const variablesSchema = z
  .object({
    /** Vercel sets it itself. */
    VERCEL: z.string().optional(),
    PORT: z.coerce.number().int().min(1).max(65535).default(3001),
    DATABASE_URL: databaseUrl.optional(),
    DATABASE_CA_CERT: certificate.optional(),
    /** Few, because Vercel runs several copies of the API and the free database has a limit for all of them. */
    DATABASE_MAX_CONNECTIONS: z.coerce.number().int().min(1).max(10).default(3),
    SECRET_KEY: z.string().min(32).optional(),
  })
  .superRefine((values, context) => {
    if (values.VERCEL) {
      for (const name of neededOnVercel.filter((name) => !values[name])) {
        context.addIssue({ code: "custom", path: [name], message: "Needed on Vercel" });
      }
    }
    requireCertificate(values.DATABASE_URL, values.DATABASE_CA_CERT, context);
  });

const migrationVariablesSchema = z
  .object({ MIGRATION_DATABASE_URL: databaseUrl, DATABASE_CA_CERT: certificate.optional() })
  .superRefine((values, context) => {
    requireCertificate(values.MIGRATION_DATABASE_URL, values.DATABASE_CA_CERT, context);
  });

export interface DatabaseSettings {
  url: string;
  /** With it, the connection is encrypted and the server is checked. */
  caCertificate: string | undefined;
  maxConnections: number;
}

export interface Settings {
  isOnVercel: boolean;
  port: number;
  /** Without a database, everything is kept in memory and forgotten at the end. */
  database: DatabaseSettings | undefined;
  /** Turns addresses and codes into something that nobody can turn back. */
  secretKey: string;
  /** Older phone apps are asked to update. */
  oldestAppVersion: string;
}

/** Only raise it when an older app would really break, because everybody below has to install the app again. */
const oldestAppVersion = "0.1.0";

/** Reads the settings once at the start, so a wrong value stops the API at once and not in the middle of a request. */
export function readSettings(variables: NodeJS.ProcessEnv): Settings {
  const values = parse(variablesSchema, variables);
  return {
    isOnVercel: values.VERCEL !== undefined,
    port: values.PORT,
    database: values.DATABASE_URL
      ? {
          url: values.DATABASE_URL,
          caCertificate: values.DATABASE_CA_CERT,
          maxConnections: values.DATABASE_MAX_CONNECTIONS,
        }
      : undefined,
    secretKey: values.SECRET_KEY ?? randomBytes(32).toString("hex"),
    oldestAppVersion,
  };
}

export function readMigrationSettings(variables: NodeJS.ProcessEnv): DatabaseSettings {
  const values = parse(migrationVariablesSchema, variables);
  return { url: values.MIGRATION_DATABASE_URL, caCertificate: values.DATABASE_CA_CERT, maxConnections: 1 };
}

/** A database on another computer is only reached with encryption and a checked server. */
function requireCertificate(url: string | undefined, caCertificate: string | undefined, context: z.RefinementCtx) {
  const host = url && URL.parse(url)?.hostname;
  if (host && !localHosts.includes(host) && !caCertificate) {
    context.addIssue({ code: "custom", path: ["DATABASE_CA_CERT"], message: "Needed for a remote database" });
  }
}

function parse<T>(schema: z.ZodType<T>, variables: NodeJS.ProcessEnv): T {
  // An empty line in an .env file means "not set".
  const filled = Object.fromEntries(Object.entries(variables).filter(([, value]) => value !== ""));
  const result = schema.safeParse(filled);
  if (result.success) return result.data;

  // Only names. A value could be a secret.
  const names = [...new Set(result.error.issues.map((issue) => issue.path.join(".")))];
  throw new Error(`These settings are missing or wrong: ${names.join(", ")}`);
}
