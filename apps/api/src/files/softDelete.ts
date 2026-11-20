import { inArray, sql } from 'drizzle-orm';
import { albumFiles, fileDeletions, fileTakedowns, files, type Db } from '@bonitashare/core/db';
import { db } from '@/db/client.js';

// db itself or an open transaction, so album deletion can delete its files in the same transaction.
type Executor = Db | Parameters<Parameters<Db['transaction']>[0]>[0];

// How long a deleted file can be restored before the worker's purge sweep removes it for good.
const RESTORE_WINDOW = sql`interval '1 day'`;

// Taken down as removed or held: out of the owner's hands entirely, so off their lists and beyond delete
// or restore. Hidden ones stay: the owner can still see them (the share page says they're taken down).
export const ownerCanManage = () =>
    sql`NOT EXISTS (SELECT 1 FROM ${fileTakedowns} WHERE ${fileTakedowns.fileId} = ${files.id} AND ${fileTakedowns.state} <> 'hidden')`;

// The window ends at the file's expiry if that comes first: a restore can't bring back an expired
// file, so there's nothing to keep it for. LEAST skips the NULL of a file that never expires, and an
// already-expired file gets a purge_after in the past, so the next sweep removes it.
// Deleting twice keeps the first window rather than extending it.
// Deleting also takes the files out of every album, for good: a restore doesn't put them back.
export async function softDelete(toDelete: { id: string; expiresAt: Date | null }[], executor: Executor = db) {
    if (toDelete.length === 0) return;
    await executor.transaction(async (tx) => {
        await tx
            .insert(fileDeletions)
            .values(toDelete.map((file) => ({ fileId: file.id, purgeAfter: sql`least(now() + ${RESTORE_WINDOW}, ${file.expiresAt}::timestamptz)` })))
            .onConflictDoNothing();
        await tx.delete(albumFiles).where(inArray(albumFiles.fileId, toDelete.map((file) => file.id)));
    });
}
