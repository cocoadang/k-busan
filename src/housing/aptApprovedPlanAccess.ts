import { readAptLocationScore, scoreAptLocation, type AptLocationGrade } from './aptLocationScores';

// Only the 공동주택 획지 in the published notice, not the whole project area.
// The current mapped school district is not a future individual assignment.
const seongdongId = 'catalog-3eb342de667d836b8744596a';
const prestierId = 'catalog-a9acbd7896c008a2a0dd54bf';
const prestierSalesPlan = 'https://xi.co.kr/prestier-xi/view?cmsMenuSeq=24330';
const housingPlan = 'https://www.eum.go.kr/web/gs/gv/gvGosiDet.jsp?seq=645995';
const schoolPoint = 'https://www.data.go.kr/data/15159184/fileData.do';

export function applyAptApprovedPlanAccess(
  grades: AptLocationGrade[], id: string, outlineSource: string | undefined,
): AptLocationGrade[] {
  const prestier = id === prestierId && outlineSource === 'sales_plan';
  if (!prestier && (id !== seongdongId || outlineSource !== 'housing_plan')) return grades;
  const next = [...grades];
  // Raw measurement 68.6066 m. Ten-meter display precision reflects the source plan.
  const station = !!next[1] && readAptLocationScore(next[1]) === null;
  if (station) next[1] = prestier ? {
    grade: 5, label: '정부과천청사역 1·2번 출구 인근 · 분양 배치도 경계 직선거리 약 170m',
    source: prestierSalesPlan, distanceBasis: 'boundary', pending: '보행경로 미확인',
    summary: '배치도 대지 참고선에서 기존 역 출구까지 잰 직선거리입니다. 확정 지적 경계·단지 출입구나 도보거리가 아닙니다. 출구 위치 © OpenStreetMap contributors',
  } : {
    grade: 5, label: '답십리역 8번 출구 · 고시 도면 경계 직선거리 약 70m',
    source: housingPlan, distanceBasis: 'boundary', pending: '보행경로 미확인',
    summary: '공동주택 획지의 고시 도면상 참고선부터 실제 역 출구까지 잰 약 70m입니다. 확정 지적 경계·출입구나 도보거리가 아닙니다. 출구 위치 © OpenStreetMap contributors',
  };
  // Official current school location, 567.6500 m. Do not call it a campus edge or give a road-crossing score.
  const school = !!next[5] && readAptLocationScore(next[5]) === null;
  if (school) next[5] = prestier ? {
    grade: 5, label: '문원초등학교 경계 · 분양 배치도 경계 직선거리 약 80m',
    source: 'https://www.data.go.kr/data/15159265/fileData.do', distanceBasis: 'boundary',
    pending: '보행경로·입주 시 배정 미확인',
    summary: '현행 통학구역상 문원초등학교입니다. 배치도 대지 참고선과 학교 외곽선 사이의 직선거리이며, 통학로·차도 횡단 및 미래 학교 배정은 확인하지 않았습니다. 학교 외곽선 © OpenStreetMap contributors',
  } : {
    grade: 2, label: '서울용답초등학교 공식 위치 · 고시 도면 경계 직선거리 약 570m',
    source: schoolPoint, distanceBasis: 'boundary', pending: '보행경로·입주 시 배정 미확인',
    summary: '2026년 9월 통학구역상 서울용답초등학교입니다. 도면 참고선에서 학교의 공식 위치까지 약 570m이며, 학교 외곽선과 교문·통학로는 확인 전입니다.',
  };
  if (!station && !school) return grades;
  const candidate = next.map((g,i) => (i === 1 && station) || (i === 5 && school)
    ? { ...g, label: g.label?.replace('직선거리 약 ', '직선거리 ') } : g);
  const scored = scoreAptLocation(candidate, 0, null);
  return next.map((g, i) => (i === 1 && station) || (i === 5 && school)
    ? { ...g, score: scored[i].score } : g);
}
