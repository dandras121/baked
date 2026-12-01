import { describe, expect, it } from "vitest";
import { INITIAL_SETTINGS } from "@/lib/settings";
import {
  checkSettings,
  instagramOf,
  parsePounds,
  settingsToForm,
  tidyDistricts,
} from "./settings-form";

const form = settingsToForm(INITIAL_SETTINGS);

describe("§9.14 Settings · Save", () => {
  it("the saved Settings come back the same through the form; £0 delivery shows as Free", () => {
    expect(form.deliveryCharge).toBe("Free");
    expect(form.bespokeMinimum).toBe("£160");
    expect(form.secondAttempt).toBe("£15");
    const r = checkSettings(form);
    if (!r.ok) throw new Error(JSON.stringify(r.errors));
    const { dailyCap, weeklyCap, leadTimeDays, bespokeLeadTimeWeeks, ...rest } =
      INITIAL_SETTINGS;
    void [dailyCap, weeklyCap, leadTimeDays, bespokeLeadTimeWeeks];
    expect(r.value).toEqual(rest);
  });

  it("money: £, commas and Free; the ranges", () => {
    expect([
      parsePounds("£1,000.50"),
      parsePounds("free"),
      parsePounds("12.345"),
      parsePounds("-1"),
    ]).toEqual([100050, 0, null, null]);
    const bad = checkSettings({
      ...form,
      bespokeMinimum: "Free",
      deliveryCharge: "£1,001",
      secondAttempt: "£0.20",
    });
    expect(bad.errors).toEqual({
      bespokeMinimum: "£1 to £5,000.",
      deliveryCharge: "£0 (Free) to £1,000.",
      secondAttempt: "£0 — the redelivery is then free — or £0.30 to £1,000.",
    });
    expect(
      checkSettings({ ...form, secondAttempt: "0" }).value
        ?.secondAttemptFeePence,
    ).toBe(0);
    expect(
      checkSettings({ ...form, deliveryCharge: "£5" }).value
        ?.deliveryChargePence,
    ).toBe(500);
  });

  it("postcode districts: districts and same-letter ranges; a town name is refused", () => {
    expect(tidyDistricts("eh1-eh42,  EH47 , EH48–EH55")).toBe(
      "EH1–EH42, EH47, EH48–EH55",
    );
    expect(tidyDistricts("Edinburgh")).toBeNull();
    expect(tidyDistricts("EH1–G42")).toBeNull();
    expect(
      checkSettings({ ...form, postcodeDistricts: "Edinburgh" }).errors,
    ).toEqual({
      postcodeDistricts: "EH1–EH42 or EH47 are fine; “Edinburgh” is not.",
    });
  });

  it("Instagram @name or address; Facebook a full address; the phone, e-mail and postcode", () => {
    expect(instagramOf("@baked.by_linda")).toEqual({
      url: "https://www.instagram.com/baked.by_linda",
      label: "@baked.by_linda",
    });
    expect(instagramOf("https://instagram.com/bakedbylinda/")?.label).toBe(
      "@bakedbylinda",
    );
    expect(instagramOf("not a handle!")).toBeNull();
    const bad = checkSettings({
      ...form,
      instagram: "?",
      facebookUrl: "facebook.com/x",
      phone: "12",
      email: "info@",
      postcode: "Winchburgh",
      kitchenHandles: [],
      tradingName: " ",
    });
    expect(Object.keys(bad.errors ?? {}).sort()).toEqual([
      "email",
      "facebookUrl",
      "instagram",
      "kitchenHandles",
      "phone",
      "postcode",
      "tradingName",
    ]);
    expect(bad.errors?.tradingName).toBe(
      "Write the trading name — up to 80 characters.",
    );
    expect(
      checkSettings({ ...form, phone: " +44  7884 199103 " }).value?.phone,
    ).toBe("+44 7884 199103");
    expect(
      checkSettings({ ...form, postcode: "eh526sz" }).value?.postcode,
    ).toBe("EH52 6SZ");
  });
});
