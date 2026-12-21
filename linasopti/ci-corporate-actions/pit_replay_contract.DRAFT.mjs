// GEN17 draft evidence preflight. Pure, offline and not wired to market data or trading.
// Never equate SSE emission, ex-date or a retrospective download with decision-time availability.
import { reconstructLineage } from './revision_lineage.mjs';

const utc = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,9}))?Z$/;
function timeKey(value) {
  const match = typeof value === 'string' && utc.exec(value);
  if (!match) return null;
  const ms = Date.parse(match[1] + 'Z');
  if (!Number.isFinite(ms) || new Date(ms).toISOString().slice(0, 19) !== match[1]) return null;
  return match[1] + '.' + (match[2] || '').padEnd(9, '0') + 'Z';
}
const nonempty = v => typeof v === 'string' && v.trim().length > 0;
const reference = v => v && nonempty(v.ref) && typeof v.sha256 === 'string' && /^[a-f0-9]{64}$/.test(v.sha256);

// Evidence references are presence checks, not independent validation of referenced bytes.
export function assessEvidence(manifest = {}) {
  const blockers = [];
  if (manifest.rawBasis !== 'AS_TRADED_UNADJUSTED') blockers.push('RAW_EXECUTION_BASIS_UNVERIFIED');
  if (manifest.signalBasis !== 'AS_OF_SPLIT_NORMALIZED') blockers.push('SIGNAL_PRICE_BASIS_UNVERIFIED');
  if (manifest.cashAccounting !== 'EXPLICIT_DIVIDEND_LEDGER') blockers.push('CASH_ACCOUNTING_UNVERIFIED');
  for (const [field, reason] of [
    ['rawSnapshot', 'RAW_SNAPSHOT_MISSING'],
    ['historicalVintages', 'HISTORICAL_VINTAGES_MISSING'],
    ['availabilityArchive', 'DECISION_TIME_AVAILABILITY_MISSING'],
    ['independentReconciliation', 'INDEPENDENT_EVENT_RECONCILIATION_MISSING'],
    ['coverage', 'COVERAGE_AND_RETENTION_MISSING'],
    ['dataRights', 'DATA_RIGHTS_UNVERIFIED'],
  ]) if (!reference(manifest[field])) blockers.push(reason);
  return {
    status: blockers.length ? 'BLOCKED_DATA' : 'READY_FOR_INDEPENDENT_REVIEW',
    blockers, pitVerified: false, researchAllowed: false,
    note: 'References must be independently verified against original bytes, provenance and required coverage; this draft cannot grant PIT clearance.'
  };
}

// A source observation has {event, observedAt, archive}. observedAt is the conservative
// time at which this exact version was archived, not the underlying SSE emission time.
// Only the observed prefix is handed to the existing lineage reducer. Missing observation
// metadata blocks rather than guessing; malformed known future payloads cannot alter a
// previously valid prefix. This is a draft replay helper, not a coverage or rights guarantee.
export function replayObservedPrefix(observations, caId, cutoff) {
  if (!Array.isArray(observations) || !nonempty(caId) || !timeKey(cutoff)) throw Error('INVALID_INPUT');
  const stop = reason => ({ status: 'REPLAY_BLOCKED', reason, state: null, pitVerified: false, researchAllowed: false });
  const limit = timeKey(cutoff), eligible = [];
  for (const row of observations) {
    // Reject unidentified records: they cannot safely be classified as unrelated.
    if (!row?.event?.ca || !nonempty(row.event.ca.id)) return stop('UNIDENTIFIED_EVENT');
    if (row.event.ca.id !== caId) continue;
    const known = timeKey(row.observedAt);
    if (!known || !reference(row.archive)) return stop('OBSERVATION_EVIDENCE_MISSING');
    if (known > limit) continue;
    const emitted = timeKey(row.event.at);
    if (!emitted || emitted > known) return stop('INVALID_EMISSION_OBSERVATION_ORDER');
    eligible.push({ ...row.event, at: row.observedAt });
  }
  const result = reconstructLineage(eligible, caId, cutoff);
  if (result.invalidCount || result.ambiguous || !result.hasInsert) return stop('INVALID_OR_INCOMPLETE_OBSERVED_PREFIX');
  return {
    status: 'OBSERVED_PREFIX_REPLAYED', state: result.state,
    deleted: result.deleted, applied: result.applied,
    pitVerified: false, researchAllowed: false,
    note: 'Replay describes only supplied observations; archive completeness and evidence authenticity remain unverified.'
  };
}
