import { describe, expect, it } from "vitest";
import { domainOf, sendingStatus } from "./sending-status";

const records: Record<string, string[][]> = {
  "bakedbylinda.co.uk": [
    ["google-site-verification=x"],
    ["v=spf1 include:spf.mtasv.net ~all"],
  ],
  "_dmarc.bakedbylinda.co.uk": [["v=DMARC1; p=none; rua=mailto:x@y"]],
  "20261201pm._domainkey.bakedbylinda.co.uk": [["k=rsa;p=MIGf", "MA0G"]],
};
const lookup = async (name: string) => {
  if (records[name]) return records[name];
  throw Object.assign(new Error("nope"), { code: "ENOTFOUND" });
};

describe("Sending card (§9.16)", () => {
  it("reads the domain from the From address", () => {
    expect(domainOf("Baked by Linda <info@BakedByLinda.co.uk>")).toBe(
      "bakedbylinda.co.uk",
    );
    expect(domainOf("info@example.com")).toBe("example.com");
    expect(domainOf("")).toBe("");
  });

  it("says set when each record is there", async () => {
    expect(
      await sendingStatus(
        lookup,
        "Baked by Linda <info@bakedbylinda.co.uk>",
        "20261201pm",
      ),
    ).toEqual({
      domain: "bakedbylinda.co.uk",
      spf: "set",
      dkim: "set",
      dmarc: "set",
    });
  });

  it("says missing when a record is not there, and not checked without a selector", async () => {
    expect(await sendingStatus(lookup, "x <a@example.com>", undefined)).toEqual(
      {
        domain: "example.com",
        spf: "missing",
        dkim: "not checked",
        dmarc: "missing",
      },
    );
  });

  it("says not checked when DNS does not answer in time", async () => {
    const slow = () => new Promise<string[][]>(() => {});
    const r = await sendingStatus(slow, "x <a@example.com>", "s", 20);
    expect(r).toEqual({
      domain: "example.com",
      spf: "not checked",
      dkim: "not checked",
      dmarc: "not checked",
    });
  });
});
