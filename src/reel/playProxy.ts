/**
 * The dev server's `/__play` (`docs/demo-reel-plan.md`, step 4): the reel's Pass, Comment and Undo,
 * passed on to vibeview, which keeps `PLAY.md` and commits it. The reel can't call vibeview itself
 * from the game's origin. Runs in the dev server only (`vite.config.ts`); never in the game.
 *
 * GET gives `PLAY.md` as the main checkout has it (vibeview serves that folder, also when the game
 * runs from a worktree) with its version, and whether vibeview answers. POST forwards `pass`, `off`
 * and `reopen` only, from the page's own origin only.
 */
import { createHash } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";

/** The ops the reel may send: an item passed, commented on, or reopened by Undo. */
export type ReelOp = { baseVersion: string; id: string } & ({ op: "pass" } | { op: "reopen" } | { op: "off"; text: string });

/** What GET answers. */
export interface PlayState {
  /** `PLAY.md`, or null with none. */
  text: string | null;
  /** Its version as vibeview counts them, for the next op's `baseVersion`. */
  version: string;
  /** Whether vibeview answered, and why not when it didn't. */
  vibeview: boolean;
  why: string | null;
}

/** A request as the checks see it. */
export interface PlayRequest {
  method: string;
  /** The `Origin` header, the `Host` header, `Sec-Fetch-Site` and `Content-Type`, as sent. */
  origin: string | undefined;
  host: string | undefined;
  fetchSite: string | undefined;
  contentType: string | undefined;
  body: string;
}

const PLAY_ID = /^P-\d+$/;

/** vibeview's version of a file: the first 16 hex of its sha256. */
export function playVersion(text: string | null): string {
  return text === null ? "none" : createHash("sha256").update(Buffer.from(text, "utf8")).digest("hex").slice(0, 16);
}

/** Whether a request comes from the game's own page, not from another site or a bare script. */
export function fromOwnPage(request: { origin: string | undefined; host: string | undefined; fetchSite: string | undefined }): boolean {
  const { origin, host, fetchSite } = request;
  const sameOrigin = origin !== undefined && host !== undefined && (origin === `http://${host}` || origin === `https://${host}`);
  return sameOrigin && (fetchSite === undefined || fetchSite === "same-origin");
}

/**
 * Whether a POST may go on to vibeview, and the op to send, rebuilt from only the fields it needs.
 * It must come from the page's own origin, be JSON, and be one of the three ops on a play item.
 */
export function checkPost(request: PlayRequest): { op: ReelOp } | { status: number; error: string } {
  if (request.method !== "POST") return { status: 405, error: "GET or POST only" };
  if (!fromOwnPage(request)) return { status: 403, error: "only from the game's own page" };
  if (!(request.contentType ?? "").startsWith("application/json")) return { status: 415, error: "expected application/json" };
  let sent: Record<string, unknown>;
  try {
    sent = JSON.parse(request.body);
  } catch {
    return { status: 400, error: "bad JSON" };
  }
  if (!sent || typeof sent !== "object") return { status: 400, error: "bad JSON" };
  const { op, id, baseVersion, text } = sent;
  if (typeof id !== "string" || !PLAY_ID.test(id) || typeof baseVersion !== "string") return { status: 400, error: "needs a play id and a baseVersion" };
  if (op === "pass" || op === "reopen") return { op: { op, id, baseVersion } };
  if (op === "off" && typeof text === "string" && text.trim()) return { op: { op, id, baseVersion, text: text.trim() } };
  return { status: 400, error: "pass, off (with text) or reopen only" };
}

export interface ProxyOptions {
  /** vibeview's address and this project's id there. */
  vibeview: string;
  project: string;
  /** Reads `PLAY.md` from the main checkout, or null with none. */
  readPlay: () => Promise<string | null>;
  /** The network, for tests. */
  fetch?: typeof fetch;
}

/** GET: the play file, its version, and whether vibeview is there to take a Pass. */
export async function playState(options: ProxyOptions): Promise<PlayState> {
  const text = await options.readPlay();
  const send = options.fetch ?? fetch;
  try {
    const answer = await send(`${options.vibeview}/api/projects/${encodeURIComponent(options.project)}`, { signal: AbortSignal.timeout(2000) });
    if (!answer.ok) return { text, version: playVersion(text), vibeview: false, why: `vibeview answered ${answer.status}` };
    const view = (await answer.json()) as { play?: { version?: string | null } };
    return { text, version: view.play?.version ?? playVersion(text), vibeview: true, why: null };
  } catch {
    return { text, version: playVersion(text), vibeview: false, why: "vibeview isn't running" };
  }
}

/** POST: a checked op on to vibeview. Its answer comes back as it is, a conflict included. */
export async function forward(options: ProxyOptions, request: PlayRequest): Promise<{ status: number; body: string }> {
  const checked = checkPost(request);
  if ("error" in checked) return { status: checked.status, body: JSON.stringify({ error: checked.error }) };
  const send = options.fetch ?? fetch;
  try {
    const answer = await send(`${options.vibeview}/api/projects/${encodeURIComponent(options.project)}/play`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-vibeview": "1" },
      body: JSON.stringify(checked.op),
      signal: AbortSignal.timeout(15000),
    });
    return { status: answer.status, body: await answer.text() };
  } catch {
    return { status: 503, body: JSON.stringify({ error: "vibeview isn't running" }) };
  }
}

/** The middleware `vite.config.ts` mounts at `/__play`. */
export function playMiddleware(options: ProxyOptions) {
  return async (req: IncomingMessage, res: ServerResponse) => {
    res.setHeader("Content-Type", "application/json");
    try {
      if (req.method === "GET") {
        res.end(JSON.stringify(await playState(options)));
        return;
      }
      let body = "";
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 100_000) break;
      }
      const header = (name: string) => {
        const value = req.headers[name];
        return Array.isArray(value) ? value[0] : value;
      };
      const answer = await forward(options, {
        method: req.method ?? "",
        origin: header("origin"),
        host: header("host"),
        fetchSite: header("sec-fetch-site"),
        contentType: header("content-type"),
        body,
      });
      res.statusCode = answer.status;
      res.end(answer.body);
    } catch (error) {
      res.statusCode = 500;
      res.end(JSON.stringify({ error: String(error) }));
    }
  };
}
