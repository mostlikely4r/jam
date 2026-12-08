// Lists the sim's dev* methods and dev* flags with their signature and the first line of their doc
// comment, read fresh from the source, so the list never goes stale.
// Run from the repo root: node .claude/skills/drive-game/list-dev.mjs [filter]
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const filter = (process.argv[2] || "").toLowerCase();
const files = [];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (p.endsWith(".ts") && !p.endsWith(".test.ts")) files.push(p);
  }
};
walk("src");

for (const file of files) {
  const lines = readFileSync(file, "utf8").split("\n");
  lines.forEach((line, i) => {
    // Methods (`devDock(id?: string): string | null {`) and flags (`devHandDock = false;`).
    const m = line.match(/^\s{2}(dev[A-Z]\w*)\s*(\([^)]*\)\s*(?::\s*[^{]+)?|[=:][^;]*);?\s*\{?\s*$/);
    if (!m || (filter && !m[1].toLowerCase().includes(filter))) return;
    let doc = "";
    for (let j = i - 1; j >= 0 && j > i - 12; j--) {
      const t = lines[j].trim();
      if (t.startsWith("/**")) { doc = t.replace(/^\/\*\*\s*/, "").replace(/\*\/$/, "").trim() || (lines[j + 1] || "").trim().replace(/^\*\s?/, ""); break; }
      if (!t.startsWith("*") && !t.startsWith("//")) break;
    }
    console.log(`${file}:${i + 1}  ${m[1]}${m[2].trim().replace(/\s*\{$/, "")}${doc ? "  // " + doc : ""}`);
  });
}
