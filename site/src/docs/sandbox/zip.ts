/** A ZIP archive written by hand, stored (no compression): enough for a few small text files, and no dependency. */

const TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let bit = 0; bit < 8; bit++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})

export function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff
  for (const byte of bytes) crc = TABLE[(crc ^ byte) & 0xff]! ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

// 1 January 2020 in the DOS format: a fixed date, so the same files give the same archive.
const DATE = ((2020 - 1980) << 9) | (1 << 5) | 1
const UTF8_NAMES = 0x0800

/** Little-endian fields: `[value, bytes]`. */
function record(fields: [number, 2 | 4][]) {
  const out = new Uint8Array(fields.reduce((n, [, size]) => n + size, 0))
  const view = new DataView(out.buffer)
  let at = 0
  for (const [value, size] of fields) {
    if (size === 2) view.setUint16(at, value, true)
    else view.setUint32(at, value, true)
    at += size
  }
  return out
}

function join(parts: Uint8Array[]) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let at = 0
  for (const part of parts) {
    out.set(part, at)
    at += part.length
  }
  return out
}

export function zip(files: { path: string; code: string }[]): Uint8Array<ArrayBuffer> {
  const text = new TextEncoder()
  const body: Uint8Array[] = []
  const directory: Uint8Array[] = []
  let offset = 0
  for (const file of files) {
    const name = text.encode(file.path)
    const data = text.encode(file.code)
    // Version needed, flags, method (stored), time, date, CRC, both sizes, lengths of the name and of the extra field.
    const shared: [number, 2 | 4][] = [
      [20, 2], [UTF8_NAMES, 2], [0, 2], [0, 2], [DATE, 2],
      [crc32(data), 4], [data.length, 4], [data.length, 4], [name.length, 2], [0, 2],
    ]
    const local = [record([[0x04034b50, 4], ...shared]), name, data]
    // Comment, disk, internal and external attributes, then where the local header is.
    directory.push(record([[0x02014b50, 4], [20, 2], ...shared, [0, 2], [0, 2], [0, 2], [0, 4], [offset, 4]]), name)
    body.push(...local)
    offset += local.reduce((n, p) => n + p.length, 0)
  }
  const central = join(directory)
  const end = record([[0x06054b50, 4], [0, 2], [0, 2], [files.length, 2], [files.length, 2], [central.length, 4], [offset, 4], [0, 2]])
  return join([...body, central, end])
}
