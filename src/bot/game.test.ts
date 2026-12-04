import { describe, expect, it } from "vitest";
import { DEFAULTS } from "../tuning";
import { botGame } from "./game";

describe("the world a bot run plays", () => {
  it("sets the fuel switch the run asks for, and the shipped one where it asks for nothing", () => {
    expect(botGame("floater", 1, { fuel: true }).tuning.fuel).toBe(true);
    expect(botGame("floater", 1).tuning.fuel).toBe(DEFAULTS.fuel);
  });
});
