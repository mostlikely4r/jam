/**
 * Runs in every test file (`setupFiles` in `vite.config.ts`): a turn of the event loop after each
 * test, so a file of many short sim runs can't add up to vitest's 60 s reply deadline (`breathe`
 * in `src/testing.ts` says why). A single test that runs long still gives way inside its own loop,
 * with `breatheNow`.
 */
import { afterEach } from "vitest";

// Not `breathe` itself: importing `src/testing.ts` would load the shipped world into every file.
afterEach(() => new Promise<void>((resolve) => setImmediate(resolve)));
