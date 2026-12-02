import { toBytes } from "./utils/byte-conversion.js";

export interface User {
  id: string;
  email: string;
  displayName: string;
  createdAt: string;
}

export interface ApiSuccess<T> {
  data: T;
  error: null;
}

export interface ApiFailure {
  data: null;
  error: {
    message: string;
    code: string;
  };
}

export type ApiResponse<T> = ApiSuccess<T> | ApiFailure;


export enum FileStatus {
  pending = 'pending',
  uploading = 'uploading',
  uploaded = 'uploaded',
  failed = 'failed'
}

// Files: public is anyone with the link, private is the owner only (an email allowlist comes later).
export type FileVisibility = 'public' | 'private'
// Albums: unlisted is anyone with the link; listed also shows on the /public feed.
// paywalled is reserved for paid albums (the paywall table comes later).
export type AlbumVisibility = 'private' | 'unlisted' | 'listed' | 'paywalled'

export type FileItem = {
  id: string
  ownerId: string | null
  storageKey: string
  thumbKey: string | null
  filename: string
  contentType: string
  sizeBytes: number
  visibility: FileVisibility
  fileStatus: FileStatus
  createdAt: Date
  expiresAt: Date | null
}

// One of the signed-in user's finished uploads, as GET /files lists them.
export type UserFile = {
  id: string
  filename: string
  contentType: string | null
  sizeBytes: number
  visibility: FileVisibility
  // Null until the worker has made one, or for files that don't get thumbnails.
  thumbnailUrl: string | null
  uploadedAt: string
  expiresAt: string | null
}

// One of the user's uploads that started but never finished, and isn't running anywhere right now.
// The upload page shows it as interrupted: adding the same file again continues it, removing it
// cancels it. It counts against storage at full size until one of those happens.
export type IncompleteUpload = {
  id: string
  filename: string
  contentType: string | null
  sizeBytes: number
  bytesUploaded: number
  // The file's last-modified time in ms, when the client sent it; matched when the file is added again.
  lastModified: number | null
  createdAt: string
}

export type FilePage = {
  files: UserFile[]
  // Pass back as ?cursor= for the next page; null on the last one.
  nextCursor: string | null
}

// A soft-deleted file, as GET /files/deleted lists them: restorable until purgeAfter.
export type DeletedFile = {
  id: string
  filename: string
  contentType: string | null
  sizeBytes: number
  thumbnailUrl: string | null
  deletedAt: string
  purgeAfter: string
}

// POST /files/bulk-delete takes at most this many ids at once.
export const MAX_BULK_DELETE = 100

// POST /files/bulk-delete: the ids that are now deleted. Ids missing from it weren't the caller's
// to delete (not found, someone else's, unfinished, taken down).
export type BulkDeleted = {
  deleted: string[]
}

// GET /visits: an artifact (another user's file or album) a signed-in user has opened, newest first.
// Anonymous users keep the same list in IndexedDB instead (apps/web/src/lib/recent-visits.ts).
// Only files for now: albums join this union once they have pages to visit.
export type ArtifactKind = 'file' | 'album'

export type Visit = {
  kind: 'file'
  id: string
  filename: string
  contentType: string | null
  sizeBytes: number
  thumbnailUrl: string | null
  visitedAt: string
}

// The most visits kept per user, on the server and in IndexedDB alike.
export const MAX_VISITS = 24

// POST /auth/signup and /auth/signup/resend: a code is on its way to `email`.
export type OtpSent = {
  email: string
  expiresAt: string
  // The earliest a resend is accepted.
  resendAfter: string
}

// POST /auth/signup/verify: the browser's user now has this account, under a new session cookie.
export type SignedUp = {
  userId: string
  email: string
  displayName: string | null
}

// POST /auth/login: the browser now has a session for this account.
export type LoggedIn = SignedUp

// GET /account: the browser's user. email is null while it's still anonymous.
export type Account = {
  userId: string
  email: string | null
  displayName: string | null
  tier: import('./tiers.js').Tier
  // Admins see the moderation pages.
  role: 'user' | 'admin'
}

export * from './tiers.js'
export * from './reports.js'
export * from './takedowns.js'
export * from './albums.js'
export * from './utils/byte-conversion.js'