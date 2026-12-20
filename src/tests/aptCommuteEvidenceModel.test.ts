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

import { findAptMatches } from '../housing/aptSearchMatches';
test('search keeps incomplete candidates visible but gives independent 100/80 commute cohorts', () => {
  const office = { label: 'test', address: '', coordinates: [37.5,127.0605] as [number,number] };
  const mk = (id: string, coordinates: [number,number]) => ({
    id, name:id, grades:Array.from({length:6}, () => ({ grade:4 as const, score:8 })), coordinates,
  });
  const all = findAptMatches({ minimum:0, maximum:200_000, workplaces:[{number:1,place:office}] },
    { directory:[mk('outside',[37.7,127.2]),mk('covered',[37.5,127.001]),mk('no-tier',[37.5,127.001])],
      prices:{outside:[['2026-12-01',59.9,199_000,4]],covered:[['2026-12-01',59.9,160_000,4]],'no-tier':[['2026-12-01',59.9,198_000,4]]} },
    { updatedOn:'2026-12-20', lines:['1'], stations:[[37.5,127],[37.5,127.06]], edges:[[0,1,0,420]] },
    undefined, { outside:{rank:1,name:'outside'}, covered:{rank:4,name:'covered'} });
  assert.deepEqual(all.map(r => [r.complex.id,r.commuteCohort,r.points.verifiedWeight]),
    [['covered','complete',100],['no-tier','complete',70],['outside','partial',80]]);
  assert.equal(all[2].points.commute,null);
  assert.equal(new Set(all.map(row => row.coverageMask)).size, 3);
});
