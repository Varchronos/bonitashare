// Keyset cursors for newest-first lists: the last row's (timestamp, id). The timestamp goes through as
// Postgres's own text form, not a JS Date: Dates stop at milliseconds and timestamptz keeps
// microseconds, so a round-tripped Date would skip or repeat rows that share a millisecond.
export function encodeCursor(timestamp: string, id: string) {
    return Buffer.from(JSON.stringify([timestamp, id])).toString('base64url');
}

export function decodeCursor(cursor: string): [string, string] | null {
    try {
        const value = JSON.parse(Buffer.from(cursor, 'base64url').toString());
        if (Array.isArray(value) && value.length === 2 && value.every((v) => typeof v === 'string')) {
            return value as [string, string];
        }
    } catch {}
    return null;
}
