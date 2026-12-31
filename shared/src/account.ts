import { z } from "zod";
import { currencyCodes, themes } from "./preferences.ts";
import { projectSchema, todoSchema } from "./todo.ts";

// What both apps send and get for accounts. The messages stand under the inputs.

export const emailSchema = z
  .string("Please enter your email address.")
  .trim()
  .toLowerCase()
  .max(254, "This email address is too long.")
  .pipe(z.email("Please enter a whole email address, like nadia@example.com."));

export const nameSchema = z
  .string("Please enter your name.")
  .trim()
  .min(1, "Please enter your name.")
  .max(60, "Please use 60 letters or less.");

/**
 * Checked in the app before the code is used up, and again in the API. The login service stores at most 72 bytes of a
 * password, and a letter of another alphabet can need 4 of them.
 */
export const newPasswordSchema = z
  .string("Please choose a password.")
  .min(10, "Please use at least 10 characters.")
  .max(200, "This password is too long.")
  .refine((password) => /[a-z]/i.test(password), "Please use at least one letter from a to z.")
  .refine((password) => /[0-9]/.test(password), "Please use at least one number.")
  .refine((password) => bytesOf(password) <= 72, "This password is too long.");

function bytesOf(text: string): number {
  return [...text].reduce((sum, letter) => {
    const number = letter.codePointAt(0)!;
    return sum + (number < 0x80 ? 1 : number < 0x800 ? 2 : number < 0x10000 ? 3 : 4);
  }, 0);
}

const passwordSchema = z.string("Please enter your password.").min(1, "Please enter your password.").max(200, "This password is too long.");

/** People copy a code with spaces, or type them. */
export const codeSchema = z
  .string("Please enter the code from the email.")
  .transform((text) => text.replaceAll(/\s/g, ""))
  .pipe(z.string().regex(/^\d{6}$/, "The code has 6 numbers."));

const codeAnswer = { codeId: z.uuid(), code: codeSchema };

export const signUpSchema = z.object({ email: emailSchema, name: nameSchema });
export const confirmSignUpSchema = z.object({
  ...codeAnswer,
  /** Only sent after the answer "choose_password". */
  password: newPasswordSchema.optional(),
});
export const signInSchema = z.object({ email: emailSchema, password: passwordSchema });
export const forgotPasswordSchema = z.object({ email: emailSchema });
export const resetPasswordSchema = z.object({ ...codeAnswer, password: newPasswordSchema });
export const changePasswordSchema = z.object({ currentPassword: passwordSchema, newPassword: newPasswordSchema });
export const deleteAccountSchema = z.object({ password: passwordSchema });

/** The same for every address, so it does not tell whether somebody has an account. */
export const codeSentSchema = z.object({ codeId: z.uuid() });

export const signedInSchema = z.object({
  next: z.literal("signed_in"),
  /** The person was not in Life Pulse before, so the app shows the profile first. */
  isNew: z.boolean(),
  /** Only for the phone app. The web app has it in a cookie. */
  token: z.string().nullable(),
  /** Shows later that this person has signed in on this device before. It opens nothing. */
  deviceToken: z.string().nullable(),
});

/** After the code of a sign-up: either the person is in, or they are new and choose a password first. */
export const signUpConfirmedSchema = z.discriminatedUnion("next", [
  z.object({ next: z.literal("choose_password") }),
  signedInSchema,
]);

export const profileSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  email: z.string(),
  /** Opens the photo for a minute. */
  photoUrl: z.string().nullable(),
  timeZone: z.string(),
  currency: z.enum(currencyCodes),
  theme: z.enum(themes),
  createdAt: z.iso.datetime(),
  /** Only for a demo visit. */
  demo: z.object({ endsAt: z.iso.datetime() }).nullable(),
});

const timeZoneSchema = z.string().max(60).refine(isTimeZone, "Please choose a time zone from the list.");

/** `null` when nobody is logged in. That is a normal answer and not an error. */
export const sessionSchema = z.object({ profile: profileSchema.nullable() });

export const changeProfileSchema = z
  .object({
    name: nameSchema,
    timeZone: timeZoneSchema,
    currency: z.enum(currencyCodes, "Please choose a currency from the list."),
    theme: z.enum(themes, "Please choose a theme from the list."),
  })
  .partial();

export function isTimeZone(name: string): boolean {
  try {
    return new Intl.DateTimeFormat("en", { timeZone: name }).format() !== "" && /^[A-Z]/.test(name);
  } catch {
    return false;
  }
}

/** The biggest photo that the API takes. Both apps make a photo smaller before they send it. */
export const maxPhotoSize = 3 * 1024 * 1024;

/** Everything that belongs to one person, to take along. It grows with each part of the app. */
export const exportSchema = z.object({
  app: z.literal("Life Pulse"),
  exportedAt: z.iso.datetime(),
  profile: profileSchema.pick({ name: true, email: true, timeZone: true, currency: true, theme: true, createdAt: true }),
  photo: z.object({ type: z.string(), base64: z.string() }).nullable(),
  todos: z.array(todoSchema),
  projects: z.array(projectSchema),
  categories: z.array(z.string()),
});

/** With the time zone of the device, "today" in the demo is also today for the visitor. */
export const startDemoSchema = z.object({ timeZone: timeZoneSchema.optional() });

/** An email that the API would send, for a visitor of the demo who gets none. */
export const emailPreviewSchema = z.object({
  /** When it is sent. */
  when: z.string(),
  subject: z.string(),
  title: z.string(),
  lines: z.array(z.string()),
  code: z.string().nullable(),
  note: z.string(),
});
export const emailPreviewsSchema = z.object({ emails: z.array(emailPreviewSchema) });

export const doneSchema = z.object({ done: z.literal(true) });

export type CodeSent = z.infer<typeof codeSentSchema>;
export type SignedIn = z.infer<typeof signedInSchema>;
export type SignUpConfirmed = z.infer<typeof signUpConfirmedSchema>;
export type Profile = z.infer<typeof profileSchema>;
export type ChangeProfile = z.infer<typeof changeProfileSchema>;
export type Export = z.infer<typeof exportSchema>;
export type EmailPreview = z.infer<typeof emailPreviewSchema>;
export type Done = z.infer<typeof doneSchema>;
