import { describe, expect, it } from "vitest";
import {
  contactProblems,
  EMPTY_ABOUT,
  nameProblem,
  nextAboutBlank,
  reachAt,
} from "./about-answers";

describe("about you", () => {
  it("needs a name of 2 to 80 characters", () => {
    expect(nameProblem("M")).toMatch(/between 2 and 80/);
    expect(nameProblem("Mairi Sinclair")).toBeNull();
    expect(nameProblem("x".repeat(81))).toMatch(/between 2 and 80/);
  });

  it("needs an e-mail or a phone, each well formed; ringing back needs the phone", () => {
    expect(contactProblems(EMPTY_ABOUT)).toEqual({
      contact: "Add an email address or a phone number so I can reply.",
    });
    expect(
      contactProblems({ ...EMPTY_ABOUT, email: "mairi@example" }).email,
    ).toMatch(/typo/);
    expect(contactProblems({ ...EMPTY_ABOUT, phone: "12" }).phone).toMatch(
      /does not look right/,
    );
    expect(
      contactProblems({ ...EMPTY_ABOUT, email: "mairi@example.co.uk" }),
    ).toEqual({});
    expect(
      contactProblems({
        ...EMPTY_ABOUT,
        email: "mairi@example.co.uk",
        callMe: true,
      }).phone,
    ).toBe("Add a phone number so I can ring you");
    expect(
      contactProblems({ ...EMPTY_ABOUT, phone: "07700 900 000", callMe: true }),
    ).toEqual({});
  });

  it("asks the name first, then the contact; the sentence shows the e-mail, else the phone", () => {
    expect(nextAboutBlank(EMPTY_ABOUT)).toBe("name");
    const named = { ...EMPTY_ABOUT, name: "Mairi Sinclair" };
    expect(nextAboutBlank(named)).toBe("contact");
    expect(nextAboutBlank({ ...named, phone: "07700 900 000" })).toBeNull();
    expect(reachAt({ ...named, phone: "07700 900 000" })).toBe("07700 900 000");
    expect(
      reachAt({ ...named, phone: "07700 900 000", email: "m@x.co.uk" }),
    ).toBe("m@x.co.uk");
  });
});
