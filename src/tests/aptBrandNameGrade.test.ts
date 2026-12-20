import assert from 'node:assert/strict';
import test from 'node:test';
import { aptBrandNameGrade } from '../housing/aptBrandNameGrade';
import { aptCatalogLocationGrades } from '../housing/aptCatalogFacts';
import { readAptLocationScore, scoreAptLocation } from '../housing/aptLocationScores';

test('name-based brand uses existing contractor brackets, spacing, and specific names first', () => {
  const cases = [
    ['과천자이', 9, '자이 · GS건설'],
    ['돈암삼성', 10, '삼성물산 시공'],
    ['종암 SK 아파트', 7, 'SK에코플랜트 시공'],
    ['서울숲 리버뷰 자 이', 9, '자이 · GS건설'],
    ['테스트 Xi', 9, '자이 · GS건설'],
    ['과천센트럴파크푸르지오 써밋', 8, '푸르지오 써밋 · 대우건설'],
    ['과천래미안센트럴스위트', 10, '래미안 · 삼성물산'],
    ['디 에이치 방배', 9, '디에이치 · 현대건설'],
    ['e-편한 세상', 7, 'e편한세상 · DL이앤씨'],
    ['인덕원더 샵센트럴', 7, '더샵 · 포스코이앤씨'],
    ['매탄위브하늘채', 4, '하늘채 · 코오롱글로벌'],
    ['강남한양수자인', 3, '수자인 · BS한양'],
    ['길음뉴타운 경남아너스빌', 2, '경남아너스빌 · 경남기업'],
    ['테스트 자이르네', 2, '자이르네 · 자이에스앤디'],
    ['테스트 SK VIEW 롯데캐슬', 7, '롯데캐슬 · 롯데건설'],
  ] as const;
  for (const [name, score, label] of cases) {
    const grade = aptBrandNameGrade(name);
    assert.equal(readAptLocationScore(grade), score, name);
    assert.match(grade.label ?? '', new RegExp('^' + label));
    assert.deepEqual(aptCatalogLocationGrades(543,'2018-07-25',2026,name)[0], grade);
  }
});

test('mixed brands use the strongest named brand, never sum and ignore same developer duplicates', () => {
  assert.equal(aptBrandNameGrade('래미안 e편한세상').score, 10);
  assert.equal(aptBrandNameGrade('e편한세상 래미안').score, 10);
  assert.match(aptBrandNameGrade('래미안 e편한세상').summary ?? '', /여러 브랜드/);
  assert.equal(aptBrandNameGrade('대우건설 푸르지오써밋').summary, undefined);
});

test('documented consortium names use the best ranked registered builder', () => {
  assert.equal(aptBrandNameGrade('과천 위버필드 아파트').score, 7);
  assert.match(aptBrandNameGrade('과천위버필드').label ?? '', /롯데건설·SK에코플랜트 공동시공/);
  assert.equal(aptBrandNameGrade('올림픽파크포레온', '대우건설, 현대산업개발, 현대건설, 롯데건설').score, 9);
  assert.equal(aptBrandNameGrade('도화현대1차아파트', '현대건설, 현대건설(주)').score, 9);
});

test('registered single contractors and legacy trademarks fill brand-score gaps', () => {
  assert.equal(aptBrandNameGrade('석관두산', '두산건설').score, 4);
  assert.equal(aptBrandNameGrade('전농SK', 'SK건설').score, 7);
  assert.equal(aptBrandNameGrade('옥수삼성', '삼성물산(주)').score, 10);
  assert.equal(aptBrandNameGrade('송파꿈에그린아파트').score, 6);
  assert.equal(aptBrandNameGrade('삼성산주공3단지', '대한주택공사').score, 0);
});

test('documented historical builders score the exact complex with no additional display text', () => {
  const cases = [
    ['A10020422', '신천역에피트', 4],
    ['A10022907', '평촌 센텀퍼스트', 7],
    ['A10025010', '고덕 아르테온 아파트', 9],
    ['A10025039', '안산 라프리모', 8],
    ['catalog-65fbce84c68c2779a93d7b1d', '청계한신휴플러스', 4],
    ['catalog-3c52641af5fb62f9ebdca293', '북한산현대홈타운', 9],
  ] as const;
  for (const [id, name, score] of cases) {
    const grade = aptBrandNameGrade(name, undefined, id);
    assert.equal(grade.score, score, id);
    assert.match(grade.source ?? '', /^https:\/\//);
    assert.equal(grade.label, undefined);
    assert.equal(grade.summary, undefined);
    assert.deepEqual(aptCatalogLocationGrades(725, '2010-08-12', 2026, name, id)[0], grade);
    assert.equal(aptBrandNameGrade(name, undefined, 'other').score, 0);
  }
});

test('unbranded names are explicit zero and stay zero through shared scoring', () => {
  for (const name of ['과천주공', '센트럴파크 써밋', '현대아파트', '삼성아파트', '자이언트빌', '산본 리버뷰']) {
    const grade = aptBrandNameGrade(name);
    const normal = Array.from({length:6}, () => ({grade:null}));
    assert.equal(grade.score,0,name);
    assert.equal(scoreAptLocation([grade,...normal.slice(1)], 1000, 15)[0].score,0,name);
  }
});
