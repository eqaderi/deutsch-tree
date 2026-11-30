/**
 * The parts of the zip format (PKWARE's APPNOTE.TXT) that a book zip uses.
 * The pack builder writes them (src/pack-builder/zip.ts) and the book store
 * reads them (src/book-store/read-book-zip.ts). Numbers in a zip are little-endian.
 */

/** The signature of an entry's local header, which comes before its bytes. */
export const LOCAL_HEADER = 0x04034b50
/** A local header's fixed part, in bytes; the name and the extra field follow it. */
export const LOCAL_HEADER_SIZE = 30
/** The signature of an entry's header in the central directory. */
export const DIRECTORY_HEADER = 0x02014b50
/** A directory header's fixed part, in bytes; the name, the extra field and the comment follow it. */
export const DIRECTORY_HEADER_SIZE = 46
/** The signature of the end record, which says where the central directory is. */
export const END_OF_DIRECTORY = 0x06054b50
/** The end record's fixed part, in bytes; a comment of at most 65535 bytes follows it. */
export const END_OF_DIRECTORY_SIZE = 22

/** Compression method: the bytes as they are. */
export const STORED = 0
/** Compression method: deflate. */
export const DEFLATED = 8
/** Flag bit 0: the entry is encrypted. */
export const ENCRYPTED = 0x0001
/** Flag bit 11: the entry's name is UTF-8. */
export const UTF8_NAME = 0x0800

/** The largest size or offset a zip without ZIP64 holds; in a ZIP64 zip, the mark that the real one is elsewhere. */
export const MOST_BYTES = 0xffff_ffff
/** The most entries a zip without ZIP64 holds; in a ZIP64 zip, the mark that the real count is elsewhere. */
export const MOST_ENTRIES = 0xffff
