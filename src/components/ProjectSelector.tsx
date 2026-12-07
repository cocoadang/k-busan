import React from 'react';
import { REDEVELOPMENT_SEED_PROJECTS } from '../registry/redevelopmentRegistry.ts';
import { getProjectPlanConfig } from '../data/projects/planRegistry.ts';

const projectOptions = REDEVELOPMENT_SEED_PROJECTS.map(project => ({
  id: project.id,
  label: getProjectPlanConfig(project.id)?.displayName || project.aliases[0] || project.name,
}));

export function ProjectDropdown({ id, selectedId, onSelect, includeAll = false }: {
  id: string;
  selectedId: string;
  onSelect: (id: string) => void;
  includeAll?: boolean;
}) {
  return (
    <select
      id={id}
      aria-label="사업지 선택"
      value={selectedId}
      onChange={event => onSelect(event.target.value)}
      className="min-h-11 w-full min-w-0 cursor-pointer rounded-lg border border-slate-300 bg-white px-2.5 text-sm font-semibold text-slate-800 sm:w-auto sm:min-w-36"
    >
      {includeAll && <option value="all">전체</option>}
      {projectOptions.map(project => <option key={project.id} value={project.id}>{project.label}</option>)}
    </select>
  );
}

export function ProjectSelector({selectedId, onSelect, idPrefix}: {
  selectedId: string; onSelect: (id: string) => void; idPrefix: string;
}) {
  return <div className="grid grid-cols-3 gap-1.5 sm:flex sm:flex-wrap sm:items-center sm:gap-2 w-full min-w-0">
    {projectOptions.map(project => <button key={project.id}
      id={`${idPrefix}-${project.id}`} onClick={() => onSelect(project.id)}
      aria-pressed={selectedId === project.id}
      className={`min-h-[44px] px-2 sm:px-4 py-2 rounded-xl text-xs font-bold cursor-pointer break-keep ${selectedId === project.id ? 'bg-blue-600 text-white' : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'}`}>
      {project.label}
    </button>)}
  </div>;
}
