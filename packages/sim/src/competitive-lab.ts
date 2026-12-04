/** Competitive Lab: fail closed on incomplete card coverage, before any game runs. */
import type { DeckInput } from './context.js';
import { deckCoverage, type DeckCoverage } from './report.js';
import { simulate, type SimulateOptions, type SimulationResult } from './runner.js';

export function assertCompleteCoverage(decks: readonly DeckInput[]): DeckCoverage[] {
  const coverage = decks.map(deckCoverage);
  const incomplete = coverage.filter(c => c.covered !== c.total || c.approx.length || c.none.length);
  if (incomplete.length) {
    throw new Error('Incomplete simulation coverage: ' + incomplete.map(c =>
      c.deck + ' (' + c.covered + '/' + c.total + '): ' +
      [...c.approx, ...c.none].map(x => x.count + 'x ' + x.name).join(', ')
    ).join('; '));
  }
  return coverage;
}

/** Coverage is a necessary condition, not proof of perfect rules or human-quality play. */
export function simulateStrict(opts: SimulateOptions): SimulationResult {
  assertCompleteCoverage([opts.a, opts.b]);
  return simulate(opts);
}
