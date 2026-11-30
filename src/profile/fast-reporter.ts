/**
 * The guard on `npm run test:fast` (S-88): the fast suite is meant for pure logic and a second
 * or two in all, but a new suite that runs the sim for minutes slips in unnoticed, since the list
 * in `package.json` names what to leave out. This names every file that took longer than a
 * pure-logic suite should, so the next run of `test:fast` shows what to add to that list.
 */
import { relative } from "node:path";
import type { Reporter, TestModule } from "vitest/node";

/** A file slower than this, in milliseconds, isn't pure logic: pure-logic files take about a second under a full run's load. */
const SLOW_MS = 2000;

export default class FastReporter implements Reporter {
  onTestRunEnd(modules: ReadonlyArray<TestModule>): void {
    const slow = modules
      .map((module) => ({ file: relative(process.cwd(), module.moduleId), ms: module.diagnostic().duration }))
      .filter((each) => each.ms > SLOW_MS)
      .sort((a, b) => b.ms - a.ms);
    if (slow.length === 0) return;
    console.log(`\ntest:fast: ${slow.length} file(s) over ${SLOW_MS / 1000} s; add them to the exclude list in package.json if they run the sim:`);
    for (const each of slow) console.log(`  ${each.file}  ${(each.ms / 1000).toFixed(1)} s`);
  }
}
