/** The dev server's `/__play` (`docs/demo-reel-plan.md`, step 4): only three ops, only from the page's own origin. */
import { describe, expect, it } from "vitest";
import { checkPost, forward, playState, playVersion, type PlayRequest, type ProxyOptions } from "./playProxy";

const HOST = "localhost:5173";
function post(body: unknown, changes: Partial<PlayRequest> = {}): PlayRequest {
  return { method: "POST", origin: `http://${HOST}`, host: HOST, fetchSite: "same-origin", contentType: "application/json", body: JSON.stringify(body), ...changes };
}

/** A pretend vibeview that records what reaches it. */
function vibeview(status = 200, answer: unknown = { ok: true }) {
  const sent: { url: string; init?: RequestInit }[] = [];
  const fake = (async (url: string, init?: RequestInit) => {
    sent.push({ url, init });
    return new Response(JSON.stringify(answer), { status });
  }) as typeof fetch;
  const options: ProxyOptions = { vibeview: "http://127.0.0.1:4870", project: "space-game", readPlay: async () => "# Play\n", fetch: fake };
  return { sent, options };
}

describe("/__play", () => {
  it("forwards pass, reopen and off, rebuilt from only the fields they need, with vibeview's header", async () => {
    const { sent, options } = vibeview();
    for (const op of [
      { op: "pass", id: "P-3", baseVersion: "abc", extra: "dropped" },
      { op: "reopen", id: "P-3", baseVersion: "abc" },
      { op: "off", id: "P-3", baseVersion: "abc", text: " too dim " },
    ]) {
      expect((await forward(options, post(op))).status).toBe(200);
    }
    expect(sent.map((call) => call.url)).toEqual(Array(3).fill("http://127.0.0.1:4870/api/projects/space-game/play"));
    expect(sent.map((call) => JSON.parse(String(call.init!.body)))).toEqual([
      { op: "pass", id: "P-3", baseVersion: "abc" },
      { op: "reopen", id: "P-3", baseVersion: "abc" },
      { op: "off", id: "P-3", baseVersion: "abc", text: "too dim" },
    ]);
    expect((sent[0].init!.headers as Record<string, string>)["x-vibeview"]).toBe("1");
  });

  it("refuses any other op, a bad id, and an off with no text, and sends nothing on", async () => {
    const { sent, options } = vibeview();
    for (const op of [
      { op: "add", id: "P-3", baseVersion: "abc", item: {} },
      { op: "pass", id: "Q-3", baseVersion: "abc" },
      { op: "pass", id: "P-3" },
      { op: "off", id: "P-3", baseVersion: "abc", text: "  " },
    ]) {
      expect((await forward(options, post(op))).status).toBe(400);
    }
    expect(sent).toEqual([]);
  });

  it("refuses another origin, no origin, a cross-site fetch, and a body that isn't JSON", () => {
    const op = { op: "pass", id: "P-3", baseVersion: "abc" };
    expect(checkPost(post(op, { origin: "http://evil.example" }))).toMatchObject({ status: 403 });
    expect(checkPost(post(op, { origin: undefined }))).toMatchObject({ status: 403 });
    expect(checkPost(post(op, { fetchSite: "cross-site" }))).toMatchObject({ status: 403 });
    expect(checkPost(post(op, { contentType: "text/plain" }))).toMatchObject({ status: 415 });
    expect(checkPost(post(op, { body: "{" }))).toMatchObject({ status: 400 });
    expect(checkPost(post(op, { method: "PUT" }))).toMatchObject({ status: 405 });
    expect(checkPost(post(op))).toEqual({ op });
  });

  it("passes a conflict back as it is, so the page can read again and retry", async () => {
    const { options } = vibeview(409, { ok: false, error: "conflict" });
    const answer = await forward(options, post({ op: "pass", id: "P-3", baseVersion: "old" }));
    expect(answer.status).toBe(409);
    expect(JSON.parse(answer.body).error).toBe("conflict");
  });

  it("says when vibeview isn't there, and still gives the play file with vibeview's own version of it", async () => {
    const down: ProxyOptions = {
      vibeview: "http://127.0.0.1:1",
      project: "space-game",
      readPlay: async () => "# Play\n",
      fetch: (async () => {
        throw new Error("refused");
      }) as typeof fetch,
    };
    const state = await playState(down);
    expect(state).toMatchObject({ text: "# Play\n", vibeview: false });
    expect(state.version).toBe(playVersion("# Play\n"));
    expect(playVersion("# Play\n")).toMatch(/^[0-9a-f]{16}$/);
    expect((await forward(down, post({ op: "pass", id: "P-3", baseVersion: "x" }))).status).toBe(503);
    const { options } = vibeview(200, { play: { version: "v1" } });
    expect(await playState(options)).toMatchObject({ vibeview: true, version: "v1" });
  });
});
