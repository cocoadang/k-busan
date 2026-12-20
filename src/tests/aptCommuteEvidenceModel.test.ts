import assert from 'node:assert/strict';
import test from 'node:test';
import { aptCommutePlanner } from '../housing/aptTransitRouting';
import { aptPriorityBreakdown, rankingAptCommuteScore, verifiedAptCommuteScore } from '../housing/aptWorkplaceRanking';
test('versioned network path contributes only complete evidence, without claiming measured status', () => {
  const plan = aptCommutePlanner({ updatedOn: '2026-12-20', lines: ['1'], stations: [[37.5,127],[37.5,127.06]], edges: [[0,1,0,420]] }, [[37.5,127.0605]]);
  const [r] = plan([37.5,127.001]);
  assert.ok(r);
  assert.equal(r.estimate?.networkEdition, '2026-12-20');
  assert.equal(verifiedAptCommuteScore(r), null);
  assert.ok(rankingAptCommuteScore(r));
  assert.equal(rankingAptCommuteScore({ ...r, duration: undefined }), null);
  assert.equal(rankingAptCommuteScore({ ...r, minutes: r.minutes + 1 }), null);
  assert.equal(rankingAptCommuteScore({ ...r, estimate: undefined }), null);
  assert.equal(aptPriorityBreakdown([r], 180_000, [0,200_000], [7,7,7,7,7,7], 2).verifiedWeight, 100);
  const [outside] = plan([37.7,127.2]);
  assert.equal(outside, null);
  assert.equal(aptPriorityBreakdown([outside], 180_000, [0,200_000], [7,7,7,7,7,7], 2).verifiedWeight, 80);
});
