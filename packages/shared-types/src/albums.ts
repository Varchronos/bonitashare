import type { AlbumVisibility, UserFile } from './index.js'

export const ALBUM_TITLE_MAX_LENGTH = 100
export const ALBUM_DESC_MAX_LENGTH = 1000

// Visibilities an album can be given today. paywalled is reserved until the paywall exists.
export const SETTABLE_ALBUM_VISIBILITIES = ['private', 'unlisted', 'listed'] as const satisfies readonly AlbumVisibility[]

// POST /albums body. Without id it creates an album (title required); with id it edits that album,
// changing only the fields sent. desc null or '' clears it.
export type AlbumUpsert = {
  id?: string
  title?: string
  desc?: string | null
  visibility?: AlbumVisibility
}

// One of the signed-in user's albums, as POST /albums returns it and GET /albums lists it.
export type AlbumSummary = {
  id: string
  title: string
  desc: string | null
  visibility: AlbumVisibility
  fileCount: number
  // The thumbnail of the first file added that has one (a cover the owner picks comes later); null when none does.
  coverThumbnailUrl: string | null
  createdAt: string
  updatedAt: string
}

export type AlbumPage = {
  albums: AlbumSummary[]
  // Pass back as ?cursor= for the next page; null on the last one.
  nextCursor: string | null
}

// A file in an album: the same fields as one of the owner's uploads, so album pages share the upload
// page's list. Only the owner ever gets private files. Taken-down files keep their place as a
// placeholder with nothing else about them.
export type AlbumFile = (UserFile & { takenDown: false }) | { id: string; takenDown: true }

// GET /albums/:id: an album page, its files in album order.
export type AlbumDetail = {
  id: string
  title: string
  desc: string | null
  visibility: AlbumVisibility
  ownerName: string | null
  isOwner: boolean
  files: AlbumFile[]
  createdAt: string
  updatedAt: string
}

// POST /albums/:id/files: the ids now added, and those skipped for already being in the album. Ids in
// neither weren't addable: not the caller's own finished file, deleted, expired, or taken down.
export type AlbumFilesAdded = {
  added: string[]
  alreadyInAlbum: string[]
}

// POST /albums/:id/files/remove: the ids taken out of the album. Ids missing from it weren't in it.
export type AlbumFilesRemoved = {
  removed: string[]
}

// DELETE /albums/:id. The album itself is gone at once. With ?deleteFiles=true its files are deleted
// too (restorable from the deleted list), except ones also in another album, which are kept and listed
// in filesInOtherAlbums.
// Both lists are empty without it.
export type AlbumDeleted = {
  deletedFiles: string[]
  filesInOtherAlbums: string[]
}
