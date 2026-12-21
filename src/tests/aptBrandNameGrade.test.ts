import assert from 'node:assert/strict';
import test from 'node:test';
import { aptBrandNameGrade } from '../housing/aptBrandNameGrade';
import { aptCatalogLocationGrades } from '../housing/aptCatalogFacts';
import { readAptLocationScore, scoreAptLocation } from '../housing/aptLocationScores';

test('Dongjak trademark scores distinguish an older builder from an active builder outside the top 100', () => {
  assert.equal(aptBrandNameGrade('성원상떼빌',undefined,undefined,'2001-10-01').score,1);
  assert.equal(aptBrandNameGrade('성원상떼빌',undefined,undefined,'2020-10-01').score,0);
  assert.equal(aptBrandNameGrade('동작상떼빌주상복합',undefined,'catalog-3b7333936d310ae4273acd33','2006-08-25').score,1);
  const grade=aptBrandNameGrade('동작협성휴포레시그니처아파트');
  assert.match(grade.label ?? '',/협성건설 · 288위/);
  assert.equal(grade.score,0);
});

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
  assert.equal(aptBrandNameGrade('송파꿈에그린아파트').score, 4);
  assert.equal(aptBrandNameGrade('삼성산주공3단지', '대한주택공사').score, 0);
});

test('established housing marks and verified former company names score across map and search', () => {
  const cases = [
    ['광명해모로이연', '한진중공업(주)', 'A42376401', '2015-09-01', 3],
    ['수원역 HAEMORO', undefined, 'catalog-e2a03b9ed955c01b142aab31', '2015-07-29', 3],
    ['한진그랑빌', '한진중공업 건설부문', undefined, '2001-05-04', 2],
    ['중앙하이츠3차아파트', undefined, 'catalog-6cfc036d541ed3e3f10f69ae', '1999-09-02', 1],
    ['센트럴하이츠', undefined, 'catalog-fb0a25a36f966a37ac8ee614', '2010-07-09', 1],
    ['광명월드메르디앙', undefined, 'catalog-f54e696bc1864db683ea946d', '2007-04-26', 1],
    ['신길삼성', undefined, 'catalog-d51dfe7596fc8a2d9c2b8f44', '1984-04-14', 7],
    ['신길삼성', '삼성종합건설(주)', undefined, '1984-04-14', 7],
    ['신길삼성래미안', '삼성물산', undefined, '2001-06-15', 10],
  ] as const;
  for (const [name, builder, id, approval, score] of cases) {
    assert.equal(aptBrandNameGrade(name, builder, id, approval).score, score, name);
    if (!builder) assert.equal(aptCatalogLocationGrades(550, approval, 2026, name, id)[0].score, score, name);
  }
  assert.equal(aptBrandNameGrade('한진아파트', '한진중공업 건설부문').score, 3);
  assert.equal(aptBrandNameGrade('중앙 아파트', '씨에이이앤씨(주)').score, 1);
  assert.equal(aptBrandNameGrade('월드메르디앙', '금호건설').score, 4);
  for (const [name, builder] of [['한진아파트', '한진건설'], ['중앙아파트', '중앙건설'],
    ['약수하이츠', undefined], ['월드아파트', undefined], ['센트럴하이츠', undefined], ['신길삼성', undefined]]) {
    assert.equal(aptBrandNameGrade(name, builder, undefined, '1984-04-14').score, 0, name);
  }
  assert.equal(aptBrandNameGrade('삼성아파트', '삼성종합건설', undefined, '2001-06-15').score, 0);
});

test('legacy trademarks and early Hillstate receive lower scores without adding display text', () => {
  const cases = [
    ['장안현대홈타운', '현대건설', '2003-10-28', 6],
    ['힐스테이트 홈타운', '현대건설', '2007-10-28', 6],
    ['목동힐스테이트', '현대건설', '2016-05-19', 8],
    ['북한산힐스테이트3차아파트', undefined, '2010-08-25', 8],
    ['파주대방노블랜드아파트(1차)', undefined, '2001-08-02', 3],
    ['쌍용예가', undefined, '2011-06-29', 4],
  ] as const;
  for (const [name, builder, approvalDate, score] of cases) {
    const grade = aptBrandNameGrade(name, builder, undefined, approvalDate);
    assert.equal(grade.score, score, name);
    assert.match(grade.source ?? '', /^https:\/\//);
    assert.equal(grade.label, undefined);
    assert.equal(grade.summary, undefined);
  }
  assert.equal(aptCatalogLocationGrades(1200, '2016-05-19', 2026, '목동힐스테이트')[0].score, 8);
  assert.equal(aptBrandNameGrade('힐스테이트신촌', '현대건설', undefined, '2020-08-04').score, 9);
  assert.equal(aptBrandNameGrade('힐스테이트신촌').score, 9);
  assert.equal(aptBrandNameGrade('힐스테이트신촌', undefined, undefined, 'unknown').score, 9);
  assert.equal(aptBrandNameGrade('래미안 e편한세상 꿈에그린').score, 10);
  assert.equal(aptBrandNameGrade('현대홈타운 푸르지오').score, 8);
});

test('closed historical contractors score one only with matching names and time evidence', () => {
  const grade = aptBrandNameGrade('정자상록마을우성', '(주)우성건설', undefined, '1994-06-29');
  assert.equal(grade.score, 1);
  assert.match(grade.source ?? '', /^https:\/\//);
  assert.equal(grade.label, undefined);
  assert.equal(aptBrandNameGrade('관악벽산블루밍', '벽산건설주식회사', undefined, '2005-06-30').score, 1);
  assert.equal(aptBrandNameGrade('가양7단지', '신화건설 외', undefined, '1992-07-05').score, 1);
  assert.equal(aptBrandNameGrade('샛별마을', '우성건설, 동보건설', undefined, '1994-06-29').score, 1);
  assert.equal(aptBrandNameGrade('샛별마을', '우성건설, 금호건설', undefined, '1994-06-29').score, 4);
  assert.equal(aptBrandNameGrade('우성아파트', '우성건설', undefined, '2019-03-01').score, 0);
  assert.equal(aptBrandNameGrade('우성아파트', '우성건설').score, 0);
  assert.equal(aptBrandNameGrade('벽산블루밍', '벽산엔지니어링', undefined, '2021-03-01').score, 0);
  assert.equal(aptBrandNameGrade('은하수벽산', '벽산개발', undefined, '1992-05-30').score, 1);
  assert.equal(aptBrandNameGrade('벽산개발아파트', '벽산개발', undefined, '2010-03-01').score, 0);
  assert.equal(aptBrandNameGrade('홈타운').score, 0);
});

test('verified catalog and search contractor records use the same rule', () => {
  const suyu = aptBrandNameGrade('수유벽산', '벽산건설(주)', 'A14207203', '1993-11-17');
  const suyu201 = aptCatalogLocationGrades(146, '1994-02-12', 2026, '수유벽산201아파트',
    'catalog-e27e9a39080b8bef84db75d6')[0];
  assert.equal(suyu.score, 1);
  assert.equal(suyu201.score, suyu.score);
  assert.equal(aptCatalogLocationGrades(146, '1994-02-12', 2026, '수유벽산201아파트', 'catalog-unknown')[0].score, 0);
  const seoul = aptBrandNameGrade('구로우성(1동)', undefined, 'catalog-a3683966c49cd6d7a08196bb', '1995-11-16');
  assert.equal(seoul.score, 1);
  assert.match(seoul.source ?? '', /OA-15818/);
  assert.equal(aptBrandNameGrade('수원성 중흥S-클래스', '중흥토건(주)', 'A10020288', '2026-01-01').score, 3);
});

test('documented historical builders score the exact complex with no additional display text', () => {
  const cases = [
    ['A10020422', '신천역에피트', 4],
    ['A10022907', '평촌 센텀퍼스트', 7],
    ['A10025010', '고덕 아르테온 아파트', 9],
    ['A10025039', '안산 라프리모', 8],
    ['catalog-65fbce84c68c2779a93d7b1d', '청계한신휴플러스', 3],
    ['catalog-3c52641af5fb62f9ebdca293', '북한산현대홈타운', 6],
  ] as const;
  for (const [id, name, score] of cases) {
    const grade = aptBrandNameGrade(name, undefined, id);
    assert.equal(grade.score, score, id);
    assert.match(grade.source ?? '', /^https:\/\//);
    assert.equal(grade.label, undefined);
    assert.equal(grade.summary, undefined);
    assert.deepEqual(aptCatalogLocationGrades(725, '2010-08-12', 2026, name, id)[0], grade);
    const ordinaryGrade = aptBrandNameGrade(name, undefined, 'other').score;
    assert.equal(ordinaryGrade, id.startsWith('catalog-') ? score : 0);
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
