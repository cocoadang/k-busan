import assert from 'node:assert/strict';
import test from 'node:test';
import { applyAptOfficialAssignedBoundary } from '../housing/aptOfficialAssignedBoundary';
import { aptOfficialSchoolZoneMatch } from '../housing/aptOfficialSchoolZoneMatch';
import { scoreAptLocation } from '../housing/aptLocationScores';

test('Guri school distances require the dated assignment and exact live compound outline', () => {
  for (const [id, parcel, homes, school, aptWay, metres, score] of [
    ['A10026043', '631-0', 1033, '갈매초등학교', 679154814, 44.720, 8],
    ['A10026867', '651-0', 1018, '갈매초등학교', 679155553, 29.999, 8],
    ['A10027267', '569-0', 1444, '산마루초등학교', 679174581, 176.615, 8],
    ['A10027574', '590-0', 1075, '산마루초등학교', 679174583, 277.529, 6],
  ] as const) {
    const c = { id, lawd: '41310', parcel, homes };
    const a = aptOfficialSchoolZoneMatch(c);
    const base = { grade: 2, label: school + ' · 공식 통학구역 · 경계 인근 또는 기준점 연결 추정 · 최단 보행망 500m · 횡단 미확인' } as const;
    const ref = 'https://www.openstreetmap.org/way/' + aptWay;
    const g = applyAptOfficialAssignedBoundary(c, base, a, ref);
    assert.equal(g.schoolDistanceMetres, metres);
    assert.equal(g.distanceBasis, 'boundary');
    assert.equal(scoreAptLocation([base, base, base, base, base, g], homes, 10)[5].score, score);
    assert.equal(applyAptOfficialAssignedBoundary(c, base, a), base);
    assert.equal(applyAptOfficialAssignedBoundary(c, base, a, ref + '0'), base);
    const w = { grade: 5, label: school + ' · 등록 출입구 기준 · 최단 보행망 20m' } as const;
    assert.equal(applyAptOfficialAssignedBoundary(c, w, a, ref), w);
  }
});
