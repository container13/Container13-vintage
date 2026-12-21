import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { assessEvidence, replayObservedPrefix as replay } from './pit_replay_contract.DRAFT.mjs';

const id = 'SYNTH-DIV';
const orig = '2024-01-02T14:00:00Z', observed1 = '2024-01-02T14:03:00Z';
const cutoff = '2024-01-05T15:00:00Z';
const corrected = '2024-01-10T12:00:00Z', observed2 = '2024-01-10T12:05:00Z';
const archive = event => ({ref:'synthetic-fixture/'+event.event_id,sha256:createHash('sha256').update(JSON.stringify(event)).digest('hex')});
function row(event_id, at, observedAt, action, rate, target = id) {
  const event = {event_id, at, action, ca:{id:target, symbol:'TEST', ex_date:'2024-01-15', payable_date:'2024-01-25', rate}};
  return {event,observedAt,archive:archive(event)};
}
const insert = row('v1',orig,observed1,'insert','1.00');
const correction = row('v2',corrected,observed2,'update','0.80');
const fixture = [insert, correction];
// Independent fixture oracle: date ordering and monetary expectation, not the reducer.
assert.ok(Date.parse(orig) < Date.parse(observed1) && Date.parse(observed1) < Date.parse(cutoff));
assert.ok(Date.parse(cutoff) < Date.parse(corrected) && Date.parse(corrected) < Date.parse(observed2));
assert.equal(10 * Number(insert.event.ca.rate), 10);
assert.equal(10 * Number(correction.event.ca.rate), 8);

test('historical decision unchanged by future correction and input order', () => {
  const original = replay([insert],id,cutoff);
  assert.equal(original.state.rate,'1.00');
  assert.deepEqual(replay(fixture,id,cutoff),original);
  assert.deepEqual(replay([correction,insert],id,cutoff),original);
  assert.equal(original.pitVerified,false);
});
test('correction becomes visible precisely at observed cutoff, not emission', () => {
  assert.equal(replay(fixture,id,corrected).state.rate,'1.00');
  assert.equal(replay(fixture,id,'2024-01-10T12:04:59.999999999Z').state.rate,'1.00');
  assert.equal(replay(fixture,id,observed2).state.rate,'0.80');
});
test('missing observation is blocked even with valid provider emission', () => {
  const r = replay([{...insert, observedAt:undefined}],id,cutoff);
  assert.equal(r.reason,'OBSERVATION_EVIDENCE_MISSING');
  assert.equal(r.state,null);
});
test('missing archive proof is blocked', () => {
  assert.equal(replay([{...insert,archive:null}],id,cutoff).status,'REPLAY_BLOCKED');
});
test('observation cannot precede provider emission', () => {
  assert.equal(replay([{...insert,observedAt:'2024-01-02T13:59:59Z'}],id,cutoff).reason,'INVALID_EMISSION_OBSERVATION_ORDER');
});
test('invalid calendar date is blocked instead of normalized', () => {
  assert.throws(()=>replay(fixture,id,'2024-02-30T00:00:00Z'),/INVALID_INPUT/);
  assert.equal(replay([{...insert,observedAt:'2024-02-30T00:00:00Z'}],id,cutoff).status,'REPLAY_BLOCKED');
});
test('update-only historical chain fails closed', () => {
  assert.equal(replay([correction],id,observed2).reason,'INVALID_OR_INCOMPLETE_OBSERVED_PREFIX');
});
test('malformed future mutation does not contaminate earlier decision; blocks once observable', () => {
  const broken = row('v3',corrected,observed2,'unknown','99');
  assert.deepEqual(replay([insert,broken],id,cutoff),replay([insert],id,cutoff));
  assert.equal(replay([insert,broken],id,observed2).status,'REPLAY_BLOCKED');
});
test('conflicting duplicate within known prefix is rejected', () => {
  const conflict = row('v1',orig,observed1,'insert','9.00');
  assert.equal(replay([insert,conflict],id,cutoff).status,'REPLAY_BLOCKED');
});
test('future deletion affects only later observed state', () => {
  const del=row('v3','2024-01-11T12:00:00Z','2024-01-11T12:05:00Z','delete',null);
  assert.equal(replay([insert,del],id,cutoff).state.rate,'1.00');
  const after=replay([insert,del],id,del.observedAt);
  assert.equal(after.status,'OBSERVED_PREFIX_REPLAYED');
  assert.equal(after.deleted,true);
  assert.equal(after.state,null);
});
test('retrospective adjusted dataset cannot clear evidence gate', () => {
  const r=assessEvidence({rawBasis:'RETROSPECTIVELY_ADJUSTED',signalBasis:'LATEST_SNAPSHOT'});
  assert.equal(r.status,'BLOCKED_DATA');
  assert.equal(r.blockers.length,9);
  assert.equal(r.researchAllowed,false);
});
test('complete reference-shaped manifest is review-only, never certificate', () => {
  const proof=insert.archive;
  const r=assessEvidence({
    rawBasis:'AS_TRADED_UNADJUSTED',signalBasis:'AS_OF_SPLIT_NORMALIZED',cashAccounting:'EXPLICIT_DIVIDEND_LEDGER',
    rawSnapshot:proof,historicalVintages:proof,availabilityArchive:proof,independentReconciliation:proof,coverage:proof,dataRights:proof
  });
  assert.equal(r.status,'READY_FOR_INDEPENDENT_REVIEW');
  assert.deepEqual(r.blockers,[]);
  assert.equal(r.pitVerified,false);
  assert.equal(r.researchAllowed,false);
});
