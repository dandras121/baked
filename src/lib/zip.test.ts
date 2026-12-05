import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { zip } from "./zip";

describe("the ZIP writer (§9.17 export)", () => {
  it("writes a ZIP that unzip reads back, UTF-8 names, same-name files kept apart", () => {
    const dir = mkdtempSync(join(tmpdir(), "zip-"));
    const file = join(dir, "t.zip");
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
    writeFileSync(
      file,
      zip([
        { name: "customer.json", data: '{"name":"Mairi Dávid"}' },
        { name: "pictures/a.jpg", data: jpeg },
        { name: "pictures/a.jpg", data: jpeg },
        { name: "pictures/sütemény.jpg", data: jpeg },
      ]),
    );
    expect(() => execFileSync("unzip", ["-tq", file])).not.toThrow();
    const list = execFileSync("unzip", ["-Z1", file], { encoding: "utf8" });
    expect(list.trim().split("\n")).toEqual([
      "customer.json",
      "pictures/a.jpg",
      "pictures/a (2).jpg",
      "pictures/sütemény.jpg",
    ]);
    execFileSync("unzip", ["-q", file, "-d", join(dir, "out")]);
    expect(readFileSync(join(dir, "out", "customer.json"), "utf8")).toBe(
      '{"name":"Mairi Dávid"}',
    );
    expect(readFileSync(join(dir, "out", "pictures", "a (2).jpg"))).toEqual(
      jpeg,
    );
  });
});
