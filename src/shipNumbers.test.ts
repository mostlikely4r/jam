import { describe, expect, it } from "vitest";
import { shipNumbers } from "./shipNumbers";

describe("the ship screen's numbers", () => {
  it("shows your credits, thousands split the way the game's messages do", () => {
    expect(shipNumbers(1234, 60, 120, true)[0]).toBe("Credits 1,234");
  });

  it("shows what the tanks hold of what they hold in all", () => {
    expect(shipNumbers(0, 45.6, 120, true)).toContain("Fuel 46 of 120");
  });

  it("says so when the ship has no tanks", () => {
    expect(shipNumbers(0, 0, 0, true)).toContain("No fuel tanks fitted");
  });

  it("leaves the fuel off with fuel out of play, as the ship art does", () => {
    expect(shipNumbers(50, 45, 120, false)).toEqual(["Credits 50"]);
  });

  it("keeps the credits on one line and the fuel on the next", () => {
    expect(shipNumbers(7, 3, 9, true)).toEqual(["Credits 7", "Fuel 3 of 9"]);
  });
});
