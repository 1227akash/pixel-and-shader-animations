export interface TarEntry {
  name: string;
  data: Uint8Array;
}

/**
 * Builds a standard USTAR TAR archive in memory with zero external dependencies.
 * Used to package deterministic 120 FPS offline PNG frames for FFmpeg encoding.
 */
export function buildTarArchive(entries: TarEntry[]): Uint8Array<ArrayBuffer> {
  let totalSize = 1024; // two 512-byte EOF blocks
  for (const entry of entries) {
    const padded = Math.ceil(entry.data.byteLength / 512) * 512;
    totalSize += 512 + padded;
  }

  const out = new Uint8Array(new ArrayBuffer(totalSize));
  const encoder = new TextEncoder();
  let offset = 0;

  for (const entry of entries) {
    const header = new Uint8Array(512);
    const nameBytes = encoder.encode(entry.name.slice(0, 99));
    header.set(nameBytes, 0);

    // mode 0644
    header.set(encoder.encode('0000644\0'), 100);
    // uid / gid
    header.set(encoder.encode('0000000\0'), 108);
    header.set(encoder.encode('0000000\0'), 116);
    // size in octal (11 digits + NUL)
    const sizeOctal = entry.data.byteLength.toString(8).padStart(11, '0') + '\0';
    header.set(encoder.encode(sizeOctal), 124);
    // mtime
    const mtime = Math.floor(Date.now() / 1000).toString(8).padStart(11, '0') + '\0';
    header.set(encoder.encode(mtime), 136);
    // checksum placeholder (spaces)
    for (let i = 148; i < 156; i++) header[i] = 32;
    // typeflag '0' (regular file)
    header[156] = 48;
    // magic "ustar\0" + version "00"
    header.set(encoder.encode('ustar\0'), 257);
    header.set(encoder.encode('00'), 263);

    // Compute header checksum
    let checksum = 0;
    for (let i = 0; i < 512; i++) checksum += header[i];
    const chkOctal = checksum.toString(8).padStart(6, '0') + '\0 ';
    header.set(encoder.encode(chkOctal), 148);

    out.set(header, offset);
    offset += 512;

    out.set(entry.data, offset);
    offset += Math.ceil(entry.data.byteLength / 512) * 512;
  }

  return out;
}
