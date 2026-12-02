import type { FastifyPluginAsync } from 'fastify';
import {
    ALBUM_DESC_MAX_LENGTH,
    ALBUM_TITLE_MAX_LENGTH,
    SETTABLE_ALBUM_VISIBILITIES,
    TIER_LIMITS,
    type AlbumDeleted,
    type AlbumDetail,
    type AlbumFilesAdded,
    type AlbumFilesRemoved,
    type AlbumPage,
    type AlbumSummary,
    type AlbumVisibility,
    type ApiFailure,
    type ApiResponse,
} from '@bonitashare/shared-types';
import { and, asc, eq, gt, ilike, inArray, isNotNull, isNull, or, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { nanoid } from 'nanoid';
import { db } from '@/db/client.js';
import { albumFiles, albums, fileTakedowns, files, notDeleted, notTakenDown, users } from '@bonitashare/core/db';
import { thumbUrl } from '@/storage/client.js';
import { resolveTier } from '@/upload/tier.js';
import { decodeCursor, encodeCursor } from '@/utils/cursor.js';
import { ownerCanManage, softDelete } from '@/files/softDelete.js';

const DEFAULT_LIMIT = 30;
const MAX_LIMIT = 100;

// Album and file ids are short random link ids; anything longer isn't one.
const ID_MAX_LENGTH = 64;

const fail = (code: string, message: string): ApiFailure => ({ data: null, error: { code, message } });
const notFound = fail('ALBUM_NOT_FOUND', 'Album not found');

const isId = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.length <= ID_MAX_LENGTH;

const isIdList = (value: unknown, max: number): value is string[] =>
    Array.isArray(value) && value.length > 0 && value.length <= max && value.every(isId);

const isSettableVisibility = (value: unknown): value is AlbumVisibility =>
    typeof value === 'string' && (SETTABLE_ALBUM_VISIBILITIES as readonly string[]).includes(value);

// Expiring files (anonymous uploads, or ones given an expiry) drop out of albums once they expire.
const notExpired = () => or(isNull(files.expiresAt), gt(files.expiresAt, sql`now()`));

// Anyone with the link sees unlisted and listed albums. Private ones are the owner's alone, and so are
// paywalled ones until the paywall exists.
const openToEveryone = (visibility: AlbumVisibility) => visibility === 'unlisted' || visibility === 'listed';

// For the owner's own lists: every file in the album, taken-down placeholders included.
// Both subqueries below are built with the query builder rather than raw sql: when the outer query reads
// from albums alone, drizzle leaves the table off columns in raw sql, so albums.id came out as a bare
// "id" that the subquery took for files.id. Join queries qualify every column.

// For the owner's own lists: every file in the album, taken-down placeholders included.
const fileCount = () =>
    sql<number>`(${db.select({ count: sql`count(*)::int` }).from(albumFiles).where(eq(albumFiles.albumId, sql`${albums}.${sql.identifier('id')}`))})`;

// The album's cover by default: the thumbnail of the first file added to it, so reordering the album
// doesn't change it. Files without a thumbnail are passed over, as are taken-down, deleted and expired
// ones. Files added in one request share added_at, so album position breaks the tie.
// Later scope: a cover the owner picks, which wins over this when set.
const coverThumbKey = () =>
    sql<string | null>`(${db
        .select({ thumbKey: files.thumbKey })
        .from(albumFiles)
        .innerJoin(files, eq(files.id, albumFiles.fileId))
        .where(
            and(
                eq(albumFiles.albumId, sql`${albums}.${sql.identifier('id')}`),
                isNotNull(files.thumbKey),
                notExpired(),
                notDeleted(),
                notTakenDown(),
            ),
        )
        .orderBy(asc(albumFiles.addedAt), asc(albumFiles.position))
        .limit(1)})`;

const summaryColumns = () => ({
    id: albums.id,
    title: albums.title,
    desc: albums.desc,
    visibility: albums.visibility,
    fileCount: fileCount(),
    coverThumbKey: coverThumbKey(),
    createdAt: albums.createdAt,
    updatedAt: albums.updatedAt,
});

type SummaryRow = {
    id: string;
    title: string;
    desc: string | null;
    visibility: AlbumVisibility;
    fileCount: number;
    coverThumbKey: string | null;
    createdAt: Date;
    updatedAt: Date;
};

const toSummary = ({ coverThumbKey, createdAt, updatedAt, ...album }: SummaryRow): AlbumSummary => ({
    ...album,
    coverThumbnailUrl: coverThumbKey ? thumbUrl(coverThumbKey) : null,
    createdAt: createdAt.toISOString(),
    updatedAt: updatedAt.toISOString(),
});

// Title and desc as stored: trimmed, desc '' as null. undefined means the field wasn't sent.
function readText(body: { title?: unknown; desc?: unknown }) {
    const { title, desc } = body;
    if (title !== undefined && typeof title !== 'string') return fail('INVALID_TITLE', 'Invalid title');
    if (desc !== undefined && desc !== null && typeof desc !== 'string') return fail('INVALID_DESC', 'Invalid description');

    const trimmedTitle = title?.trim();
    if (trimmedTitle !== undefined && !trimmedTitle) return fail('INVALID_TITLE', 'Give the album a title');
    if (trimmedTitle && trimmedTitle.length > ALBUM_TITLE_MAX_LENGTH) {
        return fail('INVALID_TITLE', `Titles can be at most ${ALBUM_TITLE_MAX_LENGTH} characters`);
    }
    const trimmedDesc = desc === undefined ? undefined : desc?.trim() || null;
    if (trimmedDesc && trimmedDesc.length > ALBUM_DESC_MAX_LENGTH) {
        return fail('INVALID_DESC', `Descriptions can be at most ${ALBUM_DESC_MAX_LENGTH} characters`);
    }
    return { title: trimmedTitle, desc: trimmedDesc };
}

// What adding files came to: the album wasn't found, the files were added (with those already in it
// skipped), or the album was too full (inAlbum is how many files it already has).
type AddOutcome = 'not-found' | AlbumFilesAdded | { inAlbum: number };

const albumRoutes: FastifyPluginAsync = async (fastify) => {
    const signedIn = { onRequest: fastify.requireSession };

    // Served at /api/v1/albums: creates an album when there's no id, otherwise edits that album (the
    // caller's own), changing only the fields sent. Files are added separately, through /albums/:id/files.
    // Accounts only: anonymous users can't make albums.
    fastify.post<{ Body: { id?: unknown; title?: unknown; desc?: unknown; visibility?: unknown } }>(
        '/albums',
        signedIn,
        async (req, reply): Promise<ApiResponse<AlbumSummary>> => {
            const userId = req.userId!;
            const body = req.body ?? {};

            if (body.id !== undefined && !isId(body.id)) {
                reply.code(400);
                return fail('INVALID_ALBUM_ID', 'Invalid album id');
            }
            const text = readText(body);
            if ('error' in text) {
                reply.code(400);
                return text;
            }
            if (body.visibility === 'paywalled') {
                reply.code(400);
                return fail('PAYWALL_UNAVAILABLE', 'Paywalled albums are not available yet');
            }
            if (body.visibility !== undefined && !isSettableVisibility(body.visibility)) {
                reply.code(400);
                return fail('INVALID_VISIBILITY', 'Invalid visibility');
            }
            const visibility = body.visibility;

            const [account] = await db
                .select({ id: users.id })
                .from(users)
                .where(and(eq(users.id, userId), isNotNull(users.email)));
            if (!account) {
                reply.code(403);
                return fail('SIGN_IN_REQUIRED', 'Log in to make albums');
            }

            let albumId: string;
            if (body.id === undefined) {
                if (text.title === undefined) {
                    reply.code(400);
                    return fail('INVALID_TITLE', 'Give the album a title');
                }
                albumId = nanoid(10);
                await db.insert(albums).values({ id: albumId, ownerId: userId, title: text.title, desc: text.desc ?? null, visibility });
                reply.code(201);
            } else {
                // Someone else's album answers the same as a missing one, so ids can't be probed for existence.
                const [updated] = await db
                    .update(albums)
                    .set({ title: text.title, desc: text.desc, visibility, updatedAt: sql`now()` })
                    .where(and(eq(albums.id, body.id), eq(albums.ownerId, userId)))
                    .returning({ id: albums.id });
                if (!updated) {
                    reply.code(404);
                    return notFound;
                }
                albumId = updated.id;
            }

            const [album] = await db.select(summaryColumns()).from(albums).where(eq(albums.id, albumId));
            return { data: toSummary(album!), error: null };
        },
    );

    // Served at /api/v1/albums: the signed-in user's albums, newest first. ?q= keeps only albums whose
    // title contains it, ignoring case (the upload page's album picker).
    fastify.get<{ Querystring: { cursor?: string; limit?: string; q?: string } }>(
        '/albums',
        signedIn,
        async (req, reply): Promise<ApiResponse<AlbumPage>> => {
            const userId = req.userId!;
            const limit = Math.min(Math.max(Number(req.query.limit) || DEFAULT_LIMIT, 1), MAX_LIMIT);

            const cursor = req.query.cursor ? decodeCursor(req.query.cursor) : null;
            if (req.query.cursor && !cursor) {
                reply.code(400);
                return fail('INVALID_CURSOR', 'Invalid cursor');
            }

            const query = req.query.q?.trim().slice(0, ALBUM_TITLE_MAX_LENGTH) || null;
            // The query is matched literally: % and _ are LIKE wildcards, so they're escaped along with the escape character.
            const pattern = query && `%${query.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

            const rows = await db
                .select({ ...summaryColumns(), createdAtText: sql<string>`${albums.createdAt}::text` })
                .from(albums)
                .where(
                    and(
                        eq(albums.ownerId, userId),
                        pattern ? ilike(albums.title, pattern) : undefined,
                        cursor ? sql`(${albums.createdAt}, ${albums.id}) < (${cursor[0]}::timestamptz, ${cursor[1]})` : undefined,
                    ),
                )
                // NULLS LAST to match albums_owner_created_idx; plain DESC means NULLS FIRST, which can't use it.
                .orderBy(sql`${albums.createdAt} DESC NULLS LAST`, sql`${albums.id} DESC`)
                // One extra row says whether there's another page, without a count query.
                .limit(limit + 1);

            const page = rows.slice(0, limit);
            const last = page.at(-1);
            return {
                data: {
                    albums: page.map(({ createdAtText, ...row }) => toSummary(row)),
                    nextCursor: rows.length > limit && last ? encodeCursor(last.createdAtText, last.id) : null,
                },
                error: null,
            };
        },
    );

    // Served at /api/v1/albums/:id: the album page. Public for unlisted and listed albums; the owner also
    // gets their private and paywalled ones, and their private files. Taken-down files are placeholders.
    fastify.get<{ Params: { id: string } }>(
        '/albums/:id',
        { onRequest: fastify.optionalSession },
        async (req, reply): Promise<ApiResponse<AlbumDetail>> => {
            if (!isId(req.params.id)) {
                reply.code(404);
                return notFound;
            }
            const [album] = await db
                .select({
                    id: albums.id,
                    ownerId: albums.ownerId,
                    ownerName: users.displayName,
                    title: albums.title,
                    desc: albums.desc,
                    visibility: albums.visibility,
                    createdAt: albums.createdAt,
                    updatedAt: albums.updatedAt,
                })
                .from(albums)
                .innerJoin(users, eq(users.id, albums.ownerId))
                .where(eq(albums.id, req.params.id));
            const isOwner = !!album && req.userId !== null && album.ownerId === req.userId;
            // Same 404 for missing and private, so a private album's existence isn't revealed.
            if (!album || (!openToEveryone(album.visibility) && !isOwner)) {
                reply.code(404);
                return notFound;
            }

            const rows = await db
                .select({
                    id: files.id,
                    filename: files.filename,
                    contentType: files.contentType,
                    sizeBytes: files.sizeBytes,
                    thumbKey: files.thumbKey,
                    visibility: files.visibility,
                    uploadedAt: files.uploadedAt,
                    expiresAt: files.expiresAt,
                    takenDown: sql<boolean>`EXISTS (SELECT 1 FROM ${fileTakedowns} WHERE ${fileTakedowns.fileId} = ${files.id})`,
                })
                .from(albumFiles)
                .innerJoin(files, eq(files.id, albumFiles.fileId))
                .where(
                    and(
                        eq(albumFiles.albumId, album.id),
                        eq(files.fileStatus, 'uploaded'),
                        notExpired(),
                        notDeleted(),
                        isOwner ? undefined : eq(files.visibility, 'public'),
                    ),
                )
                .orderBy(asc(albumFiles.position), asc(albumFiles.addedAt));

            const { ownerId: _ownerId, createdAt, updatedAt, ...rest } = album;
            return {
                data: {
                    ...rest,
                    isOwner,
                    files: rows.map(({ takenDown, thumbKey, uploadedAt, expiresAt, ...file }) =>
                        takenDown
                            ? { id: file.id, takenDown: true as const }
                            : {
                                  ...file,
                                  takenDown: false as const,
                                  thumbnailUrl: thumbKey ? thumbUrl(thumbKey) : null,
                                  // Never null here: only uploaded files are listed, and uploadedAt is set with that status.
                                  uploadedAt: uploadedAt!.toISOString(),
                                  expiresAt: expiresAt?.toISOString() ?? null,
                              },
                    ),
                    createdAt: createdAt.toISOString(),
                    updatedAt: updatedAt.toISOString(),
                },
                error: null,
            };
        },
    );

    // Served at /api/v1/albums/:id/files: adds one or more of the caller's own finished files to their
    // album, after whatever is already there and in the order sent. Files already in the album, and ids
    // that aren't the caller's to add, are skipped rather than failing the rest. The whole request is
    // refused when the new files would take the album past the owner's tier limit.
    fastify.post<{ Params: { id: string }; Body: { fileIds?: unknown } }>(
        '/albums/:id/files',
        signedIn,
        async (req, reply): Promise<ApiResponse<AlbumFilesAdded>> => {
            const userId = req.userId!;
            const maxFiles = TIER_LIMITS[await resolveTier(userId)].maxAlbumFiles;
            const { fileIds } = req.body ?? {};
            if (!isIdList(fileIds, maxFiles)) {
                reply.code(400);
                return fail('INVALID_FILE_IDS', `Choose between 1 and ${maxFiles} files to add`);
            }
            if (!isId(req.params.id)) {
                reply.code(404);
                return notFound;
            }
            const requested = [...new Set(fileIds)];

            const outcome = await db.transaction(async (tx): Promise<AddOutcome> => {
                // Locks the album so two adds at once can't both fit under the limit.
                const [album] = await tx
                    .select({ id: albums.id })
                    .from(albums)
                    .where(and(eq(albums.id, req.params.id), eq(albums.ownerId, userId)))
                    .for('update');
                if (!album) return 'not-found';

                const addable = await tx
                    .select({ id: files.id })
                    .from(files)
                    .where(
                        and(
                            inArray(files.id, requested),
                            eq(files.ownerId, userId),
                            eq(files.fileStatus, 'uploaded'),
                            notExpired(),
                            notDeleted(),
                            notTakenDown(),
                        ),
                    );
                const present = await tx
                    .select({ fileId: albumFiles.fileId })
                    .from(albumFiles)
                    .where(and(eq(albumFiles.albumId, album.id), inArray(albumFiles.fileId, requested)));

                const addableIds = new Set(addable.map((f) => f.id));
                const presentIds = new Set(present.map((f) => f.fileId));
                const toAdd = requested.filter((id) => addableIds.has(id) && !presentIds.has(id));
                // Only the caller's own files: present ids are otherwise someone else's to know about.
                const alreadyInAlbum = requested.filter((id) => addableIds.has(id) && presentIds.has(id));
                if (toAdd.length === 0) return { added: [], alreadyInAlbum };

                const [stats] = await tx
                    .select({
                        count: sql<number>`count(*)::int`,
                        lastPosition: sql<number>`coalesce(max(${albumFiles.position}), -1)::int`,
                    })
                    .from(albumFiles)
                    .where(eq(albumFiles.albumId, album.id));
                const { count, lastPosition } = stats!;
                if (count + toAdd.length > maxFiles) return { inAlbum: count };

                await tx
                    .insert(albumFiles)
                    .values(toAdd.map((fileId, i) => ({ albumId: album.id, fileId, position: lastPosition + 1 + i })));
                await tx.update(albums).set({ updatedAt: sql`now()` }).where(eq(albums.id, album.id));
                return { added: toAdd, alreadyInAlbum };
            });

            if (outcome === 'not-found') {
                reply.code(404);
                return notFound;
            }
            if ('inAlbum' in outcome) {
                const room = Math.max(0, maxFiles - outcome.inAlbum);
                reply.code(403);
                return fail(
                    'ALBUM_FULL',
                    `Albums hold up to ${maxFiles} files. This one has ${outcome.inAlbum}, so ${room} more ${room === 1 ? 'fits' : 'fit'}`,
                );
            }
            return { data: outcome, error: null };
        },
    );

    // Served at /api/v1/albums/:id/files/remove: takes files out of the caller's album. The files
    // themselves are left alone (deleting them is the files API's bulk delete). Ids that aren't in the
    // album are skipped; the reply lists the ones removed. A POST, not a DELETE with a body, since
    // proxies are free to drop a DELETE's body.
    fastify.post<{ Params: { id: string }; Body: { fileIds?: unknown } }>(
        '/albums/:id/files/remove',
        signedIn,
        async (req, reply): Promise<ApiResponse<AlbumFilesRemoved>> => {
            const userId = req.userId!;
            const maxFiles = TIER_LIMITS[await resolveTier(userId)].maxAlbumFiles;
            const { fileIds } = req.body ?? {};
            if (!isIdList(fileIds, maxFiles)) {
                reply.code(400);
                return fail('INVALID_FILE_IDS', `Choose between 1 and ${maxFiles} files to remove`);
            }
            if (!isId(req.params.id)) {
                reply.code(404);
                return notFound;
            }

            const removed = await db.transaction(async (tx) => {
                const [album] = await tx
                    .select({ id: albums.id })
                    .from(albums)
                    .where(and(eq(albums.id, req.params.id), eq(albums.ownerId, userId)))
                    .for('update');
                if (!album) return null;

                const rows = await tx
                    .delete(albumFiles)
                    .where(and(eq(albumFiles.albumId, album.id), inArray(albumFiles.fileId, [...new Set(fileIds)])))
                    .returning({ fileId: albumFiles.fileId });
                if (rows.length > 0) await tx.update(albums).set({ updatedAt: sql`now()` }).where(eq(albums.id, album.id));
                return rows.map((r) => r.fileId);
            });

            if (!removed) {
                reply.code(404);
                return notFound;
            }
            return { data: { removed }, error: null };
        },
    );

    // Served at /api/v1/albums/:id: deletes one of the caller's albums at once, with no restore: albums are
    // quick to make again from existing files. The album 404s afterwards and its id is free. Its files are
    // left alone unless ?deleteFiles=true, which deletes them the usual way: they go to the deleted list
    // and can be restored there (into no album). Files that are also in another album are kept and listed in the reply.
    fastify.delete<{ Params: { id: string }; Querystring: { deleteFiles?: string } }>(
        '/albums/:id',
        signedIn,
        async (req, reply): Promise<ApiResponse<AlbumDeleted>> => {
            const userId = req.userId!;
            if (!isId(req.params.id)) {
                reply.code(404);
                return notFound;
            }
            const { deleteFiles } = req.query;
            if (deleteFiles !== undefined && deleteFiles !== 'true' && deleteFiles !== 'false') {
                reply.code(400);
                return fail('INVALID_DELETE_FILES', 'deleteFiles must be true or false');
            }

            const outcome = await db.transaction(async (tx) => {
                // Locks the album so files can't be added to it while it's being deleted.
                // Someone else's album answers the same as a missing one, so ids can't be probed for existence.
                const [album] = await tx
                    .select({ id: albums.id })
                    .from(albums)
                    .where(and(eq(albums.id, req.params.id), eq(albums.ownerId, userId)))
                    .for('update');
                if (!album) return null;

                let deletedFiles: string[] = [];
                let filesInOtherAlbums: string[] = [];
                if (deleteFiles === 'true') {
                    const otherLinks = alias(albumFiles, 'other_links');
                    const albumFileRows = await tx
                        .select({
                            id: files.id,
                            expiresAt: files.expiresAt,
                            inOtherAlbum: sql<boolean>`EXISTS (SELECT 1 FROM ${albumFiles} AS ${otherLinks} WHERE ${otherLinks.fileId} = ${files.id} AND ${otherLinks.albumId} <> ${album.id})`,
                        })
                        .from(albumFiles)
                        .innerJoin(files, eq(files.id, albumFiles.fileId))
                        // Only what the files page would let the owner delete: removed and held takedowns are out of their hands.
                        .where(and(eq(albumFiles.albumId, album.id), eq(files.ownerId, userId), eq(files.fileStatus, 'uploaded'), ownerCanManage()));

                    filesInOtherAlbums = albumFileRows.filter((f) => f.inOtherAlbum).map((f) => f.id);
                    const toDelete = albumFileRows.filter((f) => !f.inOtherAlbum);
                    await softDelete(toDelete, tx);
                    deletedFiles = toDelete.map((f) => f.id);
                }

                // Album links and visits cascade; reports keep their plain album id.
                await tx.delete(albums).where(eq(albums.id, album.id));
                return { deletedFiles, filesInOtherAlbums };
            });

            if (!outcome) {
                reply.code(404);
                return notFound;
            }
            return { data: outcome, error: null };
        },
    );
};

export default albumRoutes;
