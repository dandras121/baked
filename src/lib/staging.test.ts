import { describe, expect, it } from "vitest";
import { isStaging, mailOnlyTo, mayWriteTo, tickTurn } from "./staging";

const env = (vars: Record<string, string>) =>
  ({ ...vars }) as unknown as NodeJS.ProcessEnv;

describe("staging (11.1)", () => {
  it("is on only with BBL_STAGING=1", () => {
    expect(isStaging(env({ BBL_STAGING: "1" }))).toBe(true);
    expect(isStaging(env({ BBL_STAGING: "0" }))).toBe(false);
    expect(isStaging(env({}))).toBe(false);
  });

  it("reads the mail list with commas, spaces or semicolons, in lower case", () => {
    expect(
      mailOnlyTo(
        env({ BBL_MAIL_ONLY_TO: " A@x.com, b@y.com;c@z.com  d@w.com" }),
      ),
    ).toEqual(["a@x.com", "b@y.com", "c@z.com", "d@w.com"]);
    expect(mailOnlyTo(env({}))).toEqual([]);
  });

  it("on staging writes only to the listed addresses; without a list to none", () => {
    const listed = env({
      BBL_STAGING: "1",
      BBL_MAIL_ONLY_TO: "tester@example.com",
    });
    expect(mayWriteTo("Tester@Example.com", listed)).toBe(true);
    expect(mayWriteTo("Tester <tester@example.com>", listed)).toBe(true);
    expect(mayWriteTo("customer@example.com", listed)).toBe(false);
    expect(mayWriteTo("tester@example.com", env({ BBL_STAGING: "1" }))).toBe(
      false,
    );
  });

  it("elsewhere the list narrows sending only when it is set", () => {
    expect(mayWriteTo("anyone@example.com", env({}))).toBe(true);
    expect(
      mayWriteTo(
        "anyone@example.com",
        env({ BBL_MAIL_ONLY_TO: "me@example.com" }),
      ),
    ).toBe(false);
  });

  it("BBL_TICK_EVERY=15: the tick works on minutes :00, :15, :30, :45 only; unset or 1: every minute", () => {
    const at = (hhmm: string) => new Date(`2026-12-12T${hhmm}:20Z`);
    const every15 = env({ BBL_TICK_EVERY: "15" });
    expect(
      ["10:00", "10:15", "10:30", "10:45"].map((t) => tickTurn(at(t), every15)),
    ).toEqual([true, true, true, true]);
    expect(
      ["10:01", "10:14", "10:16", "10:59"].map((t) => tickTurn(at(t), every15)),
    ).toEqual([false, false, false, false]);
    expect(tickTurn(at("10:07"), env({}))).toBe(true);
    expect(tickTurn(at("10:07"), env({ BBL_TICK_EVERY: "1" }))).toBe(true);
    expect(tickTurn(at("10:07"), env({ BBL_TICK_EVERY: "x" }))).toBe(true);
  });
});
