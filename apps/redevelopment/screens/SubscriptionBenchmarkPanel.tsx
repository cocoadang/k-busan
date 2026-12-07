import { Building } from 'lucide-react';
import { BENCHMARK_PROJECTS } from '../../../src/data/subscriptionBenchmarkData.ts';

interface Props {
  selectedBenchmarkId: string;
  onSelectBenchmark: (id: string) => void;
}

export default function SubscriptionBenchmarkPanel({ selectedBenchmarkId, onSelectBenchmark }: Props) {
  const activeBenchmark = BENCHMARK_PROJECTS.find(project => project.id === selectedBenchmarkId) ?? BENCHMARK_PROJECTS[0];

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 shadow-sm space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <Building className="w-5 h-5 text-blue-600" />
            <h2 className="text-base font-bold text-slate-900">
              4. 최근 부산 실적 데이터베이스 (공식 청약 실적)
            </h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            공식 발표된 청약홈 및 입주자모집공고 접수 결과만 수록되어 있으며, 미공개 값은 임의 추정 없이 '-'로 보존됩니다.
          </p>
        </div>

        {/* Benchmark complex switcher */}
        <div className="inline-flex rounded-lg border border-slate-300 p-0.5 bg-slate-50 shrink-0">
          {BENCHMARK_PROJECTS.map((bench) => (
            <button
              key={bench.id}
              id={`bench-tab-${bench.id}`}
              onClick={() => onSelectBenchmark(bench.id)}
              className={`px-3 py-1.5 text-xs font-bold rounded-md transition-colors cursor-pointer ${
                selectedBenchmarkId === bench.id
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {bench.name}
            </button>
          ))}
        </div>
      </div>

      {/* Selected Benchmark Metadata */}
      <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="font-bold text-slate-900 text-sm mr-2">{activeBenchmark.name}</span>
          <span className="text-slate-500">{activeBenchmark.location}</span>
        </div>
        <div className="flex items-center gap-3 font-mono text-slate-600 text-[11px]">
          <span>공고일: {activeBenchmark.announcementDate}</span>
          <span>총 {activeBenchmark.totalUnits}세대</span>
          <span>일반 {activeBenchmark.generalSupplyTotalUnits}세대</span>
          <span>특공 {activeBenchmark.specialSupplyTotalUnits}세대</span>
        </div>
      </div>

      {/* 1) 특별공급 접수 실적 테이블 */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-xs sm:text-sm font-bold text-slate-800 flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            특별공급 타입별 접수 현황
          </h3>
          <span className="text-[11px] text-slate-400">다자녀 / 신혼 / 생애최초 / 노부모</span>
        </div>

        <div className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 font-bold">
                <th className="py-2 px-3">타입</th>
                <th className="py-2 px-3">면적</th>
                <th className="py-2 px-3 text-center">특공 총배정</th>
                <th className="py-2 px-3 text-center">총 접수</th>
                <th className="py-2 px-3 text-center">평균 경쟁률</th>
                <th className="py-2 px-3">신혼부부 (배정/접수)</th>
                <th className="py-2 px-3">생애최초 (배정/접수)</th>
                <th className="py-2 px-3">다자녀 (배정/접수)</th>
                <th className="py-2 px-3">노부모부양 (배정/접수)</th>
                <th className="py-2 px-3">신생아 (배정/접수)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-slate-800 font-mono">
              {activeBenchmark.types.map((t, idx) => (
                <tr key={idx} className="hover:bg-slate-50/70">
                  <td className="py-2 px-3 font-bold text-slate-900">{t.typeCode}</td>
                  <td className="py-2 px-3">{t.exclusiveArea}㎡</td>
                  <td className="py-2 px-3 text-center font-bold">
                    {t.specialSupply.totalQuota > 0 ? `${t.specialSupply.totalQuota}세대` : '-'}
                  </td>
                  <td className="py-2 px-3 text-center">
                    {t.specialSupply.totalApps !== null && t.specialSupply.totalApps > 0
                      ? `${t.specialSupply.totalApps}건`
                      : '-'}
                  </td>
                  <td className="py-2 px-3 text-center font-bold text-emerald-700">
                    {t.specialSupply.avgCompRatio > 0
                      ? `${t.specialSupply.avgCompRatio}:1`
                      : '-'}
                  </td>
                  <td className="py-2 px-3 text-slate-600">
                    {t.specialSupply.newlywed
                      ? `${t.specialSupply.newlywed.quota ?? '-'}세대 / ${t.specialSupply.newlywed.totalApps ?? '-'}건 (${t.specialSupply.newlywed.compRatio !== null ? t.specialSupply.newlywed.compRatio + ':1' : '-'})`
                      : '-'}
                  </td>
                  <td className="py-2 px-3 text-slate-600">
                    {t.specialSupply.firstLife
                      ? `${t.specialSupply.firstLife.quota ?? '-'}세대 / ${t.specialSupply.firstLife.totalApps ?? '-'}건 (${t.specialSupply.firstLife.compRatio !== null ? t.specialSupply.firstLife.compRatio + ':1' : '-'})`
                      : '-'}
                  </td>
                  <td className="py-2 px-3 text-slate-600">
                    {t.specialSupply.multiChild
                      ? `${t.specialSupply.multiChild.quota ?? '-'}세대 / ${t.specialSupply.multiChild.totalApps ?? '-'}건 (${t.specialSupply.multiChild.compRatio !== null ? t.specialSupply.multiChild.compRatio + ':1' : '-'})`
                      : '-'}
                  </td>
                  <td className="py-2 px-3 text-slate-600">
                    {t.specialSupply.elderlyParent
                      ? `${t.specialSupply.elderlyParent.quota ?? '-'}세대 / ${t.specialSupply.elderlyParent.totalApps ?? '-'}건 (${t.specialSupply.elderlyParent.compRatio !== null ? t.specialSupply.elderlyParent.compRatio + ':1' : '-'})`
                      : '-'}
                  </td>
                  <td className="py-2 px-3 text-slate-600 font-sans">
                    {t.specialSupply.newborn === 'not_applicable' ? (
                      <span className="text-[11px] text-amber-700 font-medium">제도 미적용</span>
                    ) : t.specialSupply.newborn ? (
                      `${t.specialSupply.newborn.quota ?? '-'}세대 / ${t.specialSupply.newborn.totalApps ?? '-'}건`
                    ) : (
                      '-'
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 2) 일반공급 접수 및 당첨가점 실적 테이블 */}
      <div className="space-y-2 pt-2">
        <div className="flex items-center justify-between">
          <h3 className="text-xs sm:text-sm font-bold text-slate-800 flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-blue-500" />
            일반공급 1순위 경쟁률 및 당첨 가점 실적
          </h3>
          <span className="text-[11px] text-slate-400">
            85㎡ 초과 추첨 100% 평형은 가점 대상 제외
          </span>
        </div>

        <div className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 font-bold">
                <th className="py-2 px-3">타입</th>
                <th className="py-2 px-3">공급방식</th>
                <th className="py-2 px-3 text-center">공급세대수</th>
                <th className="py-2 px-3 text-center">해당지역 접수</th>
                <th className="py-2 px-3 text-center">경쟁률</th>
                <th className="py-2 px-3 text-center">가점 최저</th>
                <th className="py-2 px-3 text-center">가점 최고</th>
                <th className="py-2 px-3 text-center">가점 평균</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-slate-800 font-mono">
              {activeBenchmark.types.map((t, idx) => (
                <tr key={idx} className="hover:bg-slate-50/70">
                  <td className="py-2 px-3 font-bold text-slate-900">{t.typeCode}</td>
                  <td className="py-2 px-3 font-sans">
                    <span
                      className={`inline-block px-1.5 py-0.5 rounded text-[11px] ${
                        t.supplyCategory === 'under85'
                          ? 'bg-slate-100 text-slate-700'
                          : 'bg-indigo-50 text-indigo-700'
                      }`}
                    >
                      {t.supplyMethodDescription}
                    </span>
                  </td>
                  <td className="py-2 px-3 text-center font-bold">
                    {t.generalSupply.quota !== null ? `${t.generalSupply.quota}세대` : '-'}
                  </td>
                  <td className="py-2 px-3 text-center">
                    {t.generalSupply.localApps !== null ? `${t.generalSupply.localApps.toLocaleString()}명` : '-'}
                  </td>
                  <td className="py-2 px-3 text-center font-bold text-blue-700">
                    {t.generalSupply.compRatio !== null ? `${t.generalSupply.compRatio}:1` : '-'}
                  </td>
                  <td className="py-2 px-3 text-center">
                    {t.generalSupply.pointsMin !== null ? `${t.generalSupply.pointsMin}점` : '-'}
                  </td>
                  <td className="py-2 px-3 text-center">
                    {t.generalSupply.pointsMax !== null ? `${t.generalSupply.pointsMax}점` : '-'}
                  </td>
                  <td className="py-2 px-3 text-center font-bold text-slate-900">
                    {t.generalSupply.pointsAvg !== null ? `${t.generalSupply.pointsAvg}점` : '-'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="text-[11px] text-slate-400 mt-1">
          출처: {activeBenchmark.officialSourceNote}
        </div>
      </div>
    </div>
  );
}
