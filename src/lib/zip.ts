// A small ZIP writer (stored, no compression — JSON, CSV and JPEGs gain little from it): enough for Export this
// customer's data (§9.17) without a dependency. Names are UTF-8 (flag bit 11); sizes stay under 4 GB (no ZIP64).
import { crc32 } from "node:zlib";

export type ZipEntry = { name: string; data: Buffer | string };

/** MS-DOS date and time of a moment (the ZIP format's own clock, local wall time as given). */
function dosTime(at: Date) {
  const time =
    (at.getHours() << 11) | (at.getMinutes() << 5) | (at.getSeconds() >> 1);
  const date =
    ((Math.max(at.getFullYear(), 1980) - 1980) << 9) |
    ((at.getMonth() + 1) << 5) |
    at.getDate();
  return { time, date };
}

export function zip(entries: ZipEntry[], at = new Date()) {
  const { time, date } = dosTime(at);
  const parts: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  const seen = new Set<string>();
  for (const e of entries) {
    // Two files of one name would hide each other: the later one gets “ (2)”.
    let name = e.name;
    for (let n = 2; seen.has(name); n++)
      name = e.name.replace(/(\.[^./]+)?$/, ` (${n})$1`);
    seen.add(name);
    const file = Buffer.from(name, "utf8");
    const data =
      typeof e.data === "string" ? Buffer.from(e.data, "utf8") : e.data;
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4); // version needed
    local.writeUInt16LE(0x0800, 6); // UTF-8 names
    local.writeUInt16LE(0, 8); // stored
    local.writeUInt16LE(time, 10);
    local.writeUInt16LE(date, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(file.length, 26);
    local.writeUInt16LE(0, 28);
    const head = Buffer.alloc(46);
    head.writeUInt32LE(0x02014b50, 0);
    head.writeUInt16LE(20, 4); // made by
    head.writeUInt16LE(20, 6);
    head.writeUInt16LE(0x0800, 8);
    head.writeUInt16LE(0, 10);
    head.writeUInt16LE(time, 12);
    head.writeUInt16LE(date, 14);
    head.writeUInt32LE(crc, 16);
    head.writeUInt32LE(data.length, 20);
    head.writeUInt32LE(data.length, 24);
    head.writeUInt16LE(file.length, 28);
    head.writeUInt32LE(offset, 42);
    parts.push(local, file, data);
    central.push(head, file);
    offset += local.length + file.length + data.length;
  }
  const dir = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(seen.size, 8);
  end.writeUInt16LE(seen.size, 10);
  end.writeUInt32LE(dir.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, dir, end]);
}
