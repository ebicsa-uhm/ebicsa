/**
 * Promotes a staged catalog refresh into the live files.
 * Run after all three syncs:  npx tsx courses/publish.ts
 *
 * Refuses (exit 1, live files untouched) unless courses/sync.ts,
 * courses/sync-gened.ts, and courses/gened.ts all completed for the same
 * supported term. See courses/staging.ts.
 */
import { publish } from './staging';

const result = publish();
if (!result.ok) {
  console.error(
    `NOT PUBLISHED — the previous complete snapshot is still live:\n` +
      result.errors.map((error) => `  - ${error}`).join('\n'),
  );
  process.exit(1);
}
console.log(`Published term ${result.term}: ${result.files.length} files promoted.`);
