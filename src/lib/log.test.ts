import { describe, expect, it } from "vitest";
import { describeError, scrub } from "./log";

describe("logs without personal data (§10.14)", () => {
  it("masks e-mail addresses, tokens and phone numbers", () => {
    expect(
      scrub(
        "mail to mairi.sinclair@example.co.uk failed for /my-order/Zk3x9QpLmN0aBcDeFgHiJkLmNoPq; ring 07700 900 123",
      ),
    ).toBe("mail to [e-mail] failed for /my-order/[token]; ring [number]");
  });

  it("a failed query: the driver's error and code, never the query's values", () => {
    const driver = Object.assign(
      new Error(
        'duplicate key value violates unique constraint "orders_email"',
      ),
      { name: "PostgresError", code: "23505" },
    );
    const wrapped = Object.assign(
      new Error(
        'Failed query: insert into "orders" ("email") values ($1)\nparams: mairi@example.co.uk',
      ),
      { cause: driver },
    );
    const line = describeError(wrapped);
    expect(line).toMatch(
      /^PostgresError 23505: duplicate key value violates unique constraint "orders_email"/,
    );
    expect(line).not.toContain("mairi");
  });

  it("a Drizzle error without a cause keeps only “Failed query”", () => {
    const line = describeError(
      new Error(
        "Failed query: select * from orders where email = $1\nparams: a@b.co",
      ),
    );
    expect(line).toMatch(/^Error: Failed query/);
    expect(line).not.toContain("a@b.co");
  });

  it("a plain value is scrubbed too", () => {
    expect(describeError("no inbox for x@y.com")).toBe("no inbox for [e-mail]");
  });
});
