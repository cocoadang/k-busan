import { ProjectDropdown } from '../../../src/components/ProjectSelector.tsx';
import { REDEVELOPMENT_SEED_PROJECTS } from '../../../src/registry/redevelopmentRegistry.ts';
import React from 'react';
import {
  Calendar,
  ExternalLink,
  ChevronRight,
  ShieldCheck,
  Building2,
} from 'lucide-react';
import { ExtractedEvent } from '../../../src/types/redevelopment.ts';
import { getHousingLink } from '../../../src/utils/housingLinks';
import { getDisplaySourceTier } from '../../../src/utils/sourceFormatter.ts';
import { STANDARD_REDEVELOPMENT_STAGES, resolveProjectStatutoryStage } from '../../../src/utils/redevelopmentStages.ts';

interface ProjectTimelineViewProps {
  selectedProjectId: string;
  onSelectProject: (id: string) => void;
  events: ExtractedEvent[];
}

export const ProjectTimelineView: React.FC<ProjectTimelineViewProps> = ({
  selectedProjectId,
  onSelectProject,
  events,
}) => {
  const filteredEvents = events.filter(event => event.projectId === selectedProjectId);
  const sortedEvents = filteredEvents.map(event => {
    const date = [event.eventDate, event.publishedAt].find(value => value && Number.isFinite(Date.parse(value)));
    return { event, date, timestamp: date ? Date.parse(date) : -Infinity };
  }).sort((a, b) => b.timestamp - a.timestamp);

  const project = REDEVELOPMENT_SEED_PROJECTS.find(p => p.id === selectedProjectId);
  const projectName = project?.name || '사업지 확인 필요';
  const projectType = project?.type;
  const analysisLink = getHousingLink(selectedProjectId);

  const { currentStage, currentStandardStep, nextStage, subsequentPlanChangeEvidence } =
    resolveProjectStatutoryStage(selectedProjectId, filteredEvents);
  const stages = STANDARD_REDEVELOPMENT_STAGES.flatMap(({ step, name }) => {
    if (step === currentStandardStep) return [{ key: step, name: currentStage, current: true }];
    const stage = { key: step, name, current: false };
    // An intermediate approval belongs before the next formal milestone.
    if (currentStandardStep === null && name === nextStage) {
      return [{ key: 'current', name: currentStage, current: true }, stage];
    }
    return [stage];
  });

  return (
    <div id="project-timeline-view" className="space-y-4 sm:space-y-6 min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
        <div className="flex min-w-0 flex-1 items-center gap-2 sm:flex-none">
          <ProjectDropdown id="timeline-project-select" selectedId={selectedProjectId} onSelect={onSelectProject} />
          {(projectType === '재개발' || projectType === '재건축') && (
            <span className={`shrink-0 rounded-md px-2 py-1 text-xs font-semibold ${projectType === '재건축'
              ? 'bg-amber-100 text-amber-900' : 'bg-emerald-100 text-emerald-900'}`}>{projectType}</span>
          )}
        </div>
        {analysisLink && <a href={analysisLink.href} target="_blank" rel="noopener noreferrer"
          className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border border-blue-200 bg-white px-3 text-xs font-semibold text-blue-800 hover:bg-blue-50">
          {analysisLink.label}<ExternalLink className="size-3.5" aria-hidden="true" />
        </a>}
      </div>

      <section aria-labelledby="redevelopment-progress-title" className="min-w-0 space-y-2 rounded-xl border border-slate-200 bg-white p-3 shadow-2xs sm:space-y-3 sm:p-4">
        <h2 id="redevelopment-progress-title" className="text-sm font-bold text-slate-900">정비사업 표준 진행 절차</h2>
        <dl className="grid grid-cols-[max-content_minmax(0,1fr)] items-baseline gap-x-2 gap-y-1 text-xs sm:hidden">
          <dt className="font-semibold text-blue-800">현재 법정단계</dt>
          <dd className="break-words font-semibold text-slate-900">{currentStage}</dd>
          <dt className="font-medium text-slate-600">다음 단계</dt>
          <dd className="break-words text-slate-700">{nextStage}</dd>
        </dl>
        <div role="region" aria-label="전체 정비사업 단계" tabIndex={0}
          className="w-full overflow-x-auto rounded-md pb-1 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-600 sm:pb-0">
          <ol role="list" className="flex w-max min-w-full items-center gap-x-1.5 gap-y-2 whitespace-nowrap text-xs sm:w-auto sm:flex-wrap">
            {stages.map(({ key, name, current }, index) => (
              <li key={key} aria-current={current ? 'step' : undefined} className="flex shrink-0 items-center gap-1.5">
                {index > 0 && <ChevronRight className="size-3 shrink-0 text-slate-400" aria-hidden="true" />}
                {current ? (
                  <span className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-2.5 py-1.5 font-semibold text-white">
                    <span className="hidden rounded bg-blue-800 px-1 py-0.5 text-[10px] sm:inline">현재 법정단계</span>
                    {name}
                  </span>
                ) : (
                  <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-slate-600">{name}</span>
                )}
              </li>
            ))}
          </ol>
        </div>
        {!stages.some(stage => stage.current) && (
          <p className="hidden text-xs font-semibold text-slate-600 sm:block">현재 법정단계 · {currentStage}</p>
        )}
        {subsequentPlanChangeEvidence && (
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 border-t border-slate-100 pt-2 text-xs text-slate-600">
            <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">후속 변경고시</span>
            <span>
              {subsequentPlanChangeEvidence.eventDate} {subsequentPlanChangeEvidence.title} ({subsequentPlanChangeEvidence.noticeNumber})
            </span>
          </div>
        )}
      </section>

      {/* 4. Timeline Items */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6">
        <h2 className="mb-4 border-b border-slate-100 pb-3 text-base font-bold tracking-tight text-slate-900 sm:mb-6">
          {projectName} 진행이력
        </h2>

        {sortedEvents.length === 0 ? (
          <div className="p-12 text-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50">
            <Building2 className="w-8 h-8 text-slate-300 mx-auto mb-2.5" />
            <h3 className="mb-1 text-sm font-bold text-slate-700">
              확인된 진행 이력이 없습니다.
            </h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
              현재 {projectName}에 대해 수집·검증된 공식 사건이 없습니다.
              실시간 뉴스 모니터링 및 향후 지자체 고시·공고 Backfill을 통해 검증된 사건만 기록됩니다.
            </p>
          </div>
        ) : (
          <div className="relative pl-6 sm:pl-8 space-y-8 before:absolute before:left-2.5 sm:before:left-3.5 before:top-2.5 before:bottom-2.5 before:w-0.5 before:bg-slate-200">
            {sortedEvents.map(({ event, date }, idx) => {
              const primarySource =
                event.primarySourceUrl
                  ? event.sources?.find((s) => s.url === event.primarySourceUrl) || event.sources?.[0]
                  : event.sources?.[0];

              const sourceName =
                primarySource?.source || (event as any).primarySource?.source || '부산 언론보도';

              const sourceTierInfo = getDisplaySourceTier(
                event.sourceTier || event.primarySourceTier,
                primarySource?.sourceType,
                sourceName
              );

              const originalUrl =
                event.primarySourceUrl || primarySource?.url || (event as any).primarySource?.url;

              const eventStage = event.eventType || event.category || '정비사업 진척';

              // 4. 핵심 행정 Milestone 판정 (조합설립인가 / 사업시행계획인가 / 관리처분계획인가 / 착공 / 일반분양 / 준공)
              const isKeyMilestone = [
                '조합설립인가',
                '사업시행계획인가',
                '사업시행인가',
                '관리처분계획인가',
                '관리처분계획 변경',
                '관리처분계획(변경)인가',
                '착공',
                '일반분양',
                '준공',
                '준공인가',
              ].some(
                (ms) =>
                  eventStage.includes(ms) ||
                  event.title.includes(ms)
              );

              // 1. actorType은 사건 주체 표기에만 사용 (association인 경우 '사건주체: 조합')
              const actorType =
                (event as any).actorType || (event.provenance as any)?.actorType;
              const actorLabel =
                actorType === 'association'
                  ? '조합'
                  : actorType === 'official'
                  ? '행정청'
                  : actorType === 'constructor'
                  ? '시공사'
                  : null;

              // 3. 링크 문구: documentUrlVerified 여부로 분기
              const isDocUrlVerified =
                (event as any).documentUrlVerified === true ||
                (event.provenance as any)?.documentUrlVerified === true;
              const linkText = isDocUrlVerified ? '원문 보기' : '출처 사이트';

              return (
                <div
                  key={event.id || `timeline-item-${idx}`}
                  id={`timeline-event-${event.id || idx}`}
                  className="relative group"
                >
                  {/* Timeline Dot */}
                  <div
                    className={`absolute -left-6 sm:-left-8 top-1.5 ${
                      isKeyMilestone ? 'w-4 h-4 -ml-[1px] ring-4 ring-blue-100' : 'w-3.5 h-3.5'
                    } rounded-full border-2 border-white shadow-xs ${sourceTierInfo.dotClass}`}
                  />

                  <div
                    className={`p-4 sm:p-5 rounded-xl border transition-all space-y-2.5 ${
                      isKeyMilestone
                        ? 'border-blue-200 bg-blue-50/25 shadow-xs hover:border-blue-300 hover:bg-blue-50/40'
                        : 'border-slate-200/90 bg-slate-50/40 hover:bg-slate-50 hover:border-slate-300'
                    }`}
                  >
                    {/* Top Row: Date, Stage/Type, Milestone Tag, Source Tier, Verification */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-slate-900 font-mono flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5 text-blue-600" />
                          {date ? <time dateTime={date}>{date.slice(0, 10)}</time> : '일자 미상'}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                            isKeyMilestone
                              ? 'bg-blue-600 text-white shadow-xs'
                              : 'bg-slate-200 text-slate-800'
                          }`}
                        >
                          {eventStage}
                        </span>
                        {actorLabel && (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-600 border border-slate-200">
                            주체: {actorLabel}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        {/* 1. 출처 배지: 반드시 sourceTier 기준 (공식자료/언론보도/사업주체) */}
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-semibold border ${sourceTierInfo.badgeClass}`}
                          title={sourceTierInfo.description}
                        >
                          {sourceTierInfo.label}
                        </span>

                        {/* 2. verificationStatus 명칭: verified -> '출처 확인', supported -> '보조 근거 확인' */}
                        {event.verificationStatus === 'verified' && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-emerald-100 text-emerald-800">
                            <ShieldCheck className="w-3 h-3" />
                            출처 확인
                          </span>
                        )}
                        {event.verificationStatus === 'supported' && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-700 border border-slate-200">
                            보조 근거 확인
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Title */}
                    <h4
                      className={`text-sm sm:text-base font-bold leading-snug ${
                        isKeyMilestone ? 'text-slate-950 font-extrabold' : 'text-slate-900'
                      }`}
                    >
                      {event.title}
                    </h4>

                    {/* Summary */}
                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                      {event.summary}
                    </p>

                    {/* Bottom Row: Source & Original Link */}
                    <div className="pt-2.5 border-t border-slate-200/60 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                      <div className="flex items-center gap-1">
                        <span className="font-medium text-slate-700">출처:</span>
                        <span>{sourceName}</span>
                        {(event as any).noticeNumber && (
                          <span className="text-[11px] text-slate-400 ml-1">
                            ({(event as any).noticeNumber})
                          </span>
                        )}
                      </div>

                      {originalUrl && originalUrl !== '#' ? (
                        <a
                          href={originalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-800 transition-colors"
                        >
                          <span>{linkText}</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      ) : (
                        <span className="text-slate-400 text-[11px]">원문 링크 없음</span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
