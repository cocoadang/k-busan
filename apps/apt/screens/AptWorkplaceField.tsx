import { useState } from 'react';
import { aptWorkplaceHubForText, aptWorkplaceHubs } from '../../../src/housing/aptWorkplaceHubs';
import { parseWorkplaceCoordinates, type AptWorkplace } from '../../../src/housing/aptWorkplaceRanking';

export type WorkplaceInput = { text: string; selected?: AptWorkplace };

export function WorkplaceField({ number, value, onChange }: {
  number: number; value: WorkplaceInput; onChange: (value: WorkplaceInput) => void;
}) {
  const [candidates, setCandidates] = useState<AptWorkplace[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const id = 'apt-workplace-' + number;

  function choose(candidate: AptWorkplace) {
    onChange({ text: candidate.address || candidate.label, selected: candidate });
    setCandidates([]);
    setError('');
  }

  async function lookup() {
    const term = value.text.trim();
    if (pending || value.selected || term.length < 2) return;
    const hub = aptWorkplaceHubForText(term);
    if (hub) { choose(hub); return; }
    const point = parseWorkplaceCoordinates(term);
    if (point) {
      choose({ label: '회사 ' + number, address: term, coordinates: point });
      return;
    }
    setCandidates([]);
    setError('');
    setPending(true);
    try {
      const response = await fetch('/api/apt/workplace-lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: term }),
        signal: AbortSignal.timeout(15_000),
      });
      if (!response.ok) throw Error('WORKPLACE_LOOKUP_UNAVAILABLE');
      const data: { candidates: AptWorkplace[] } = await response.json();
      setCandidates(data.candidates);
      if (!data.candidates.length) setError('결과가 없습니다. 시·구와 도로명 주소를 함께 입력해 주세요.');
    } catch {
      setError('위치를 찾는 중 오류가 발생했습니다. 다시 시도하거나 위도, 경도를 입력해 주세요.');
    } finally {
      setPending(false);
    }
  }

  return <div className="min-w-0 self-start">
    <label htmlFor={id} className="text-sm font-semibold">회사 위치 {number} <span className="font-normal text-slate-500">(선택)</span></label>
    <div className="mt-1 flex gap-2">
      <input id={id} value={value.text} maxLength={120} disabled={pending} placeholder="도로명 주소 또는 회사명"
        className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2.5 text-base disabled:opacity-70"
        onChange={event => { onChange({ text: event.target.value }); setCandidates([]); setError(''); }}
        onKeyDown={event => {
          if (event.key === 'Enter' && !event.nativeEvent.isComposing && !value.selected && value.text.trim()) {
            event.preventDefault();
            void lookup();
          }
        }} />
      <button type="button" onClick={lookup} disabled={pending || !!value.selected || value.text.trim().length < 2}
        aria-label={`회사 ${number} 위치 ${value.selected ? '선택됨' : '찾기'}`}
        className="shrink-0 rounded-lg border border-blue-200 px-3 text-sm font-semibold text-blue-800 hover:bg-blue-50 disabled:opacity-50">
        {pending ? '찾는 중' : value.selected ? '선택됨' : '위치 찾기'}
      </button>
    </div>
    <div role="group" aria-label={`회사 ${number} 주요 업무지역`} className="mt-1.5 flex flex-wrap gap-1">
      {aptWorkplaceHubs.map(hub => (
        <button key={hub.hub} type="button" aria-pressed={value.selected?.hub === hub.hub} disabled={pending}
          title={`${hub.station} 기준 · 노선망으로 계산`} onClick={() => choose(hub)}
          className={`min-h-8 rounded-md border px-2 text-xs font-medium ${value.selected?.hub === hub.hub
            ? 'border-blue-300 bg-blue-50 text-blue-800' : 'border-slate-200 text-slate-700 hover:bg-slate-50'}`}>
          {hub.hub}
        </button>
      ))}
      {value.selected?.hub && <span className="self-center text-xs text-slate-600">노선망 추정</span>}
    </div>
    {error && <p role="alert" className="mt-1 text-xs text-red-700">{error}</p>}
    {candidates.length > 0 && <ul aria-label={'회사 ' + number + ' 위치 후보'} className="mt-1 max-h-44 divide-y divide-slate-100 overflow-auto rounded-lg border border-slate-200">
      {candidates.map(candidate => {
        const suffix = ' ' + candidate.label;
        const context = candidate.address.endsWith(suffix)
          ? candidate.address.slice(0, -suffix.length)
          : candidate.address;
        return <li key={candidate.label + candidate.coordinates.join(',')}>
          <button type="button" onClick={() => choose(candidate)} className="block w-full break-words px-3 py-2 text-left text-sm hover:bg-blue-50">
            <span className="font-semibold">{candidate.label}</span>
            {context && context !== candidate.label && <span className="ml-2 text-slate-600">{context}</span>}
          </button>
        </li>;
      })}
    </ul>}
  </div>;
}
