import evidence from './aptSchoolAssignmentReview.20261222.odbl.json';
import { scoreAptLocation, scoreAptStationDistance, type AptLocationGrade } from './aptLocationScores';

type Assignment = NonNullable<AptLocationGrade['schoolAssignment']>;
type Review = {
  originalSchool: string;
  status: Assignment['kind'] | 'hold';
  academicYear?: number;
  publishedOn?: string;
  effectiveOn?: string;
  sources: string[];
  schools: {name:string; metres:number; method:string; source:string}[];
  plan?: string;
  planSource?: string;
  station?: {name:string; metres:number; exit:string; source:string};
};
const rows = evidence.rows as Readonly<Partial<Record<string,Review>>>;

function assignmentFor(row: Review): Assignment | undefined {
  const kind = row.status;
  if (kind === 'hold') return;
  const schools = row.schools.map(school => school.name);
  if (kind === 'current_zone') return {
    kind, schools, title:'현행 통학구역 · 입주 시 배정 미확인',
    asOf:evidence.sources.zoneEdition, source:evidence.sources.zonePage,
  };
  if (!row.publishedOn || !row.academicYear) return;
  const title = kind === 'directional' ? '일방향 공동통학구역 ' + schools.join(' → ')
    : kind === 'joint' ? '공동학구 ' + schools.join(' · ')
    : kind === 'temporary' ? '임시 통학구역 · (가칭)이의8초·중 개교 전까지'
    : row.effectiveOn ? '재개교 후 통학구역' : '통학구역';
  return {kind, schools, title:row.academicYear + '학년도 ' + title,
    asOf:row.effectiveOn ?? row.publishedOn, source:row.sources[0]};
}

function reviewedSchool(row: Review, grade: AptLocationGrade): AptLocationGrade {
  const label = grade.label;
  if (!label?.startsWith(row.originalSchool + ' ') || grade.schoolAssignment) return grade;
  const assignment = assignmentFor(row);
  if (!assignment) return grade;
  const walk = ' · 배정 미확인 · 인근 국공립초 · ';
  const plan = row.plan && grade.pending === '보행경로·입주 시 배정 미확인' && label.includes(row.plan);
  if (!plan && !label.includes(walk) && grade.schoolDistanceReference !== 'nearby-school') return grade;

  // A shared zone can have more than one valid destination. Keep the measured
  // route to that school without implying it is the only permitted choice.
  const original = row.schools.find(school => school.name === row.originalSchool);
  if (original && !plan) {
    const context = ' · ' + assignment.title + ' · ';
    if (label.includes(walk)) return {
      ...grade, schoolAssignment:assignment, label:label.replace(walk,context),
    };
    return {
      ...grade, schoolAssignment:assignment,
      schoolDistanceReference:row.status === 'joint' ? 'nearest-in-zone-options' : undefined,
      label:label.replace(' (인근 학교 추정) · ',context),
      summary:'실제 통학로와 차도 횡단은 확인 전입니다.' +
        (grade.source?.startsWith('https://www.openstreetmap.org/') ? ' © OpenStreetMap contributors' : ''),
    };
  }

  // A replacement destination invalidates every old route and crossing flag.
  // For the two plans, the origin is a diagram and the destination can be a point.
  const school = row.schools[0];
  const point = school.method === 'school-point';
  const origin = plan ? row.plan + ' 경계' : '단지 경계';
  const target = point ? '학교 기준점' : '학교 경계';
  const metres = Math.round(school.metres).toLocaleString('ko-KR');
  const next: AptLocationGrade = {
    grade:plan ? grade.grade : 1, schoolAssignment:assignment, source:school.source,
    distanceBasis:plan || !point ? 'boundary' : 'center', schoolDistanceMetres:school.metres,
    label:[school.name,assignment.title,origin + '에서 ' + target + '까지 직선거리 ' + metres + 'm',
      '통학로·횡단 미확인'].join(' · '),
    summary:(plan ? '입주 전 도면의 참고선에서 측정했습니다. ' : '') +
      (point ? '학교 위치는 공공데이터 기준점입니다. 교문과 학교 외곽선은 확인 전입니다.'
        : '학교 외곽선 © OpenStreetMap contributors'),
    pending:plan ? grade.pending : '통학로 차도 횡단 횟수·차로 수 확인 필요',
  };
  return scoreAptLocation([{grade:null},{grade:null},{grade:null},{grade:null},{grade:null},next],0,null)[5];
}

function reviewedStation(row: Review, grade: AptLocationGrade): AptLocationGrade {
  const station = row.station;
  if (!station || !row.plan || grade.source !== row.planSource || grade.pending !== '보행경로 미확인' ||
    grade.stationDistanceMetres !== undefined || !grade.label?.startsWith(station.name + '역 ')) return grade;
  return {
    ...grade, stationDistanceMetres:station.metres, score:scoreAptStationDistance(station.metres),
    stationOfficialReference:evidence.sources.stationSource, source:station.source,
    label:station.name + '역 ' + station.exit + '번 출입구 · ' + row.plan + ' 경계 직선거리 ' +
      Math.ceil(station.metres) + 'm · 보행경로 미확인',
    summary:'입주 전 도면의 참고선에서 역 출입구까지 측정했습니다. 실제 보행거리는 확인 전입니다. 출입구 © OpenStreetMap contributors',
  };
}

export function applyAptSchoolAssignmentReview(id:string, grades:AptLocationGrade[]): AptLocationGrade[] {
  const row = Object.hasOwn(rows,id) ? rows[id] : undefined;
  if (!row || row.status === 'hold') return grades;
  const next = grades.slice();
  next[1] = reviewedStation(row,grades[1]);
  next[5] = reviewedSchool(row,grades[5]);
  return next;
}
