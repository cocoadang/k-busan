import React, { useState, useEffect, useRef } from 'react';
import {
  RotateCcw,
  Layers,
  MapPin,
  Split,
  Scale,
} from 'lucide-react';
import { RedevelopmentProject } from '../../../src/types/redevelopment.ts';
import { ProjectPlanConfig } from '../../../src/types/planConfig.ts';
import { getProjectPlanConfig } from '../../../src/data/projects/planRegistry.ts';
import { usePlanGestures } from '../../../src/utils/planTouchGestures.ts';
import { InteractiveSitePlan } from './InteractiveSitePlan.tsx';
import { UnitTypeComparison } from './UnitTypeComparison.tsx';
import { PublishedPlanSummary } from './PublishedPlanSummary.tsx';
import { FirestoreUnitTypeDoc } from '../../../src/schema/firestoreSchema.ts';

interface UnitPlanViewProps {
  projects: RedevelopmentProject[];
  selectedProjectId: string;
  onSelectProject: (projectId: string) => void;
}

function ExternalPlanLinks({ links, id }: { links: readonly { label: string; url: string }[]; id: string }) {
  return (
    <ul id={id} className="grid gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
      {links.map(link => (
        <li key={link.url}>
          <a href={link.url} target="_blank" rel="noopener noreferrer"
            className="flex min-h-11 items-center rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-blue-700 hover:bg-blue-50">
            {link.label}
          </a>
        </li>
      ))}
    </ul>
  );
}

function ExternalPlanPreview({ label, sourceUrl, images, sheetLabels }: {
  label: string; sourceUrl: string; images: readonly string[]; sheetLabels?: readonly { area: number; label: string }[];
}) {
  const [index,setIndex] = useState(0);
  const [area,setArea] = useState<number>();
  const [zoom,setZoom] = useState(false);
  const [imageState,setImageState] = useState<{url:string; status:'loaded'|'error'} | null>(null);
  const scrollArea = useRef<HTMLDivElement>(null);
  const areas = Array.from(new Set(sheetLabels?.map(sheet=>sheet.area) ?? [])).sort((a,b)=>a-b);
  const indices = images.flatMap((_,i)=>area === undefined || sheetLabels?.[i]?.area === area ? [i] : []);
  const position = indices.indexOf(index);
  const url = images[index];
  const status = imageState?.url === url ? imageState.status : 'loading';
  const goTo = (next:number) => {
    setIndex(Math.max(0, Math.min(images.length-1,next)));
    setZoom(false);
    scrollArea.current?.scrollTo(0,0);
  };
  return <section aria-label="공개 도면 미리보기" className="min-w-0 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="text-sm font-semibold text-slate-900">{label}</h3>
      <button type="button" aria-pressed={zoom} onClick={()=>{setZoom(value=>!value);scrollArea.current?.scrollTo(0,0);}}
        className="min-h-10 rounded-md border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800">
        {zoom ? '화면에 맞춤' : '확대'}
      </button>
    </div>
    {!!areas.length && <div className="flex flex-wrap items-center gap-2">
      <label htmlFor="external-plan-area" className="text-sm font-medium text-slate-700">전용면적</label>
      <select id="external-plan-area" value={area ?? ''} onChange={e=>{
        const next = e.target.value ? Number(e.target.value) : undefined;
        setArea(next);
        if (next !== undefined && sheetLabels?.[index]?.area !== next) goTo(sheetLabels?.findIndex(sheet=>sheet.area===next) ?? 0);
      }} className="min-h-10 rounded-md border border-slate-300 bg-white px-2 text-sm">
        <option value="">전체</option>
        {areas.map(size=><option key={size} value={size}>{size}㎡</option>)}
      </select>
      <span className="text-xs text-slate-600">도면 {indices.length}장</span>
    </div>}
    {images.length>1 && <div className="flex items-center justify-between gap-2">
      <button type="button" disabled={position<=0} onClick={()=>goTo(indices[position-1])} className="min-h-11 rounded-md border border-slate-300 bg-white px-3 text-sm disabled:opacity-40">이전</button>
      <select aria-label={sheetLabels ? "타입 및 도면" : "도면 페이지"} value={index} onChange={event=>goTo(Number(event.target.value))}
        className="min-h-11 min-w-0 flex-1 rounded-md border border-slate-300 bg-white p-2 text-sm">
        {indices.map(i=><option key={images[i]} value={i}>{sheetLabels?.[i]?.label ?? `${i+1} / ${images.length}장`}</option>)}
      </select>
      <button type="button" disabled={position===indices.length-1} onClick={()=>goTo(indices[position+1])} className="min-h-11 rounded-md border border-slate-300 bg-white px-3 text-sm disabled:opacity-40">다음</button>
    </div>}
    <div ref={scrollArea} aria-label="도면 확대 영역" tabIndex={zoom ? 0 : undefined}
      className={`rounded-md border border-slate-200 bg-white ${zoom ? 'max-h-[65dvh] overflow-auto' : 'overflow-hidden'}`}>
      {status==='error' ? <p role="status" className="p-4 text-sm">원본 이미지를 불러오지 못했습니다. <a href={sourceUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-blue-800 underline">원본에서 보기</a></p> :
        <img key={url} src={url} alt={sheetLabels?.[index]?.label ?? (images.length===1 ? label : `${label} ${index+1}번째 이미지`)}
          decoding="async" onLoad={()=>setImageState({url,status:'loaded'})} onError={()=>setImageState({url,status:'error'})}
          className={zoom ? 'block w-[185%] max-w-none' : 'mx-auto block max-h-[65dvh] w-full object-contain'} />}
    </div>
    {status==='loading' && <p role="status" className="text-xs text-slate-600">원본 도면을 불러오는 중입니다.</p>}
  </section>;
}

function getDefaultType(config: ProjectPlanConfig | null): string {
  if (!config?.capabilities.hasUnitPlans) return '';
  const groups = [...(config.areaGroups ?? [])].sort((a, b) => (b.totalUnits || 0) - (a.totalUnits || 0));
  return groups.find(group => group.types.length)?.types[0] ?? '';
}

export const UnitPlanView: React.FC<UnitPlanViewProps> = ({
  projects,
  selectedProjectId,
  onSelectProject,
}) => {
  // 1. Single Entry Point: ProjectPlanConfig resolution via planRegistry
  const planConfig: ProjectPlanConfig | null = getProjectPlanConfig(selectedProjectId);
  const capabilities = planConfig?.capabilities;
  const displayName =
    planConfig?.displayName ||
    projects.find((p) => p.id === selectedProjectId)?.name ||
    selectedProjectId;

  const unitTypes: FirestoreUnitTypeDoc[] = planConfig?.unitTypes || [];
  const areaGroups = planConfig?.areaGroups || [];
  const buildings = planConfig?.buildings || [];
  const coordinates = planConfig?.coordinates || [];
  const sitePlan = planConfig?.sitePlan || null;
  const planVersion = planConfig?.planVersion || null;

  const [selectedTypeCode, setSelectedTypeCode] = useState(() => getDefaultType(planConfig));
  // Duplex / Multi-level floor selection: '1F' | '2F' | 'B1' | 'both'
  const [duplexFloorView, setDuplexFloorView] = useState<string>('1F');
  // Zoom level for floor plan & site plan
  const [zoomLevel, setZoomLevel] = useState<number>(1);
  // View mode: 'site_layout' (단지 전체 배치도, 기본 진입), 'unit_plan' (단위세대 평면), 'type_compare' (타입 비교)
  const [viewMode, setViewMode] = useState<'site_layout' | 'unit_plan' | 'type_compare'>('site_layout');
  // Selected types for side-by-side comparison (max 3) - Always initialized to empty array (Phase 4E-6)
  const [selectedCompareTypes, setSelectedCompareTypes] = useState<string[]>([]);

  // Building selection and cross-link highlighting
  const [selectedDong, setSelectedDong] = useState<string>(
    (planConfig?.capabilities?.hasBuildingMappings && planConfig?.buildings?.[0]?.buildingNumber) || ''
  );
  const [highlightedBuildings, setHighlightedBuildings] = useState<string[]>([]);
  const [candidateHighlightBuildings, setCandidateHighlightBuildings] = useState<string[]>([]);
  const [highlightNotice, setHighlightNotice] = useState<string | null>(null);

  const siteViewportRef = useRef<HTMLDivElement>(null);

  // Floor plan viewport ref, image ref, and container & image dimensions
  const floorViewportRef = useRef<HTMLDivElement>(null);
  usePlanGestures(floorViewportRef, zoomLevel, setZoomLevel, `${viewMode}:${selectedProjectId}:${selectedTypeCode}`);
  const planImgRef = useRef<HTMLImageElement>(null);
  const prevPlanZoomRef = useRef<number>(zoomLevel);
  const [floorContainerDim, setFloorContainerDim] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });
  const [planImgNaturalSize, setPlanImgNaturalSize] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });

  // Reset ALL project-dependent selections and state when selectedProjectId changes (Phase 4E-6 State Isolation)
  useEffect(() => {
    const cfg = getProjectPlanConfig(selectedProjectId);
    setSelectedTypeCode(getDefaultType(cfg));
    setSelectedDong(
      (cfg?.capabilities?.hasBuildingMappings && cfg?.buildings?.[0]?.buildingNumber) || ''
    );
    setHighlightedBuildings([]);
    setCandidateHighlightBuildings([]);
    setHighlightNotice(null);
    setSelectedCompareTypes([]); // Always empty array on project change
    setZoomLevel(1);
    setDuplexFloorView('1F');
    setPlanImgNaturalSize({ width: 0, height: 0 });

    if (floorViewportRef.current) {
      floorViewportRef.current.scrollLeft = 0;
      floorViewportRef.current.scrollTop = 0;
    }
  }, [selectedProjectId]);

  // Measure floor plan viewport container
  useEffect(() => {
    const vp = floorViewportRef.current;
    if (!vp) return;

    const measure = () => {
      const w = vp.clientWidth;
      const h = vp.clientHeight;
      if (w > 0 && h > 0) {
        setFloorContainerDim({ width: w, height: h });
      }
    };

    measure();

    const ro = new ResizeObserver(measure);
    ro.observe(vp);
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [viewMode, selectedTypeCode, duplexFloorView]);

  // Reset zoom and scroll on type change, duplex floor change, or tab switch
  useEffect(() => {
    setZoomLevel(1);
    if (floorViewportRef.current) {
      floorViewportRef.current.scrollLeft = 0;
      floorViewportRef.current.scrollTop = 0;
    }
  }, [selectedTypeCode, duplexFloorView, viewMode]);

  const currentUnitDoc = unitTypes.find(unit => unit.typeCode === selectedTypeCode);

  // Check if type-level unit counts are verified or unverified placeholders (e.g. samik-beach supply allocation is unverified)
  const isTypeUnitsUnverified =
    capabilities?.hasSupplyAllocation === false ||
    planConfig?.availability?.supplyAllocation === 'source_not_available' ||
    (currentUnitDoc?.units === 0 && currentUnitDoc?.verificationStatus === 'unverified');

  const isDocUnitsUnverified = (doc?: FirestoreUnitTypeDoc): boolean => {
    if (capabilities?.hasSupplyAllocation === false) return true;
    if (planConfig?.availability?.supplyAllocation === 'source_not_available') return true;
    if (!doc) return isTypeUnitsUnverified;
    if (doc.verificationStatus === 'unverified') return true;
    if (doc.units === 0 && doc.verificationStatus !== 'verified') return true;
    return false;
  };

  const formatUnitCount = (units: number | undefined | null, doc?: FirestoreUnitTypeDoc): string => {
    const unverified = isDocUnitsUnverified(doc || currentUnitDoc);
    if (unverified || units === undefined || units === null || (units === 0 && unverified)) {
      return '세대수 미확인';
    }
    return `${units.toLocaleString()}세대`;
  };

  const handleTypeSelect = (typeCode: string) => {
    setSelectedTypeCode(typeCode);
    setZoomLevel(1);
    setDuplexFloorView('1F');
  };

  // Dong selection and bi-directional cross-link handlers
  const handleDongSelect = (dongNum: string) => {
    setSelectedDong(dongNum);
  };

  const handleClearHighlight = () => {
    setHighlightedBuildings([]);
    setCandidateHighlightBuildings([]);
    setHighlightNotice(null);
  };

  const handleGoToSitePlanForType = (typeCode: string) => {
    const matchedUnit = unitTypes.find((u) => u.typeCode === typeCode);
    if (!matchedUnit) return;

    if (matchedUnit.buildingNumbers && matchedUnit.buildingNumbers.length > 0) {
      setHighlightedBuildings(matchedUnit.buildingNumbers);
      setCandidateHighlightBuildings([]);
      setSelectedDong(matchedUnit.buildingNumbers[0]);
      setHighlightNotice(
        `${typeCode} 타입 배치 주동 (총 ${matchedUnit.buildingNumbers.length}개 동: ${matchedUnit.buildingNumbers.join(', ')})`
      );
    } else if (matchedUnit.candidateBuildingNumbers && matchedUnit.candidateBuildingNumbers.length > 0) {
      setHighlightedBuildings([]);
      setCandidateHighlightBuildings(matchedUnit.candidateBuildingNumbers);
      setSelectedDong(matchedUnit.candidateBuildingNumbers[0]);
      setHighlightNotice(
        `${typeCode} 타입: ${matchedUnit.candidateBuildingNumbers.join(', ')} 후보동 (배치 미확정)`
      );
    } else {
      setHighlightedBuildings([]);
      setCandidateHighlightBuildings([]);
      setHighlightNotice(
        `${typeCode} 타입: 도면/배치도상 세부 배치 확인 필요`
      );
    }
    setViewMode('site_layout');
    setZoomLevel(1);
  };

  const handleSelectTypeFromDong = (typeCode: string) => {
    const matchedUnit = unitTypes.find((u) => u.typeCode === typeCode);
    if (matchedUnit) {
      handleTypeSelect(matchedUnit.typeCode);
      setViewMode('unit_plan');
    }
  };

  // Type Comparison handlers
  const handleToggleCompareType = (typeCode: string) => {
    setSelectedCompareTypes((prev) => {
      if (prev.includes(typeCode)) {
        return prev.filter((t) => t !== typeCode);
      }
      if (prev.length >= 3) {
        return prev;
      }
      return [...prev, typeCode];
    });
  };

  const handleRemoveCompareType = (typeCode: string) => {
    setSelectedCompareTypes((prev) => prev.filter((t) => t !== typeCode));
  };

  const handleClearCompareTypes = () => {
    setSelectedCompareTypes([]);
  };

  const handleResetZoom = () => {
    setZoomLevel(1);
    const viewport = siteViewportRef.current ?? floorViewportRef.current;
    if (viewport) {
      viewport.scrollLeft = 0;
      viewport.scrollTop = 0;
    }
  };

  // Natural image load measurement
  const handlePlanImageLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    if (img.naturalWidth > 0 && img.naturalHeight > 0) {
      setPlanImgNaturalSize({
        width: img.naturalWidth,
        height: img.naturalHeight,
      });
    }
  };

  // Floor plan fit calculation
  const floorAvailW = floorContainerDim.width || 360;
  const floorAvailH = floorContainerDim.height || 480;
  const isMobilePlan = typeof window !== 'undefined' && window.innerWidth < 640;
  const planPadX = isMobilePlan ? 12 : 24;
  const planPadY = isMobilePlan ? 12 : 24;
  const usablePlanW = Math.max(100, floorAvailW - planPadX);
  const usablePlanH = Math.max(100, floorAvailH - planPadY);

  const natPlanW = planImgNaturalSize.width > 0 ? planImgNaturalSize.width : 1600;
  const natPlanH = planImgNaturalSize.height > 0 ? planImgNaturalSize.height : 1200;
  const planAspect = natPlanW / natPlanH;

  let planFitWidth: number;
  let planFitHeight: number;

  if (isMobilePlan) {
    planFitWidth = usablePlanW;
    planFitHeight = Math.round(usablePlanW / planAspect);
    if (usablePlanH > 150 && planFitHeight > usablePlanH) {
      planFitHeight = usablePlanH;
      planFitWidth = Math.round(usablePlanH * planAspect);
    }
  } else {
    const scaleW = usablePlanW / natPlanW;
    const scaleH = usablePlanH / natPlanH;
    const fitScale = Math.min(scaleW, scaleH);
    planFitWidth = Math.round(natPlanW * fitScale);
    planFitHeight = Math.round(natPlanH * fitScale);
  }

  const planStageWidth = Math.round(planFitWidth * zoomLevel);
  const planStageHeight = Math.round(planFitHeight * zoomLevel);

  // Relative center preservation when zooming floor plan
  useEffect(() => {
    const vp = floorViewportRef.current;
    const prevZoom = prevPlanZoomRef.current;
    prevPlanZoomRef.current = zoomLevel;

    if (!vp || planFitWidth <= 0) return;

    if (zoomLevel === 1) {
      vp.scrollLeft = 0;
      vp.scrollTop = 0;
      return;
    }

    if (prevZoom > 0 && prevZoom !== zoomLevel) {
      const oldW = Math.round(planFitWidth * prevZoom);
      const oldH = Math.round(planFitHeight * prevZoom);
      const newW = Math.round(planFitWidth * zoomLevel);
      const newH = Math.round(planFitHeight * zoomLevel);

      const centerRelX = (vp.scrollLeft + vp.clientWidth / 2) / oldW;
      const centerRelY = (vp.scrollTop + vp.clientHeight / 2) / oldH;

      const targetLeft = centerRelX * newW - vp.clientWidth / 2;
      const targetTop = centerRelY * newH - vp.clientHeight / 2;

      requestAnimationFrame(() => {
        if (vp) {
          const maxLeft = Math.max(0, newW - vp.clientWidth);
          const maxTop = Math.max(0, newH - vp.clientHeight);
          vp.scrollLeft = Math.max(0, Math.min(maxLeft, targetLeft));
          vp.scrollTop = Math.max(0, Math.min(maxTop, targetTop));
        }
      });
    }
  }, [zoomLevel, planFitWidth, planFitHeight]);

  const isDuplex = !!(currentUnitDoc?.sourceAsset?.isDuplex || currentUnitDoc?.sourceAsset?.isMultiLevel);

  // Asset paths for current unit
  const primaryAssetPath =
    currentUnitDoc?.sourceAsset?.primaryAssetPath ||
    currentUnitDoc?.sourceAsset?.assetPath ||
    currentUnitDoc?.sourceAsset?.imageUrl ||
    null;

  const secondaryAssetPath =
    currentUnitDoc?.sourceAsset?.secondaryAssetPath ||
    currentUnitDoc?.sourceAsset?.secondaryImageUrl ||
    null;

  const tertiaryAssetPath =
    currentUnitDoc?.sourceAsset?.tertiaryAssetPath ||
    currentUnitDoc?.sourceAsset?.tertiaryImageUrl ||
    null;

  const unitFloors: Array<{ floorId: string; label: string; assetPath: string }> = (() => {
    if (currentUnitDoc?.sourceAsset?.floors && currentUnitDoc.sourceAsset.floors.length > 0) {
      return currentUnitDoc.sourceAsset.floors.map((f) => ({
        floorId: f.floorId,
        label: f.label,
        assetPath: f.assetPath,
      }));
    }
    const list: Array<{ floorId: string; label: string; assetPath: string }> = [];
    if (primaryAssetPath) {
      list.push({
        floorId: '1F',
        label: currentUnitDoc?.sourceAsset?.floor1Label || '1F (하층 도면)',
        assetPath: primaryAssetPath,
      });
    }
    if (secondaryAssetPath) {
      list.push({
        floorId: '2F',
        label: currentUnitDoc?.sourceAsset?.floor2Label || '2F (상층 도면)',
        assetPath: secondaryAssetPath,
      });
    }
    if (tertiaryAssetPath) {
      list.push({
        floorId: 'B1',
        label: currentUnitDoc?.sourceAsset?.floor3Label || 'B1 (지하1층 도면)',
        assetPath: tertiaryAssetPath,
      });
    }
    return list;
  })();

  const activeFloor = unitFloors.find((f) => f.floorId === duplexFloorView) || unitFloors[0];
  const activePlanSrc = isDuplex && duplexFloorView !== 'both'
    ? (activeFloor?.assetPath || primaryAssetPath)
    : (duplexFloorView === '2F' && secondaryAssetPath ? secondaryAssetPath : primaryAssetPath);

  // Capability checks
  const canShowSitePlan = !!(capabilities?.hasSitePlan && sitePlan?.assetPath);
  const canShowUnitPlans = !!(capabilities?.hasUnitPlans && areaGroups.length > 0 && currentUnitDoc);
  const canShowComparison = !!(capabilities?.hasUnitComparison && unitTypes.length > 0);

  const totalUnits = planVersion?.totalSupplySummary?.totalUnits || planVersion?.totalUnitsInPlanSet;
  const showUnitTypeSelector = viewMode === 'unit_plan' && canShowUnitPlans;
  const zoomTarget = viewMode === 'site_layout' && canShowSitePlan ? 'site'
    : showUnitTypeSelector ? 'plan' : null;

  return (
    <section id="unit-plan-view-container" aria-label="사업지 도면" className="min-w-0 space-y-3 rounded-xl border border-slate-200 bg-white p-3 sm:space-y-4 sm:p-4">
      <header id="plan-toolbar" className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 md:flex md:flex-wrap">
        <select
          id="plan-project-select"
          aria-label="사업지 선택"
          value={selectedProjectId}
          onChange={(event) => onSelectProject(event.target.value)}
          className="col-start-1 row-start-1 min-h-11 w-full min-w-0 cursor-pointer rounded-lg border border-slate-300 bg-white px-2.5 text-sm font-semibold text-slate-800 md:w-auto md:min-w-36"
        >
          {projects.map((project) => {
            const config = getProjectPlanConfig(project.id);
            const isPrepared = config?.capabilities?.hasSitePlan || config?.capabilities?.hasUnitPlans
              || config?.externalPlanLinks?.sitePlan?.length || config?.externalPlanLinks?.unitPlans?.length;
            return <option key={project.id} value={project.id}>{config?.displayName || project.name}{!isPrepared && ' (준비중)'}</option>;
          })}
        </select>

        {totalUnits ? (
          <span className="col-start-2 row-start-1 whitespace-nowrap text-xs font-medium text-slate-500 md:order-last md:ml-auto">
            총 {totalUnits.toLocaleString('ko-KR')}세대
          </span>
        ) : null}

        <div role="group" aria-label="도면 보기" className={`col-start-1 row-start-2 flex min-w-0 gap-0.5 rounded-lg border border-slate-200 bg-slate-100 p-0.5 md:gap-1 md:p-1 ${!zoomTarget || showUnitTypeSelector ? 'col-span-2' : ''}`}>
          {([
            ['site_layout', 'tab-btn-site-layout', '전체 배치도', MapPin],
            ['unit_plan', 'tab-btn-unit-plan', '단위세대 평면', Layers],
            ['type_compare', 'tab-btn-type-compare', '타입 비교', Scale],
          ] as const).map(([mode, id, label, Icon]) => (
            <button
              key={mode}
              id={id}
              type="button"
              aria-pressed={viewMode === mode}
              onClick={() => {
                setViewMode(mode);
                setZoomLevel(1);
              }}
              className={`flex min-h-10 flex-1 cursor-pointer items-center justify-center gap-1 rounded-md px-0.5 text-center text-[11px] font-bold leading-tight transition-colors md:px-2 md:text-sm lg:px-3 ${viewMode === mode
                ? 'bg-blue-600 text-white'
                : 'text-slate-700 hover:bg-white/60'}`}
            >
              <Icon className="hidden size-4 shrink-0 md:block" aria-hidden="true" />
              <span className="break-keep md:whitespace-nowrap">{label}</span>
              {mode === 'type_compare' && selectedCompareTypes.length > 0 && (
                <span className={`rounded-full px-1 text-[10px] ${viewMode === mode ? 'bg-blue-800 text-white' : 'bg-blue-100 text-blue-800'}`}>
                  {selectedCompareTypes.length}
                </span>
              )}
            </button>
          ))}
        </div>

        {showUnitTypeSelector && (
          <select
            id="unit-plan-type-select"
            aria-label="평면 타입 선택"
            value={selectedTypeCode}
            onChange={event => handleTypeSelect(event.target.value)}
            className="col-start-1 row-start-3 min-h-11 w-full min-w-0 cursor-pointer rounded-lg border border-slate-300 bg-white px-2.5 text-sm font-semibold text-slate-800 md:w-64 lg:w-80"
          >
            {areaGroups.map(group => (
              <optgroup key={group.groupCode} label={group.name}>
                {group.types.map(typeCode => {
                  const unit = unitTypes.find(doc => doc.typeCode === typeCode);
                  const details = [group.name, typeCode, ...(unit?.specialFeatures ?? []), formatUnitCount(unit?.units, unit)];
                  return <option key={typeCode} value={typeCode}>{details.join(' · ')}</option>;
                })}
              </optgroup>
            ))}
          </select>
        )}

        {zoomTarget && (
          <button
            id={`${zoomTarget}-zoom-reset-btn`}
            type="button"
            onClick={handleResetZoom}
            className={`col-start-2 flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs font-bold text-slate-700 hover:bg-white ${showUnitTypeSelector ? 'row-start-3' : 'row-start-2'}`}
            aria-label="화면맞춤"
            title="화면맞춤"
          >
            <RotateCcw className="size-3.5" aria-hidden="true" />
            <span className="hidden w-12 tabular-nums md:inline">{zoomLevel === 1 ? '화면맞춤' : `${Math.round(zoomLevel * 100)}%`}</span>
          </button>
        )}
      </header>

      <div className="space-y-3 sm:space-y-4">
        {/* 1. Master Site Layout Mode */}
        {viewMode === 'site_layout' && (
          <div id="master-site-layout-panel" className="min-w-0">
            {canShowSitePlan ? (
              <InteractiveSitePlan
                sitePlanAsset={sitePlan?.assetPath || null}
                viewportRef={siteViewportRef}
                coordinates={capabilities?.hasInteractiveCoordinates && coordinates ? coordinates : []}
                buildings={buildings}
                selectedBuilding={selectedDong}
                onSelectBuilding={handleDongSelect}
                highlightedBuildings={highlightedBuildings}
                candidateBuildings={candidateHighlightBuildings}
                highlightNotice={highlightNotice}
                onClearHighlight={handleClearHighlight}
                onSelectType={handleSelectTypeFromDong}
                unitTypes={unitTypes}
                zoomLevel={zoomLevel}
                onZoomChange={setZoomLevel}
              />
            ) : planConfig?.externalPlanLinks?.sitePlan?.length ? (
              <div key={`${planConfig.projectId}-site`} className="space-y-2">
                {planConfig.publishedPlan && <PublishedPlanSummary plan={planConfig.publishedPlan} view="site"/>}
                {planConfig.externalPlanImages?.sitePlan && <ExternalPlanPreview {...planConfig.externalPlanImages.sitePlan}/>}
                <ExternalPlanLinks id="site-plan-source-links" links={planConfig.externalPlanLinks.sitePlan} />
              </div>
            ) : (
              <div id="site-plan-empty-state" className="p-8 sm:p-12 text-center">
                <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-slate-100 flex items-center justify-center text-slate-400">
                  <MapPin className="w-8 h-8" />
                </div>
                <h3 className="text-base sm:text-lg font-bold text-slate-800 mb-1">
                  배치도 자료 준비중
                </h3>
                <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto mb-4 leading-relaxed">
                  {displayName} 공식 단지배치도 자료가 확보되는 대로 업데이트될 예정입니다.
                </p>
                {planConfig?.notices && planConfig.notices.length > 0 && (
                  <div className="max-w-md mx-auto bg-slate-50 rounded-lg p-3 text-left border border-slate-200 space-y-1">
                    {planConfig.notices.map((notice, idx) => (
                      <p key={idx} className="text-xs text-slate-600 flex items-start gap-1.5">
                        <span className="text-slate-400">•</span>
                        <span>{notice}</span>
                      </p>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* 2. Unit Floor Plan Mode */}
        {viewMode === 'unit_plan' && (
          <div className="space-y-4 sm:space-y-6">
            {canShowUnitPlans ? (
              <>
                <div className="min-w-0 space-y-3 rounded-xl border border-slate-200 bg-white p-3 shadow-xs sm:p-5">
                  {isDuplex && unitFloors.length > 1 && (
                    <div className="ml-auto flex w-fit items-center gap-0.5 rounded-lg border border-blue-200 bg-blue-50 p-0.5" id="duplex-floor-tabs">
                      {unitFloors.map((fl) => (
                        <button
                          key={fl.floorId}
                          id={`duplex-floor-${fl.floorId.toLowerCase()}-btn`}
                          onClick={() => setDuplexFloorView(fl.floorId)}
                          className={`px-2.5 py-1 rounded text-xs font-bold cursor-pointer transition-all ${
                            duplexFloorView === fl.floorId
                              ? 'bg-blue-600 text-white shadow-xs'
                              : 'text-blue-900 hover:bg-blue-100/80'
                          }`}
                        >
                          {fl.floorId}
                        </button>
                      ))}
                      <button
                        id="duplex-floor-both-btn"
                        onClick={() => setDuplexFloorView('both')}
                        className={`px-2 py-1 rounded text-xs font-bold cursor-pointer transition-all flex items-center gap-1 ${
                          duplexFloorView === 'both'
                            ? 'bg-blue-600 text-white shadow-xs'
                            : 'text-blue-900 hover:bg-blue-100/80'
                        }`}
                      >
                        <Split className="w-3 h-3 shrink-0" />
                        <span>병렬</span>
                      </button>
                    </div>
                  )}

                  {/* Floor Plan Viewport: Fit to width & height, real zoom, overflow-auto panning */}
                  <div
                    id="floor-plan-viewport"
                    ref={floorViewportRef}
                    tabIndex={0}
                    role="region"
                    aria-label="단위세대 평면도"
                    aria-keyshortcuts="= - 0"
                    title="위로 드래그하여 확대, 아래로 드래그하여 축소"
                    data-zoom={zoomLevel}
                    data-fit-width={planFitWidth}
                    data-fit-height={planFitHeight}
                    data-stage-width={planStageWidth}
                    data-stage-height={planStageHeight}
                    className="relative border border-slate-200 rounded-xl overflow-auto bg-slate-100/80 p-2 sm:p-4 h-[55vh] sm:h-[68vh] lg:h-[72vh] min-h-[340px] max-h-[760px] w-full max-w-full select-none pointer-fine:cursor-ns-resize"
                    style={{
                      touchAction: 'none',
                      overscrollBehavior: 'contain',
                    }}
                  >
                    <div
                      id="floor-plan-scroll-content"
                      className={`min-w-full min-h-full flex ${
                        zoomLevel === 1 ? 'justify-center items-center m-auto' : 'justify-start items-start'
                      }`}
                      style={{
                        minWidth: '100%',
                        minHeight: '100%',
                        width: zoomLevel === 1 ? '100%' : 'max-content',
                        height: zoomLevel === 1 ? '100%' : 'max-content',
                      }}
                    >
                      {isDuplex && duplexFloorView === 'both' ? (
                        <div
                          id="floor-plan-duplex-both-stage"
                          className={`relative shrink-0 select-none grid gap-3 sm:gap-4 p-1 ${
                            unitFloors.length >= 3 ? 'grid-cols-1 md:grid-cols-3' : 'grid-cols-1 md:grid-cols-2'
                          }`}
                          style={{
                            width: `${planStageWidth}px`,
                            minHeight: `${planStageHeight}px`,
                            maxWidth: 'none',
                            maxHeight: 'none',
                            flex: 'none',
                          }}
                        >
                          {unitFloors.map((fl, idx) => (
                            <div
                              key={fl.floorId || idx}
                              id={`floor-plan-both-${fl.floorId.toLowerCase()}`}
                              className="bg-white rounded-xl border border-slate-200 p-2 sm:p-3 shadow-xs flex flex-col space-y-2 min-w-0"
                            >
                              <span
                                className={`text-xs font-bold ${
                                  idx === 0
                                    ? 'text-blue-700'
                                    : idx === 1
                                    ? 'text-purple-700'
                                    : 'text-emerald-700'
                                }`}
                              >
                                {fl.label}
                              </span>
                              <div className="flex-1 flex items-center justify-center min-h-[220px] bg-slate-50 rounded-lg overflow-hidden border border-slate-100 p-1">
                                {fl.assetPath ? (
                                  <img
                                    src={fl.assetPath}
                                    loading="lazy"
                                    decoding="async"
                                    alt={`${selectedTypeCode} ${fl.label}`}
                                    className="w-full h-full object-contain block mx-auto rounded select-none pointer-events-none"
                                    referrerPolicy="no-referrer"
                                  />
                                ) : (
                                  <span className="text-xs text-slate-400">도면 이미지가 없습니다</span>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="flex flex-col items-center justify-center w-full p-1 min-w-0">
                          {isDuplex && (
                            <div className="mb-2 text-xs font-bold text-slate-700 flex items-center gap-1.5 bg-white/90 px-3 py-1 rounded-full border border-slate-200 shadow-2xs">
                              <span className="w-2 h-2 rounded-full bg-blue-600"></span>
                              <span>{selectedTypeCode} {activeFloor?.label || (duplexFloorView === '2F' ? '2F (상층 도면)' : '1F (하층 도면)')}</span>
                            </div>
                          )}
                          <div
                            id="floor-plan-image-stage"
                            className="relative shrink-0 select-none leading-none rounded-xl border border-slate-300 shadow-xs bg-white overflow-hidden"
                            style={{
                              position: 'relative',
                              width: `${planStageWidth}px`,
                              height: `${planStageHeight}px`,
                              maxWidth: 'none',
                              maxHeight: 'none',
                              flex: 'none',
                            }}
                          >
                            {activePlanSrc ? (
                              <img
                                id={`plan-asset-img-${selectedTypeCode}`}
                                ref={planImgRef}
                                src={activePlanSrc}
                                decoding="async"
                                alt={`${currentUnitDoc?.typeName || selectedTypeCode} 평면도`}
                                className="w-full h-full object-contain block select-none pointer-events-none"
                                style={{
                                  width: '100%',
                                  height: '100%',
                                  display: 'block',
                                  maxWidth: 'none',
                                  maxHeight: 'none',
                                }}
                                referrerPolicy="no-referrer"
                                onLoad={handlePlanImageLoad}
                              />
                            ) : (
                              <div className="w-full h-full min-h-[300px] flex items-center justify-center text-slate-400 text-xs">
                                도면 이미지가 없습니다
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Step 4: 핵심 정보 (평면 기본 특징) */}
                <div className="bg-white rounded-xl border border-slate-200 p-3.5 sm:p-5 shadow-xs space-y-4">
                  <div className="flex items-center gap-2 border-b border-slate-100 pb-2">
                    <span className="w-2 h-2 rounded-full bg-blue-600"></span>
                    <h4 className="text-xs sm:text-sm font-bold text-slate-900">
                      평면 기본 특징
                    </h4>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                    <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-200">
                      <span className="text-slate-500 block text-[11px]">전용면적</span>
                      <strong className="text-slate-900 text-sm font-bold">
                        {currentUnitDoc?.netAreaM2 != null ? `${currentUnitDoc.netAreaM2}㎡` : '미확인'} ({currentUnitDoc?.areaGroup}㎡군)
                      </strong>
                    </div>

                    <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-200">
                      <span className="text-slate-500 block text-[11px]">세대수</span>
                      <strong className={`text-sm font-bold ${isTypeUnitsUnverified ? 'text-slate-700' : 'text-blue-700'}`}>
                        {formatUnitCount(currentUnitDoc?.units, currentUnitDoc)}
                      </strong>
                    </div>

                    <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-200">
                      <span className="text-slate-500 block text-[11px]">특화 설계</span>
                      <strong className="text-slate-900 font-semibold">
                        {currentUnitDoc?.specialFeatures && currentUnitDoc.specialFeatures.length > 0
                          ? currentUnitDoc.specialFeatures.join(', ')
                          : currentUnitDoc?.netAreaM2 == null ? '확인 필요' : '일반 평면'}
                      </strong>
                    </div>

                    <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-200">
                      <span className="text-slate-500 block text-[11px]">구조 형태</span>
                      <strong className="text-slate-900 font-semibold">
                        {isDuplex ? '복층 설계 (내부계단)' : currentUnitDoc?.netAreaM2 == null ? '원본 도면 참조' : '단층 설계'}
                      </strong>
                    </div>
                  </div>
                </div>

                {/* Step 5: 공급계획 */}
                {currentUnitDoc?.allocation && (
                  <div className="bg-white rounded-xl border border-slate-200 p-3.5 sm:p-5 shadow-xs space-y-3">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                      <span className="text-xs sm:text-sm font-bold text-slate-900 flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-blue-600"></span>
                        조합자료상 공급계획
                      </span>
                      <span className="text-xs font-bold text-slate-900">
                        {isTypeUnitsUnverified && currentUnitDoc.allocation.totalUnits === 0
                          ? '총 세대수 미확인'
                          : `총 ${currentUnitDoc.allocation.totalUnits.toLocaleString()}세대`}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-center text-xs">
                      <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-200">
                        <span className="text-slate-500 block text-[11px] mb-0.5">조합원</span>
                        <strong
                          className={`text-sm font-bold ${
                            isTypeUnitsUnverified && currentUnitDoc.allocation.memberUnits === 0
                              ? 'text-slate-600 font-semibold'
                              : 'text-blue-700'
                          }`}
                        >
                          {isTypeUnitsUnverified && currentUnitDoc.allocation.memberUnits === 0
                            ? '미확인'
                            : `${currentUnitDoc.allocation.memberUnits.toLocaleString()}세대`}
                        </strong>
                      </div>
                      <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-200">
                        <span className="text-slate-500 block text-[11px] mb-0.5">일반분양</span>
                        <strong
                          className={`text-sm font-bold ${
                            isTypeUnitsUnverified && currentUnitDoc.allocation.generalSaleUnits === 0
                              ? 'text-slate-600 font-semibold'
                              : 'text-emerald-700'
                          }`}
                        >
                          {isTypeUnitsUnverified && currentUnitDoc.allocation.generalSaleUnits === 0
                            ? '미확인'
                            : `${currentUnitDoc.allocation.generalSaleUnits.toLocaleString()}세대`}
                        </strong>
                      </div>
                      <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-200">
                        <span className="text-slate-500 block text-[11px] mb-0.5">보류시설</span>
                        <strong
                          className={`text-sm font-bold ${
                            isTypeUnitsUnverified && currentUnitDoc.allocation.reservedUnits === 0
                              ? 'text-slate-600 font-semibold'
                              : 'text-slate-700'
                          }`}
                        >
                          {isTypeUnitsUnverified && currentUnitDoc.allocation.reservedUnits === 0
                            ? '미확인'
                            : `${currentUnitDoc.allocation.reservedUnits.toLocaleString()}세대`}
                        </strong>
                      </div>
                    </div>

                    {isTypeUnitsUnverified && (
                      <p className="text-[11px] text-slate-500 leading-normal">
                        ※ 관리처분계획인가 전 단계로 타입별 세부 공급 세대수는 공식 미확인 상태입니다.
                      </p>
                    )}
                  </div>
                )}
              </>
            ) : planConfig?.externalPlanLinks?.unitPlans?.length ? (
              <div key={`${planConfig.projectId}-units`} className="space-y-2">
                {planConfig.publishedPlan && <PublishedPlanSummary plan={planConfig.publishedPlan} view="units"/>}
                {planConfig.externalPlanImages?.unitPlans && <ExternalPlanPreview {...planConfig.externalPlanImages.unitPlans}/>}
                <ExternalPlanLinks id="unit-plan-source-links" links={planConfig.externalPlanLinks.unitPlans} />
              </div>
            ) : (
              <div id="unit-plan-empty-state" className="bg-white rounded-xl border border-slate-200 p-8 sm:p-12 text-center shadow-xs">
                <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-slate-100 flex items-center justify-center text-slate-400">
                  <Layers className="w-8 h-8" />
                </div>
                <h3 className="text-base sm:text-lg font-bold text-slate-800 mb-1">
                  단위세대 평면 자료 준비중
                </h3>
                <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto mb-4 leading-relaxed">
                  {displayName} 공식 평면도 자료가 확보되는 대로 업데이트될 예정입니다.
                </p>
                {planConfig?.notices && planConfig.notices.length > 0 && (
                  <div className="max-w-md mx-auto bg-slate-50 rounded-lg p-3 text-left border border-slate-200 space-y-1">
                    {planConfig.notices.map((notice, idx) => (
                      <p key={idx} className="text-xs text-slate-600 flex items-start gap-1.5">
                        <span className="text-slate-400">•</span>
                        <span>{notice}</span>
                      </p>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* 3. Type Comparison Mode */}
        {viewMode === 'type_compare' && (
          <div>
            {canShowComparison ? (
              <UnitTypeComparison
                unitTypes={unitTypes}
                areaGroups={areaGroups}
                selectedCompareTypes={selectedCompareTypes}
                onToggleCompareType={handleToggleCompareType}
                onRemoveCompareType={handleRemoveCompareType}
                onClearCompareTypes={handleClearCompareTypes}
                onGoToSitePlan={handleGoToSitePlanForType}
                onSelectTypeForDetail={handleSelectTypeFromDong}
              />
            ) : (
              <div id="type-compare-empty-state" className="bg-white rounded-xl border border-slate-200 p-8 sm:p-12 text-center shadow-xs">
                <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-slate-100 flex items-center justify-center text-slate-400">
                  <Scale className="w-8 h-8" />
                </div>
                <h3 className="text-base sm:text-lg font-bold text-slate-800 mb-1">
                  타입 비교 준비중
                </h3>
                <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto leading-relaxed">
                  평면 자료 확보 후 타입 비교를 제공할 예정입니다.
                </p>
              </div>
            )}
          </div>
        )}

      </div>
    </section>
  );
};
