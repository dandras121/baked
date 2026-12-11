import { afterEach, describe, expect, it, vi } from "vitest";
import { mailTransport, type Outgoing } from "./transport";

const mail = (to: string): Outgoing => ({
  from: "Baked by Linda <info@bakedbylinda.co.uk>",
  to,
  subject: "Test",
  html: "<p>Test</p>",
  text: "Test",
  stream: "transactional",
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

function postmarkCalls() {
  const fetch = vi.fn(async () =>
    Response.json({ MessageID: "pm-1", ErrorCode: 0 }),
  );
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

describe("mail transport (§8.4, 11.1 staging)", () => {
  it("without BBL_MAIL_LIVE=1 every e-mail stays in the outbox", async () => {
    vi.stubEnv("POSTMARK_SERVER_TOKEN", "token");
    vi.stubEnv("BBL_MAIL_LIVE", "");
    const fetch = postmarkCalls();
    const sent = await mailTransport().send(mail("a@example.com"));
    expect(sent).toMatchObject({
      ok: true,
      id: expect.stringMatching(/^outbox-/),
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("on staging only the listed addresses go through Postmark", async () => {
    vi.stubEnv("POSTMARK_SERVER_TOKEN", "token");
    vi.stubEnv("BBL_MAIL_LIVE", "1");
    vi.stubEnv("BBL_STAGING", "1");
    vi.stubEnv("BBL_MAIL_ONLY_TO", "tester@example.com");
    const fetch = postmarkCalls();
    const t = mailTransport();
    expect(await t.send(mail("customer@example.com"))).toMatchObject({
      ok: true,
      id: expect.stringMatching(/^outbox-/),
    });
    expect(fetch).not.toHaveBeenCalled();
    expect(await t.send(mail("Tester@example.com"))).toEqual({
      ok: true,
      id: "pm-1",
    });
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("on staging without the list nothing leaves", async () => {
    vi.stubEnv("POSTMARK_SERVER_TOKEN", "token");
    vi.stubEnv("BBL_MAIL_LIVE", "1");
    vi.stubEnv("BBL_STAGING", "1");
    vi.stubEnv("BBL_MAIL_ONLY_TO", "");
    const fetch = postmarkCalls();
    await mailTransport().send(mail("tester@example.com"));
    expect(fetch).not.toHaveBeenCalled();
  });

  it("on the live site every address goes through Postmark", async () => {
    vi.stubEnv("POSTMARK_SERVER_TOKEN", "token");
    vi.stubEnv("BBL_MAIL_LIVE", "1");
    vi.stubEnv("BBL_STAGING", "");
    vi.stubEnv("BBL_MAIL_ONLY_TO", "");
    const fetch = postmarkCalls();
    expect(await mailTransport().send(mail("customer@example.com"))).toEqual({
      ok: true,
      id: "pm-1",
    });
    expect(fetch).toHaveBeenCalledOnce();
  });
});
