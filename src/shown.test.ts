import { describe, expect, it } from "vitest";
import { shown } from "./shown";

describe("numbers as the player reads them", () => {
  it("shows a whole number whole", () => {
    expect(shown(0)).toBe("0");
    expect(shown(42)).toBe("42");
    expect(shown(-7)).toBe("-7");
    expect(shown(1234.0004)).toBe("1234");
  });

  it("keeps one digit after the point, however many it was given", () => {
    expect(shown(1234.5678)).toBe("1234.6");
    expect(shown(12.34)).toBe("12.3");
    expect(shown(0.9000001)).toBe("0.9");
    expect(shown(-3.25)).toBe("-3.2");
  });

  it("keeps two only where one would round what's there away", () => {
    expect(shown(0.04)).toBe("0.04");
    expect(shown(0.004)).toBe("0");
    expect(shown(-0.02)).toBe("-0.02");
  });

  it("says a limit that isn't one in words", () => {
    expect(shown(Infinity)).toBe("no limit");
    expect(shown(-Infinity)).toBe("-no limit");
    expect(shown(NaN)).toBe("?");
  });
});
