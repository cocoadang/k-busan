// Display-only projections. Scores, route eligibility and source records always
// consume the original metrics, including flags carried by older data sets.
export type AptRatioRow = {block?: string; values: [number|null, number|null]};

const percent = (n: number) => n.toLocaleString('ko-KR', {maximumFractionDigits: 2}) + '%';

export function formatAptRatio(value?: number, rows?: AptRatioRow[], column: 0|1 = 0) {
  if (value != null) return percent(value);
  if (rows?.length === 1) {
    const n = rows[0].values[column];
    return n == null ? '—' : percent(n);
  }
  if (!rows?.length || rows.some(row => !row.block)) return '—';
  return rows.map(({block, values}) => {
    const n = values[column];
    return block + ' ' + (n == null ? '—' : percent(n));
  }).join('\n');
}

export function aptMetricCaption(label?: string|null) {
  return (label ?? '').split(' · ')
    .filter(part => !/미확인|재확인 필요|연결부? 추정$|거리 기준 추정$|\(추정\)/.test(part))
    .map(part => part.replace(/\s*\(인근 학교 추정\)/g,'').replace(/\s*추정(?=\s|$)/g,'').trim())
    .filter(Boolean).join(' · ');
}

export function aptMetricDescription(summary?: string) {
  if (!summary) return '';
  // Omit editorial notes and retain measurement definitions and attribution.
  return summary.split(/(?<=\.)\s+(?=[가-힣A-Z©])/)
    .filter(line => !/미측정|미확인|요청에 따라|재확인 필요|확인하지 않았|확인 전입니다/.test(line))
    .map(line => line.replace('표면고도로 추정했습니다.', '표면고도 기준입니다.')
      .replace('직선거리 추정입니다.', '직선거리입니다.'))
    .filter(line => !line.includes('추정')).join(' ');
}

// Preserve the exact layer type and provider. A footprint, parcel or project
// perimeter must never turn into a complex boundary when shortening the key.
export function aptLayerCaption(label: string) {
  return label
    .replace('주거지 참고선', '주거지 외곽')
    .replace('필지 참고선', '필지선')
    .replace('정비구역 참고선', '정비구역')
    .replace(/ 참고선| 추정$/g, '')
    .replace(/ · (?:단지 (?:전체 )?경계 미확인|(?:확정 지적 경계|단지 대지|대지 경계) 아님)/g, '');
}
