/** Which scenes the demo reel plays, read from play text the test writes (`docs/demo-reel-plan.md`, step 3). */
import { describe, expect, it } from "vitest";
import { openItems, playlist } from "./playlist";

const PLAY = [
  "# Play",
  "",
  "<!-- vibeview play v1. -->",
  "",
  "## P-12 · Commented on",
  "- from: Q-3",
  "- demo: alpha",
  "- off: I-4",
  "",
  "Look.",
  "",
  "## P-11 · No scene behind it",
  "- from: Q-2",
  "- demo: nowhere",
  "",
  "## P-10 · Older, with a scene",
  "- from: Q-1",
  "- demo: alpha",
  "- added: 2026-12-01",
  "",
  "1. Fly there.",
  "- not a field: a list line in the body",
  "",
  "## P-13 · Newest, with a scene",
  "- from: Q-4",
  "- demo: beta",
  "",
  "## P-9 · Needs hands, no scene",
  "- from: Q-0",
  "",
  "## Passed",
  "",
  "## P-8 · Passed, with a scene",
  "- from: Q-0",
  "- demo: alpha",
  "- passed: 2026-12-02",
].join("\r\n");

describe("the reel's play list", () => {
  it("reads the open items only, with their fields and text", () => {
    const items = openItems(PLAY);
    expect(items.map((item) => item.id)).toEqual(["P-12", "P-11", "P-10", "P-13", "P-9"]);
    const older = items.find((item) => item.id === "P-10")!;
    expect(older.demo).toBe("alpha");
    expect(older.title).toBe("Older, with a scene");
    expect(older.body).toBe("1. Fly there.\n- not a field: a list line in the body");
    expect(items.find((item) => item.id === "P-12")!.off).toBe("I-4");
  });

  it("plays items with a scene newest first, lists a missing scene, and skips commented and passed ones", () => {
    const list = playlist(PLAY, (id) => id === "alpha" || id === "beta");
    expect(list.play.map((item) => [item.entry.id, item.scene])).toEqual([
      ["P-13", "beta"],
      ["P-10", "alpha"],
    ]);
    expect(list.missing.map((entry) => entry.id)).toEqual(["P-11"]);
    expect(list.commented.map((entry) => entry.id)).toEqual(["P-12"]);
  });

  it("has nothing to play in a file with nothing open", () => {
    expect(playlist("# Play\n\n## Passed\n", () => true).play).toEqual([]);
    expect(playlist("", () => true).play).toEqual([]);
  });
});
