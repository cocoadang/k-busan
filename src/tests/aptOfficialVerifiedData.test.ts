import assert from 'node:assert/strict';
import test from 'node:test';
import { aptVerifiedComplexIdentity } from '../housing/aptOfficialComplexFacts';
import { reviewedAptSchoolGrade } from '../housing/aptReviewedSchoolRoutes';
import { scoreAptLocation } from '../housing/aptLocationScores';

test('verified K-apt household numbers replace the four conflicting import values', () => {
  for (const [id, homes, score, eligible] of [
    ['A48090113', 1551, 6, true],
    ['A41183816', 720, 2, false],
    ['A43772723', 1074, 4, true],
    ['A48772001', 398, 1, false],
  ] as const) {
    const verified = aptVerifiedComplexIdentity(id);
    assert.equal(verified?.homes, homes);
    assert.match(verified.source, /^https:\/\/www\.k-apt\.go\.kr\//);
    assert.equal(scoreAptLocation(Array.from({ length: 6 }, () => ({ grade: null })), homes, null)[2].score, score);
    assert.equal(homes >= 1000, eligible);
  }
});

test('duplicate reviewed passages are presented once without changing the adjacent-school result', () => {
  for (const [id, route, note] of [
    ['A10024479', '709동과 715동 사이의 관문초 방향 보행 연결로', 'Apt 배정 학교 자료와 단지 배치도를 대조했다.'],
    ['A10027920', '단지에 바로 이어지는 서울숭신초 후문 보행로', 'Apt 배정 학교 자료와 단지 지도를 대조했다.'],
  ] as const) {
    const school = reviewedAptSchoolGrade(id);
    assert.ok(school?.summary);
    assert.equal(school.summary.split(route).length, 2);
    assert.equal(school.summary.split(note).length, 2);
    assert.equal(school.crossings, 0);
    assert.equal(school.adjacentSchool, true);
    assert.equal(scoreAptLocation([...Array.from({ length: 5 }, () => ({ grade: null })), school], 1100, 10)[5].score, 10);
  }
});
