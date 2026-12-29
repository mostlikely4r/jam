/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from "vite";
import { configDefaults } from "vitest/config";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { execFile, execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { playMiddleware } from "./src/reel/playProxy";
import { reelMiddleware, type Commit } from "./src/reel/recordings";
import { clipsMiddleware } from "./src/bot/clipStore";
import { recordFindings, shipNames, vibeviewInbox } from "./src/bot/findings";
import { watchMiddleware } from "./src/bot/watchRuns";

/** Where the system designer keeps its layout, which the built game ships with. */
const WORLD_FILE = fileURLToPath(new URL("./src/designer/world.json", import.meta.url));
/** Where the hull designer keeps where each hull's mounts sit and face. */
const HULLS_FILE = fileURLToPath(new URL("./src/hulls.json", import.meta.url));
/** Where the hull designer's Items page keeps the items and their recipes. */
const ITEMS_FILE = fileURLToPath(new URL("./src/items.json", import.meta.url));
/** Where the hull designer's Programs page keeps the programs. */
const PROGRAMS_FILE = fileURLToPath(new URL("./src/programs.json", import.meta.url));
const MINDS_FILE = fileURLToPath(new URL("./src/minds.json", import.meta.url));
/** Where the faces page keeps the faces kept from the pool (docs/face-cast-plan.md). */
const CAST_FILE = fileURLToPath(new URL("./src/cast.json", import.meta.url));
/** Layouts made by recipes (npm run layout), for trying out. Never shipped. */
const LAYOUTS = fileURLToPath(new URL("./src/designer/layouts/", import.meta.url));

/**
 * The main checkout, where vibeview reads and writes `PLAY.md`, also when the game runs from a
 * worktree (`docs/demo-reel-plan.md`, step 4).
 */
function mainCheckout(): string {
  const here = fileURLToPath(new URL(".", import.meta.url));
  try {
    const common = execFileSync("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"], { cwd: here, encoding: "utf8" }).trim();
    return dirname(common);
  } catch {
    return here;
  }
}

/** The commit the game is running from, for a recording's note. */
function currentCommit(): Commit | null {
  try {
    const line = execFileSync("git", ["log", "-1", "--format=%h %cI"], { cwd: fileURLToPath(new URL(".", import.meta.url)), encoding: "utf8" }).trim();
    const [hash, date] = line.split(" ");
    return { hash, date };
  } catch {
    return null;
  }
}

/** Lets the system designer read and write its world file while developing. Not in the built game. */
function worldFile(): Plugin {
  return {
    name: "world-file",
    apply: "serve",
    configureServer(server) {
      // The demo reel's Pass, Comment and Undo, passed on to vibeview (`docs/demo-reel-plan.md`, step 4).
      // REEL_PLAY_DIR and REEL_VIBEVIEW point it at a copy, for trying Pass and Undo without touching the real PLAY.md.
      const reelHome = process.env.REEL_PLAY_DIR || mainCheckout();
      const vibeview = process.env.REEL_VIBEVIEW || "http://127.0.0.1:4870";
      const playFile = join(reelHome, "PLAY.md");
      server.middlewares.use(
        "/__play",
        playMiddleware({
          vibeview,
          project: "space-game",
          readPlay: () => readFile(playFile, "utf8").catch(() => null),
        }),
      );
      // Recorded scenes, for vibeview's play cards on the phone (step 7).
      server.middlewares.use("/__reel", reelMiddleware({ dir: join(reelHome, "runs", "reel"), commit: currentCommit }));
      // What each watch run came to (`docs/watch-mode-plan.md`, step 5), its clips (step 6), and what it ran
      // into, as notes in the inbox (step 7). On a copy without a vibeview of its own, the notes wait.
      const inbox = process.env.REEL_PLAY_DIR && !process.env.REEL_VIBEVIEW ? null : vibeviewInbox(vibeview, "space-game");
      server.middlewares.use(
        "/__watch",
        watchMiddleware({
          dir: join(reelHome, "runs", "watch"),
          commit: currentCommit,
          record: async (run, sightings) => recordFindings({ file: join(reelHome, "runs", "findings.json"), ships: shipNames(await readFile(HULLS_FILE, "utf8")), inbox }, run, sightings),
        }),
      );
      server.middlewares.use("/__clips", clipsMiddleware({ dir: join(reelHome, "runs", "reel"), commit: currentCommit }));
      server.middlewares.use("/__layouts", async (_req, res) => {
        const names = await readdir(LAYOUTS).catch(() => [] as string[]);
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify(names.filter((name) => name.endsWith(".json")).map((name) => name.slice(0, -5))));
      });
      // Runs the world with no player and writes the start new games begin in (src/start.json).
      server.middlewares.use("/__warm", (req, res) => {
        if (req.method !== "POST") {
          res.statusCode = 405;
          res.end();
          return;
        }
        const minutes = Math.max(1, Math.min(600, Math.round(Number(new URL(req.url ?? "", "http://x").searchParams.get("minutes")) || 60)));
        const runner = fileURLToPath(new URL("./node_modules/vite-node/vite-node.mjs", import.meta.url));
        execFile(process.execPath, [runner, "src/profile/warm.ts", String(minutes), "1", "--ship"], { cwd: fileURLToPath(new URL(".", import.meta.url)), timeout: 30 * 60 * 1000 }, (error, stdout, stderr) => {
          res.statusCode = error ? 500 : 200;
          res.end(error ? String(stderr || error) : stdout);
        });
      });
      // The hull designer's mount places.
      server.middlewares.use("/__hulls", async (req, res) => {
        if (req.method !== "POST") {
          res.statusCode = 405;
          res.end();
          return;
        }
        try {
          let body = "";
          for await (const chunk of req) body += chunk;
          JSON.parse(body);
          await writeFile(HULLS_FILE, body);
          res.end("saved");
        } catch (error) {
          res.statusCode = 500;
          res.end(String(error));
        }
      });
      // The item designer's items, the program designer's programs, the faces page's cast, and the Minds page's rules.
      for (const [path, file] of [
        ["/__items", ITEMS_FILE],
        ["/__programs", PROGRAMS_FILE],
        ["/__cast", CAST_FILE],
        ["/__minds", MINDS_FILE],
      ] as const) {
        server.middlewares.use(path, async (req, res) => {
          // The file as it is on disk: its import is cached, since saving it reloads nothing.
          if (req.method === "GET") {
            try {
              const text = await readFile(file, "utf8");
              res.setHeader("Content-Type", "application/json");
              res.end(text);
            } catch (error) {
              res.statusCode = 404;
              res.end(String(error));
            }
            return;
          }
          if (req.method !== "POST") {
            res.statusCode = 405;
            res.end();
            return;
          }
          try {
            let body = "";
            for await (const chunk of req) body += chunk;
            JSON.parse(body);
            await writeFile(file, body);
            res.end("saved");
          } catch (error) {
            res.statusCode = 500;
            res.end(String(error));
          }
        });
      }
      server.middlewares.use("/__world", async (req, res) => {
        try {
          if (req.method === "GET") {
            const layout = new URL(req.url ?? "", "http://x").searchParams.get("layout");
            const file = layout && /^[\w-]+$/.test(layout) ? `${LAYOUTS}${layout}.json` : WORLD_FILE;
            res.setHeader("Content-Type", "application/json");
            res.end(await readFile(file, "utf8"));
            return;
          }
          if (req.method === "POST") {
            let body = "";
            for await (const chunk of req) body += chunk;
            JSON.parse(body);
            await writeFile(WORLD_FILE, body);
            res.end("saved");
            return;
          }
          res.statusCode = 405;
          res.end();
        } catch (error) {
          res.statusCode = (error as NodeJS.ErrnoException).code === "ENOENT" ? 404 : 500;
          res.end(String(error));
        }
      });
    },
  };
}

export default defineConfig({
  // Relative paths, so the built game works from any folder, such as a GitHub Pages project page.
  base: "./",
  plugins: [worldFile()],
  // Saving the layout or the hulls from a designer shouldn't reload the game under it: the
  // designer's draft is already in play, and the next start or build picks the file up.
  server: {
    watch: { ignored: ["**/src/designer/world.json", "**/src/designer/layouts/**", "**/src/start.json", "**/src/hulls.json", "**/src/items.json", "**/src/programs.json", "**/src/cast.json", "**/src/minds.json"] },
  },
  // Agent sessions keep worktrees under .claude/worktrees: their copies of the suite are not ours.
  test: {
    exclude: [...configDefaults.exclude, ".claude/**"],
    // Four at most: the longest file (pilot) sets a run's length anyway, and agents testing in
    // parallel worktrees each took a worker per core, starving one another into timeouts.
    maxWorkers: 4,
    // Limits are there to stop a hang, not to judge speed: vitest's own 5 s failed sound tests on a busy PC (Q-160).
    testTimeout: 30_000,
    setupFiles: ["src/testSetup.ts"],
  },
});
