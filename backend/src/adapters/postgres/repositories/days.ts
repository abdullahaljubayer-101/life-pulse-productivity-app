import { sql } from "kysely";

// A date and a time of the day are read as text, like "2026-12-31" and "17:30". See the schema.

export const dayAsText = (column: string) => sql<string | null>`${sql.ref(column)}::text`;
export const timeAsText = (column: string) => sql<string | null>`to_char(${sql.ref(column)}, 'HH24:MI')`;

/** For `ilike`: finds the text anywhere, and a "%" in it is only a letter. */
export const anywhere = (text: string) => `%${text.replace(/[\\%_]/g, (letter) => `\\${letter}`)}%`;
