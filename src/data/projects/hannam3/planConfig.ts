import type { ProjectPlanConfig } from '../../../types/planConfig.ts';
import { HANNAM3_SOURCES } from './sourceLinks.ts';
import publicPlanImages from './publicPlanImages.json';
import { hannam3PublishedPlan } from './publishedPlan.ts';
import { hannam3HistoricalSheetLabels } from './unitSheetLabels.ts';

export const hannam3PlanConfig: ProjectPlanConfig = {
  projectId: 'hannam-3',
  projectName: '한남 제3재정비촉진구역 주택재개발정비사업',
  displayName: '한남3구역',
  capabilities: {
    hasSitePlan: false, hasUnitPlans: false, hasUnitComparison: false,
    hasInteractiveCoordinates: false, hasBuildingMappings: false, hasSupplyAllocation: false,
  },
  availability: {
    sitePlan: 'source_available', unitPlans: 'source_available', unitComparison: 'source_not_available',
    buildingMappings: 'source_not_available', supplyAllocation: 'source_not_available',
  },
  publishedPlan: hannam3PublishedPlan,
  externalPlanLinks: {
    sitePlan: [
      { label: '조합 공개 배치도', url: HANNAM3_SOURCES.layout },
      { label: '2025.05.29 · 지형도면 고시', url: HANNAM3_SOURCES.planNotice },
    ],
    unitPlans: [
      { label: '2019.03.29 인가본 · 단위세대 평면도', url: HANNAM3_SOURCES.unitPlans },
    ],
  },
  externalPlanImages: {
    sitePlan: { label: '조합 공개 배치도 · 최신 계획과 별도', sourceUrl: HANNAM3_SOURCES.layout, images: publicPlanImages.sitePlan },
    unitPlans: { label: '2019.03.29 인가본 · 단위세대 평면도', sourceUrl: HANNAM3_SOURCES.unitPlans, images: publicPlanImages.unitPlans, sheetLabels: hannam3HistoricalSheetLabels },
  },
  documentStatus: 'historical',
  evidenceSources: [
    { sourceId: 'hannam3-seoul-2026-plan', sourceType: 'official', title: '서울시 한남3구역 사업개요 및 형별 세대수',
      issuer: '서울특별시', publishedAt: '2026-11-26', documentStatus: 'proposal',
      evidenceUrl: HANNAM3_SOURCES.siteStart, verificationStatus: 'verified',
      evidenceNotes: '서울시 보도자료 2·7쪽의 변경 계획. 세부 주동 및 호별 배정표는 포함하지 않음.' },
    { sourceId: 'hannam3-layout-association', sourceType: 'association', title: '조합 공개 배치도',
      documentStatus: 'unknown', evidenceUrl: HANNAM3_SOURCES.layout, verificationStatus: 'verified',
      evidenceNotes: '공개 원본. 도면 작성일과 최신 인허가 반영 여부는 확인되지 않음.' },
    { sourceId: 'hannam3-unit-plans-2019', sourceType: 'official', title: '2019년 사업시행인가 당시 단위세대 평면도',
      documentStatus: 'historical', evidenceUrl: HANNAM3_SOURCES.unitPlans, verificationStatus: 'verified',
      evidenceNotes: '인가 당시 5,816세대 기준 자료. 최신 5,970세대 계획과 구분.' },
    { sourceId: 'hannam3-statutory-map-2025', sourceType: 'official', title: '재정비촉진계획 변경 및 지형도면',
      issuer: '서울특별시', documentNumber: '서울특별시 고시 제2025-294호', publishedAt: '2025-05-29',
      documentStatus: 'confirmed', evidenceUrl: HANNAM3_SOURCES.planNotice, verificationStatus: 'verified' },
  ],
};
