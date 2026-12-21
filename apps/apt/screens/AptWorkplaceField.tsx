import { useEffect, useRef, useState } from 'react';
import { aptWorkplaceHubForText, aptWorkplaceHubs } from '../../../src/housing/aptWorkplaceHubs';
import { parseWorkplaceCoordinates, type AptWorkplace } from '../../../src/housing/aptWorkplaceRanking';

export type WorkplaceInput = { text: string; selected?: AptWorkplace };

export function WorkplaceField({ number, value, onChange, autoFocus }: {
  number: number; value: WorkplaceInput; onChange: (value: WorkplaceInput) => void; autoFocus?: boolean;
}) {
  const [candidates, setCandidates] = useState<AptWorkplace[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const request = useRef<AbortController | null>(null);
  const id = 'apt-workplace-' + number;
  const menu = id + '-locations';
  const text = value.text.replace(/\s+/g, '');
  const options = candidates.length ? candidates : aptWorkplaceHubs.filter(hub =>
    !text || value.selected || hub.aliases.some(alias => alias.startsWith(text)));
  const expanded = open && options.length > 0;
  const activeOptionId = expanded && active >= 0 ? menu + '-' + active : undefined;

  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    if (activeOptionId) document.getElementById(activeOptionId)?.scrollIntoView({ block: 'nearest' });
  }, [activeOptionId]);

  function closeMenu() {
    setOpen(false);
    setActive(-1);
  }

  function choose(candidate: AptWorkplace) {
    onChange({ text: candidate.address || candidate.label, selected: candidate });
    setCandidates([]);
    setError('');
    closeMenu();
  }

  async function lookup() {
    const term = value.text.trim();
    if (pending || value.selected || term.length < 2) return;
    input.current?.focus();
    const hub = aptWorkplaceHubForText(term);
    if (hub) { choose(hub); return; }
    const point = parseWorkplaceCoordinates(term);
    if (point) {
      choose({ label: '회사 ' + number, address: term, coordinates: point });
      return;
    }
    setCandidates([]);
    setError('');
    setOpen(true);
    setActive(-1);
    setPending(true);
    const controller = new AbortController();
    request.current = controller;
    try {
      const response = await fetch('/api/apt/workplace-lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: term }),
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15_000)]),
      });
      if (!response.ok) throw Error('WORKPLACE_LOOKUP_UNAVAILABLE');
      const data: { candidates: AptWorkplace[] } = await response.json();
      if (controller.signal.aborted) return;
      setCandidates(data.candidates);
      if (!data.candidates.length) setError('결과가 없습니다. 시·구와 도로명 주소를 함께 입력해 주세요.');
    } catch {
      if (!controller.signal.aborted) setError('위치를 찾는 중 오류가 발생했습니다. 다시 시도하거나 위도, 경도를 입력해 주세요.');
    } finally {
      if (request.current === controller) {
        request.current = null;
        setPending(false);
      }
    }
  }

  return <div className="min-w-0 self-start" onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget)) closeMenu();
  }}>
    <label htmlFor={id} className="text-sm font-semibold">회사 위치 {number} <span className="font-normal text-slate-500">(선택)</span></label>
    <div className="mt-1 flex gap-2">
      <div className="relative min-w-0 flex-1">
        <input ref={input} id={id} value={value.text} maxLength={120} autoFocus={autoFocus} autoComplete="off"
          role="combobox" aria-autocomplete="list" aria-expanded={expanded}
          aria-controls={expanded ? menu : undefined}
          aria-activedescendant={activeOptionId}
          placeholder="도로명 주소 또는 회사명" className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-base"
          onFocus={() => setOpen(true)} onClick={() => setOpen(true)}
          onChange={event => {
            request.current?.abort();
            request.current = null;
            setPending(false);
            onChange({ text: event.target.value });
            setCandidates([]);
            setError('');
            setOpen(true);
            setActive(-1);
          }}
          onKeyDown={event => {
            if (event.nativeEvent.isComposing) return;
            if (event.key === 'Escape' && open) {
              event.preventDefault();
              closeMenu();
              return;
            }
            if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && options.length) {
              event.preventDefault();
              setOpen(true);
              setActive(index => event.key === 'ArrowDown'
                ? (index + 1) % options.length
                : index <= 0 ? options.length - 1 : index - 1);
              return;
            }
            if (event.key !== 'Enter') return;
            if (expanded && options[active]) {
              event.preventDefault();
              choose(options[active]);
            } else if (!value.selected && value.text.trim()) {
              event.preventDefault();
              void lookup();
            }
          }} />
        {expanded && <ul id={menu} role="listbox" aria-label={`회사 ${number} 위치 후보`}
          className="absolute inset-x-0 top-full z-10 mt-1 max-h-44 divide-y divide-slate-100 overflow-auto rounded-lg border border-slate-200 bg-white shadow-lg">
          {options.map((candidate, index) => {
            const hub = aptWorkplaceHubs.find(hub => hub.hub === candidate.hub);
            const label = hub ? hub.station.replace(/역$/, '') : candidate.label;
            const suffix = ' ' + candidate.label;
            const context = hub?.label ?? (candidate.address.endsWith(suffix)
              ? candidate.address.slice(0, -suffix.length) : candidate.address);
            return <li role="presentation" key={candidate.label + candidate.coordinates.join(',')}>
              <button id={menu + '-' + index} type="button" role="option" tabIndex={-1} aria-selected={index === active}
                onMouseDown={event => event.preventDefault()} onClick={() => choose(candidate)}
                className="block w-full break-words px-3 py-2 text-left text-sm hover:bg-blue-50 aria-selected:bg-blue-50">
                <span className="font-semibold">{label}</span>
                {context && context !== label && <span className="ml-2 text-slate-600">{context}</span>}
              </button>
            </li>;
          })}
        </ul>}
      </div>
      <button type="button" onClick={lookup} disabled={pending || !!value.selected || value.text.trim().length < 2}
        aria-label={`회사 ${number} 위치 ${value.selected ? '선택됨' : '찾기'}`}
        className="shrink-0 rounded-lg border border-blue-200 px-3 text-sm font-semibold text-blue-800 hover:bg-blue-50 disabled:opacity-50">
        {pending ? '찾는 중' : value.selected ? '선택됨' : '위치 찾기'}
      </button>
    </div>
    {error && <p role="alert" className="mt-1 text-xs text-red-700">{error}</p>}
  </div>;
}
