/**
 * Which scenes the reel plays (`docs/demo-reel-plan.md`, step 3): the open items in `PLAY.md` that
 * name a scene with `- demo: <scene id>`, newest first. Read from the file's text, so the reel still
 * knows what to play with vibeview not running.
 */

/** An open play item, as much of it as the reel needs. */
export interface PlayEntry {
  id: string;
  num: number;
  title: string;
  /** The scene it names, or null for none. */
  demo: string | null;
  /** The inbox note(s) a comment left on it, or null. */
  off: string | null;
  /** Its text under the fields: what to try by hand. */
  body: string;
}

/** What the reel does with the open items. */
export interface Playlist {
  /** Items with a scene behind them, newest first: these play. */
  play: { entry: PlayEntry; scene: string }[];
  /** Items whose `demo:` names no scene there is: listed on the page, not dropped. */
  missing: PlayEntry[];
  /** Items already commented on: they wait for the fix, not for another look. */
  commented: PlayEntry[];
}

const HEADING = /^## P-(\d+) · (.+?)\s*$/;
const FIELD = /^- ([\w-]+): (.*?)\s*$/;

/** The open items of a `PLAY.md`, in file order: everything above `## Passed`. */
export function openItems(text: string): PlayEntry[] {
  const items: PlayEntry[] = [];
  let current: PlayEntry | null = null;
  let inFields = false;
  const body: string[] = [];
  const finish = () => {
    if (current) {
      current.body = body.join("\n").trim();
      items.push(current);
    }
    current = null;
    body.length = 0;
  };
  for (const line of text.split(/\r?\n/)) {
    if (/^## Passed\s*$/.test(line)) break;
    const heading = HEADING.exec(line);
    if (heading) {
      finish();
      current = { id: `P-${heading[1]}`, num: Number(heading[1]), title: heading[2], demo: null, off: null, body: "" };
      inFields = true;
      continue;
    }
    if (line.startsWith("## ")) {
      finish();
      continue;
    }
    if (!current) continue;
    const field = inFields ? FIELD.exec(line) : null;
    if (field) {
      if (field[1] === "demo") current.demo = field[2];
      if (field[1] === "off") current.off = field[2];
      continue;
    }
    inFields = false;
    body.push(line);
  }
  finish();
  return items;
}

/** The reel's order from a `PLAY.md`, given which scene ids exist. */
export function playlist(text: string, known: (id: string) => boolean): Playlist {
  const result: Playlist = { play: [], missing: [], commented: [] };
  const items = openItems(text)
    .filter((entry) => entry.demo !== null)
    .sort((a, b) => b.num - a.num);
  for (const entry of items) {
    if (entry.off) result.commented.push(entry);
    else if (known(entry.demo!)) result.play.push({ entry, scene: entry.demo! });
    else result.missing.push(entry);
  }
  return result;
}
