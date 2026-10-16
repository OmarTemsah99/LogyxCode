/**
 * Database enums mirrored from `prisma8/contract.prisma` (native_enum blocks).
 * Declared as `as const` objects + union types, which is the same shape the
 * legacy Prisma 7 client exposed, so existing call sites stay drop-in
 * compatible with the Prisma 8 contract's string-literal column types.
 * Keep the values in sync with the contract.
 */

export const BoardType = {
  PERSONAL: 'PERSONAL',
  TEAM: 'TEAM',
} as const;
export type BoardType = (typeof BoardType)[keyof typeof BoardType];

export const UploadContext = {
  EDITOR_INLINE: 'EDITOR_INLINE',
  DOCUMENT_ATTACHMENT: 'DOCUMENT_ATTACHMENT',
  USER_AVATAR: 'USER_AVATAR',
  TICKET_ATTACHMENT: 'TICKET_ATTACHMENT',
  BOARD_IMAGE: 'BOARD_IMAGE',
} as const;
export type UploadContext = (typeof UploadContext)[keyof typeof UploadContext];

export const UploadType = {
  IMAGE: 'IMAGE',
  VIDEO: 'VIDEO',
  FILE: 'FILE',
} as const;
export type UploadType = (typeof UploadType)[keyof typeof UploadType];
