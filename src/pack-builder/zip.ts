/**
 * Writes a zip whose entries are stored, not compressed. A book's PDFs and
 * recordings do not shrink, and a stored entry can be read as it streams in:
 * every local header carries the entry's size and CRC, so a reader never
 * needs the central directory at the end of the file to find an entry's end.
 *
 * The entries carry no dates (1980-01-01), so the same files make the same
 * zip byte for byte. There is no ZIP64: a zip over 4 GB, or with more than
 * 65535 entries, is refused.
 */
import { createReadStream } from 'node:fs'
import { type FileHandle, open, stat } from 'node:fs/promises'
import { crc32 } from 'node:zlib'
import {
  DIRECTORY_HEADER,
  DIRECTORY_HEADER_SIZE,
  END_OF_DIRECTORY,
  END_OF_DIRECTORY_SIZE,
  LOCAL_HEADER,
  LOCAL_HEADER_SIZE,
  MOST_BYTES,
  MOST_ENTRIES,
  STORED,
  UTF8_NAME,
} from '../content-model/zip.ts'

export interface ZipEntry {
  /** The entry's path in the zip, with forward slashes. */
  name: string
  /** The file whose bytes the entry holds. */
  file: string
}

/** Version 2.0: needed for the UTF-8 name flag. */
const VERSION = 20
/** MS-DOS date of 1980-01-01, the earliest a zip can hold; the time is 00:00. */
const DOS_DATE = (1 << 5) | 1

async function crcOf(file: string): Promise<number> {
  let crc = 0
  for await (const chunk of createReadStream(file)) crc = crc32(chunk as Buffer, crc)
  return crc
}

async function copyInto(out: FileHandle, file: string, position: number): Promise<void> {
  let at = position
  for await (const chunk of createReadStream(file)) {
    const bytes = chunk as Buffer
    await out.write(bytes, 0, bytes.length, at)
    at += bytes.length
  }
}

/** Writes `entries`, in their order, to a new zip at `zipFile`. Throws when the zip would be too large. */
export async function writeStoredZip(zipFile: string, entries: ZipEntry[]): Promise<void> {
  if (entries.length > MOST_ENTRIES) throw new Error(`a zip holds at most ${MOST_ENTRIES} files`)
  const tooLarge = () => new Error('the book is larger than 4 GB, more than a zip can hold')
  const out = await open(zipFile, 'w')
  try {
    const central: Buffer[] = []
    let offset = 0
    for (const entry of entries) {
      const name = Buffer.from(entry.name, 'utf8')
      const { size } = await stat(entry.file)
      const crc = await crcOf(entry.file)
      if (offset + LOCAL_HEADER_SIZE + name.length + size > MOST_BYTES) throw tooLarge()

      const local = Buffer.alloc(LOCAL_HEADER_SIZE)
      local.writeUInt32LE(LOCAL_HEADER, 0)
      local.writeUInt16LE(VERSION, 4)
      local.writeUInt16LE(UTF8_NAME, 6)
      local.writeUInt16LE(STORED, 8)
      local.writeUInt16LE(0, 10)
      local.writeUInt16LE(DOS_DATE, 12)
      local.writeUInt32LE(crc, 14)
      local.writeUInt32LE(size, 18)
      local.writeUInt32LE(size, 22)
      local.writeUInt16LE(name.length, 26)
      local.writeUInt16LE(0, 28)
      await out.write(Buffer.concat([local, name]), 0, local.length + name.length, offset)
      await copyInto(out, entry.file, offset + local.length + name.length)

      const header = Buffer.alloc(DIRECTORY_HEADER_SIZE)
      header.writeUInt32LE(DIRECTORY_HEADER, 0)
      header.writeUInt16LE(VERSION, 4)
      header.writeUInt16LE(VERSION, 6)
      header.writeUInt16LE(UTF8_NAME, 8)
      header.writeUInt16LE(STORED, 10)
      header.writeUInt16LE(0, 12)
      header.writeUInt16LE(DOS_DATE, 14)
      header.writeUInt32LE(crc, 16)
      header.writeUInt32LE(size, 20)
      header.writeUInt32LE(size, 24)
      header.writeUInt16LE(name.length, 28)
      // Extra field, comment, disk, internal and external attributes: none.
      header.writeUInt32LE(offset, 42)
      central.push(header, name)

      offset += local.length + name.length + size
    }

    const directory = Buffer.concat(central)
    if (offset + directory.length + END_OF_DIRECTORY_SIZE > MOST_BYTES) throw tooLarge()
    const end = Buffer.alloc(END_OF_DIRECTORY_SIZE)
    end.writeUInt32LE(END_OF_DIRECTORY, 0)
    end.writeUInt16LE(entries.length, 8)
    end.writeUInt16LE(entries.length, 10)
    end.writeUInt32LE(directory.length, 12)
    end.writeUInt32LE(offset, 16)
    await out.write(Buffer.concat([directory, end]), 0, directory.length + end.length, offset)
  } finally {
    await out.close()
  }
}
