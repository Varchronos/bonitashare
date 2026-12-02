import { sql, type SQL } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";

// drizzle's text enums are only checked in TypeScript; this makes the database reject other values too.
// The values are our own constants, so sql.raw is safe here.
export const oneOf = (column: AnyPgColumn, values: readonly string[]): SQL =>
    sql`${column} IN (${sql.raw(values.map((v) => `'${v}'`).join(', '))})`;
