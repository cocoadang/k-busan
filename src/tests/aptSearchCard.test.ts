import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ApartmentBudgetSearch, { ApartmentFacts, LocationRadar, LocationScoreEvidence, aptCompletionYearLabel, ApartmentSearchResultCard, MapSearchCandidates, RepresentativeSchoolDetail, SchoolEnrollmentNote, type Complex } from '../../apps/apt/screens/ApartmentBudgetSearch';
import { findAptMatches, type SearchQuery } from '../housing/aptSearchMatches';
import type { AptCommute, AptTransitNetwork } from '../housing/aptTransitRouting';
import { aptSchoolEnrollmentNotice } from '../housing/aptSchoolEnrollmentNotice';
import { reviewedAptSchoolAssignment, reviewedAptSchoolGrade } from '../housing/aptReviewedSchoolRoutes';
import { applyAptRepresentativeSchoolDistance } from '../housing/aptRepresentativeSchoolDistance';

const complex: Complex = {
  approvalDate: '1999-04-30',
  id: 'A10026207', name: '서울숲리버뷰자이아파트', dong: '행당동', district: '성동구',
  region: '서울', livingArea: '왕십리행당', address: '', homes: 1034,
  coordinates: [37.55, 127.04],
  grades: [9, 6, 4, 7, 5, 6].map(score => ({ score, grade: 4 })),
};

const workplaces: SearchQuery['workplaces'] = [
  { number: 1, place: { label: '가상 회사 1', address: '', coordinates: [37.57, 127.04] } },
  { number: 2, place: { label: '가상 회사 2', address: '', coordinates: [37.4, 127.1] } },
];
const route: AptCommute = { source: 'kakao', mode: 'rail', km: 6.5, minutes: 38, transfers: 0, boardings: {rail: 1, bus: 0},
  duration: { walking: 10, rail: 11, transfer: 0, waiting: 4 } };

function render(offices: SearchQuery['workplaces'], routes: (AptCommute | null)[] = [], tierRank?: number, network?: AptTransitNetwork, area = 59.97) {
  const [match] = findAptMatches({ minimum: 0, maximum: 250000, workplaces: offices },
    { directory: [complex], prices: { [complex.id]: [['2026-12-01', area, 228000, 8]] } }, network,
    new Map([[complex.id, routes]]), tierRank === undefined ? undefined : { [complex.id]: {name:'왕십리', rank:tierRank} });
  return renderToStaticMarkup(createElement(ApartmentSearchResultCard, {
    match, rank: 1, workplaces: offices,
  }));
}

test('search cards show completion year beside the household count', () => {
  assert.equal(aptCompletionYearLabel('1999-04-30'), '1999년 준공');
  assert.equal(aptCompletionYearLabel(null), null);
  assert.match(render([]), /세대 · 1999년 준공/);
  assert.doesNotMatch(render([]), /년 경과/);
});

test('search card shows price and area, score and concise commute lines without repeated sale or school details', () => {
  const html = render(workplaces, [route, { ...route, km: 27.2, minutes: 63, transfers: 1, boardings: {rail: 2, bus: 0} }], 2.7);
  assert.doesNotMatch(html, /<(details|summary)\b/);
  assert.match(html, /22억 8,000만 원/);
  assert.doesNotMatch(html, /왕십리행당 생활권/);
  assert.match(html, /전용 59\.97㎡/);
  assert.doesNotMatch(html, /<time|실거래|2026-12-01/);
  assert.match(html, /view=map&amp;complex=A10026207&amp;area=59.97/);
  assert.match(html, /aria-label="종합 [\d.]+점"/);
  assert.match(html, /급지<\/dt>.*가격<\/dt>.*통근<\/dt>.*육각형<\/dt>/);
  assert.match(html, /회사 1.*약 38분.*지하철.*회사 2.*약 63분.*지하철/);
  assert.doesNotMatch(html, /6\.5km|27\.2km|승차 11분|대기 4분|환승 없음|환승 1회|통근 40\.5점/);
  assert.doesNotMatch(html, /[−-]\d+(?:\.\d+)?점|탑승 감점/);
  assert.match(html, /aria-label="브역대신평초 6각형:[^"]*초등학교 6\/10"/);
  assert.match(html, /<text[^>]*>초 6<\/text>/);
  assert.doesNotMatch(html, /<dt[^>]*>초등학교<\/dt>/);
});

test('finder rounds only the displayed exclusive area, not its map selection value', () => {
  const html = render([], [], undefined, undefined, 59.9745);
  assert.match(html, /전용 59\.97㎡/);
  assert.match(html, /view=map&amp;complex=A10026207&amp;area=59\.9745/);
  assert.doesNotMatch(html, /전용 59\.9745㎡/);
});

test('an unknown commute is omitted and no workplace shows only applicable scores', () => {
  const partial = render(workplaces, [route, null]);
  assert.doesNotMatch(partial, /회사 2|경로 미확인/);
  assert.match(partial, /확인 항목 배점 60점/);
  assert.doesNotMatch(partial, /급지<\/dt>/);
  const html = render([]);
  assert.doesNotMatch(html, /회사별 통근|통근<\/dt>/);
  assert.match(html, /6각형:.*초등학교 6\/10/);
});

test('an incomplete provider result keeps concise time and mode but no commute points', () => {
  const html = render(workplaces, [{ ...route, boardings: undefined }, null], undefined, {
    updatedOn: '', stations: [[37.55, 127.04], workplaces[1].place.coordinates],
    lines: [], edges: [[0, 1, 0]],
  });
  assert.match(html, /약 38분/);
  assert.doesNotMatch(html, /지하철 · 추정/);
  assert.doesNotMatch(html, /환승 없음|승차 횟수 미확인|점수 제외|6\.5km/);
  assert.doesNotMatch(html, /통근<\/dt>/);
  assert.match(html, /확인 항목 배점 50점/);
  assert.doesNotMatch(html, /통근 [0-9.]+점/);
});

test('provider time from a substituted complex center is still shown but does not score', () => {
  const html = render(workplaces, [{ ...route, centerFallback: true }, null]);
  assert.match(html, /약 38분/);
  assert.doesNotMatch(html, /지하철 · 추정/);
  assert.doesNotMatch(html, /단지 중심점 기준|점수 제외/);
  assert.doesNotMatch(html, /통근<\/dt>/);
  assert.match(html, /확인 항목 배점 50점/);
});

test('a verified individual trip remains concise when it cannot enter the common ranking', () => {
  const price = ['2026-12-01', 59.97, 228000, 8] as const;
  const second = { ...complex, id: 'A10026208', name: '비교 단지' };
  const matches = findAptMatches({ minimum: 0, maximum: 250000, workplaces },
    { directory: [complex, second], prices: { [complex.id]: [[...price]], [second.id]: [[...price]] } },
    null, new Map([[complex.id, [route, null]]]));
  const match = matches.find(m => m.complex.id === complex.id)!;
  const html = renderToStaticMarkup(createElement(ApartmentSearchResultCard, { match, rank: 1, workplaces }));
  assert.match(html, /약 38분.*지하철/);
  assert.doesNotMatch(html, /통근 40\.5점|순위 미반영/);
  assert.doesNotMatch(html, /통근<\/dt>/);
  assert.match(html, /확인 항목 배점 50점/);
});

test('school reference and official assignment remain on the map but not duplicated on search cards', () => {
  for (const [id, parcel, homes, visible, hidden] of [
    ['A10020620', '683-0', 2633, '247m', '503m'],
    ['A10025188', '487-22', 1774, '229m', '407m'],
  ] as const) {
    const notice = aptSchoolEnrollmentNotice({ id, lawd: '41430', parcel, homes }, 2027);
    const grade = applyAptRepresentativeSchoolDistance(id, { grade: 2, label: '최단 보행망 503m 추정' }, notice);
    const candidate: Complex = { ...complex, id, homes, schoolEnrollment2027: notice, grades: [...complex.grades.slice(0, 5), grade] };
    const [match] = findAptMatches({ minimum: 0, maximum: 250000, workplaces: [] },
      { directory: [candidate], prices: { [id]: [['2026-12-01', 59.97, 228000, 8]] } });
    const search = renderToStaticMarkup(createElement(ApartmentSearchResultCard, { match, rank: 1, workplaces: [] }));
    const marketDetail = renderToStaticMarkup(createElement('div', null,
      createElement(SchoolEnrollmentNote, { notice, representative:grade }), createElement(RepresentativeSchoolDetail, { grade, notice })));
    assert.doesNotMatch(search, /대표 초등학교|공식 학구도|교육지원청 통학구역 안내|247m|229m/);
    for (const html of [marketDetail]) {
      assert.equal(html.split(visible).length - 1, 1);
      assert.ok(!html.includes(hidden));
      assert.match(html, /공식 학구도|교육지원청 통학구역 안내/);
      if (id === 'A10025188') {
        assert.match(html, /주소별 배정이 다릅니다.*인덕원초 · 229m/);
        assert.doesNotMatch(html, /포일초/);
      }
    }
  }
});

test('Gracium preserves its dated split assignment separately from the single estimated distance', () => {
  const id = 'A10025263';
  const reviewed = reviewedAptSchoolAssignment(id);
  const grade = reviewedAptSchoolGrade(id);
  assert.ok(reviewed);
  assert.ok(grade);
  assert.deepEqual(reviewed.zones.map(z => z.zoneId), ['Z000100260', 'Z000100267']);
  assert.equal(reviewedAptSchoolAssignment('A10025010'), undefined);
  const candidate: Complex = { ...complex, id, reviewedSchoolAssignment: reviewed,
    grades: [...complex.grades.slice(0, 5), grade] };
  const [match] = findAptMatches({ minimum: 0, maximum: 250000, workplaces: [] },
    { directory: [candidate], prices: { [id]: [['2026-12-01', 59.97, 228000, 8]] } });
  const search = renderToStaticMarkup(createElement(ApartmentSearchResultCard, { match, rank: 1, workplaces: [] }));
  const marketDetail = renderToStaticMarkup(createElement('div', null,
    createElement(SchoolEnrollmentNote, { reviewed, representative:grade }), createElement(RepresentativeSchoolDetail, { grade })));
  assert.doesNotMatch(search, /서울고덕초등학교|66m|주소별 배정이 다릅니다/);
  for (const html of [marketDetail]) {
    assert.match(html, /2026\.09\.20 학구도 기준\) · 주소별 배정이 다릅니다/);
    assert.doesNotMatch(html, /서울강덕초/);
    assert.match(html, /서울고덕초등학교 · 66m/);
    assert.equal(html.split('66m').length - 1, 1);
    assert.doesNotMatch(html, /359m|2027학년도|선택 가능|32개 동|21개 동/);
  }
});

test('ranking hides unavailable score components and does not add school detail to results', () => {
  const schoolGrade = { grade: 4, score: 8, label: '학교 · 경계 직선거리 247m' };
  const a: Complex = {...complex, grades: [...complex.grades.slice(0,5),schoolGrade]};
  const b: Complex = {...complex,id:'empty',grades:[...complex.grades.slice(0,5),{grade:null,score:null}]};
  const listing = ['2026-12-01',59.97,228000,8] as const;
  const visible = findAptMatches({minimum:0,maximum:250000,workplaces:[]},
    {directory:[a,b],prices:{[a.id]:[[...listing]],[b.id]:[[...listing]]}}).find(row=>row.complex.id===a.id)!;
  const html = renderToStaticMarkup(createElement(ApartmentSearchResultCard, {match:visible,rank:1,workplaces:[]}));
  assert.match(html, /확인 항목 배점 46.7점/);
  assert.doesNotMatch(html, /초등학교 [^"]*\/10|<text[^>]*>초 |급지<\/dt>|미확인/);
  assert.doesNotMatch(html, /학교 · 247m/);
  assert.doesNotMatch(html, /직선거리|거리 출처/);

  const unknown: Complex = {...complex,grades:complex.grades.map(()=>({grade:null,score:null}))};
  const [priceOnly] = findAptMatches({minimum:0,maximum:Infinity,workplaces},
    {directory:[unknown],prices:{[unknown.id]:[[...listing]]}});
  const priceCard = renderToStaticMarkup(createElement(ApartmentSearchResultCard, {match:priceOnly,rank:1,workplaces}));
  assert.match(priceCard, /1위/);
  assert.match(priceCard, /aria-label="확인 점수 30점, 확인 항목 배점 30점"/);
  assert.match(priceCard, /가격<\/dt><dd[^>]*>30점/);
  assert.match(priceCard, /검색 결과의 최고 매매가/);
  assert.doesNotMatch(priceCard, /6각형|경로 미확인|미확인/);
});

test('school detail does not mislabel a legacy combined school string as one representative', () => {
  const both = {grade:3,label:'학교1초등학교 / 학교2초등학교 · 직선거리 100m'};
  assert.equal(renderToStaticMarkup(createElement(RepresentativeSchoolDetail,{grade:both})), '');
});

test('a missing or mismatched representative preserves one verified single assignment, never guesses a split assignment',()=>{
  const base = reviewedAptSchoolAssignment('A10025263')!;
  const single = {...base,coverage:'single-zone' as const,zones:base.zones.slice(0,1)};
  const legacy={grade:3,label:'서울고덕초등학교 · 보행망 66m 추정'};
  const reviewedHtml=renderToStaticMarkup(createElement('div',null,
    createElement(SchoolEnrollmentNote,{reviewed:single,representative:legacy}),
    createElement(RepresentativeSchoolDetail,{reviewed:single,grade:legacy})));
  assert.match(reviewedHtml,/서울강덕초등학교/);
  assert.doesNotMatch(reviewedHtml,/서울고덕초등학교|66m/);
  const splitHtml=renderToStaticMarkup(createElement(SchoolEnrollmentNote,{reviewed:base}));
  assert.match(splitHtml,/주소별 배정이 다릅니다/);
  assert.doesNotMatch(splitHtml,/서울강덕초등학교|서울고덕초등학교/);
  const notice=aptSchoolEnrollmentNotice({id:'A10020620',lawd:'41430',parcel:'683-0',homes:2633},2027);
  const noticeHtml=renderToStaticMarkup(createElement('div',null,
    createElement(SchoolEnrollmentNote,{notice,representative:legacy}),
    createElement(RepresentativeSchoolDetail,{notice,grade:legacy})));
  assert.match(noticeHtml,/내손초등학교/);
  assert.doesNotMatch(noticeHtml,/서울고덕초등학교|66m/);
});

test('the finder form opens with one workplace and a closed location menu', () => {
  const html = renderToStaticMarkup(createElement(ApartmentBudgetSearch));
  const forms = [...html.matchAll(/<form[\s\S]*?<\/form>/g)];
  assert.equal(forms.length, 1);
  const form = forms[0][0];
  assert.match(form, /sm:grid-cols-2/);
  assert.match(form, /최대 매매가 \(억 원\)[\s\S]*회사 위치[\s\S]*아파트 찾기/);
  assert.equal(form.match(/<input\b/g)?.length, 2);
  assert.match(form, /role="combobox" aria-autocomplete="list" aria-expanded="false"/);
  assert.match(form, /회사 위치 추가/);
  assert.doesNotMatch(form, /회사 위치 2|role="listbox"/);
  assert.doesNotMatch(html, /대출금|원리금 계산|예상 월 납입액|계산 조건 ·|총이자|고정금리·원리금균등 가정입니다/);
});

test('mixed-management name, home count, sale and route data survive ranked and unranked card formatting', () => {
  const id='A13984005';
  const school={grade:5,score:10,label:'서울한천초등학교 · 단지 경계와 맞닿음 · © OpenStreetMap contributors',
    source:'https://www.openstreetmap.org/way/548930503'};
  const candidate: Complex={...complex,id,name:'월계시영고층',homes:3930,grades:[...complex.grades.slice(0,5),school]};
  const price=['2026-11-17',50.14,99500,10] as const;
  const [match]=findAptMatches({minimum:0,maximum:100000,workplaces:[]},
    {directory:[candidate],prices:{[id]:[[...price]]}});
  assert.deepEqual(match.listing.slice(0,3),price.slice(0,3));
  const ranked=renderToStaticMarkup(createElement(ApartmentSearchResultCard,{match,rank:1,workplaces:[]}));
  assert.match(ranked,/월계미성아파트/);
  assert.match(ranked,/3,930세대/);
  assert.match(ranked,/초등학교 10\/10/);
  assert.doesNotMatch(ranked,/통합 관리|서울한천초등학교|548930503/);
  assert.match(renderToStaticMarkup(createElement(RepresentativeSchoolDetail,{grade:school})),/openstreetmap.org\/way\/548930503.*서울한천초등학교/);

  // Both price-available supplemental result reasons reuse the ranked price row,
  // even when the retained source sale was outside the recent window.
  const unranked=renderToStaticMarkup(createElement(MapSearchCandidates,{directory:[candidate],rows:[
    {complex:candidate,reason:'insufficient-metrics',listing:[...price],usesOlderSale:true},
    {complex:{...candidate,id:'A10001682'},reason:'outside-budget',listing:[...price],usesOlderSale:false},
  ]}));
  for(const page of [ranked,unranked]){
    assert.match(page,/9억 9,500만 원/);
    assert.match(page,/전용 50\.14㎡/);
    assert.doesNotMatch(page,/실거래|2026-11-17|<time\b/);
  }
});

test('fixed hub labels retain the concise source-backed estimate marker and no breakdown',()=>{
  const hubs: SearchQuery['workplaces']=[
    {number:1,place:{hub:'gangnam',label:'강남역 기준',address:'',coordinates:[37.498,127.0276]}},
    {number:2,place:{hub:'jongno',label:'종각역 기준',address:'',coordinates:[37.5702,126.9822]}},
  ];
  const [match]=findAptMatches({minimum:0,maximum:250000,workplaces:hubs},
    {directory:[complex],prices:{[complex.id]:[['2026-12-01',59.97,228000,8]]}});
  const commutes: AptCommute[]=[{...route,source:undefined,minutes:61,km:21,duration:{walking:9,rail:38,transfer:9,waiting:4}},{...route,source:undefined,minutes:39}];
  const html=renderToStaticMarkup(createElement(ApartmentSearchResultCard,{match:{...match,commutes},rank:1,workplaces:hubs}));
  assert.match(html,/강남역 기준.*약 61분.*종각역 기준.*약 39분/);
  assert.doesNotMatch(html,/21\.0km|도보 9분|승차 38분|환승 9분|대기 4분|자료 기반 추정|지하철 · 추정/);
});

test('the map and compact card present the same distances and omit operator notes',()=>{
  const grades=complex.grades.map(x=>({...x}));
  grades[1]={...grades[1],label:'BRT · 정부세종청사 · 직선거리 326m'};
  grades[4]={...grades[4],label:'주변 고도차 4.3m 추정',summary:'단지 내부 경사 미측정. 주변 표본 기준입니다.'};
  grades[5]={...grades[5],label:'예시초등학교 · 직선거리 104m',schoolDistanceReference:'nearby-school',
    summary:'학교와 단지 대표점 간 직선거리입니다. 실제 배정과 통학로는 미확인입니다.'};
  const example:Complex={...complex,id:'A10020650',grades,central:{tenure:'혼합',blocks:12,builder:'예시',
    ratios:[{values:[null,19.25]}]}};
  const html=[
    createElement(ApartmentFacts,{complex:example}),
    createElement(LocationRadar,{grades}),
    createElement(LocationRadar,{grades,compact:true}),
    createElement(LocationScoreEvidence,{grades}),
    createElement(RepresentativeSchoolDetail,{grade:grades[5]}),
  ].map(x=>renderToStaticMarkup(x)).join('');
  assert.doesNotMatch(html,/추정|참고값|최초 공급|미확인|미측정|배정 초등학교/);
  for(const text of ['평지','BRT 접근성','인근 예시초등학교','직선거리 104m','주변 고도차 4.3m','19.25%','—'])
    assert.ok(html.includes(text),text);
});
