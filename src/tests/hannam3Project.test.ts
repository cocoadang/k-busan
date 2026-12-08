import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { curateNewsDocuments } from '../analyzer/relatednessGate.ts';
import { ProjectDropdown } from '../components/ProjectSelector.tsx';
import { UnitPlanView } from '../../apps/redevelopment/screens/UnitPlanView.tsx';
import { ProjectStatusView } from '../../apps/redevelopment/screens/ProjectStatusView.tsx';
import { HANNAM3_HISTORICAL_EVENTS, HANNAM3_PUBLIC_DOCUMENTS } from '../data/projects/hannam3/history.ts';
import { HANNAM3_SOURCES } from '../data/projects/hannam3/sourceLinks.ts';
import { getProjectPlanConfig } from '../data/projects/planRegistry.ts';
import { REDEVELOPMENT_SEED_PROJECTS, defaultRegistry } from '../registry/redevelopmentRegistry.ts';
import { validateProjectPlanConfig } from '../types/planConfig.ts';
import { resolveProjectStatutoryStage } from '../utils/redevelopmentStages.ts';

test('Hannam 3 is selectable and shows verified project scale, without adding monitoring', () => {
  const project = defaultRegistry.getProjectById('hannam-3')!;
  assert.equal(project.estimatedUnits, 5970);
  assert.ok(project.officialSourceUrls.includes(HANNAM3_SOURCES.siteStart));
  assert.equal(project.generalSaleStatus, '입주자모집공고 미확인');
  assert.ok(!defaultRegistry.getAllActiveProjects().some(p => p.id === project.id));
  const html = renderToStaticMarkup(React.createElement(ProjectDropdown, {
    id: 'projects', selectedId: project.id, onSelect: () => {},
  }));
  assert.match(html, /<option value="hannam-3" selected="">한남3구역<\/option>/);
  const status = renderToStaticMarkup(React.createElement(ProjectStatusView, {
    projects: [project], events: [...HANNAM3_HISTORICAL_EVENTS], selectedProjectId: project.id, onSelectProjectTimeline: () => {},
  }));
  assert.match(status, /status-card-hannam-3/);
  assert.match(status, /5,970세대 계획 · 준공 목표 2030년 말/);
});

test('Hannam 3 stage distinguishes infrastructure from future building work', () => {
  const stage = resolveProjectStatutoryStage('hannam-3');
  assert.equal(stage.currentStandardStep, 8);
  assert.equal(stage.currentStage, '기반시설 공사 착공');
  assert.equal(stage.nextStage, '공동주택 건축공사');
  assert.equal(stage.lastVerifiedLegalEvent?.eventDate, '2026-11-26');
  assert.equal(HANNAM3_HISTORICAL_EVENTS.find(e => e.eventDate === '2025-05-29')?.noticeNumber, '서울특별시 고시 제2025-294호');
  assert.ok(HANNAM3_HISTORICAL_EVENTS.every(e => e.isHistorical && !e.telegramEligibleByRecency && e.alreadyDispatched));
  assert.equal(curateNewsDocuments(HANNAM3_PUBLIC_DOCUMENTS, REDEVELOPMENT_SEED_PROJECTS).length, 3);
  assert.deepEqual(HANNAM3_PUBLIC_DOCUMENTS.map(d => d.url), [
    HANNAM3_SOURCES.constructionScope, HANNAM3_SOURCES.siteStart, HANNAM3_SOURCES.infrastructureBid,
  ]);
});

test('Hannam project plans use distinct official source links, not synthetic plan rows or current approvals', () => {
  const cfg = getProjectPlanConfig('hannam-3')!;
  assert.equal(validateProjectPlanConfig(cfg).isValid, true);
  assert.equal(cfg.availability?.sitePlan, 'source_available');
  assert.equal(cfg.capabilities.hasUnitPlans, false);
  assert.equal(cfg.planVersion, undefined);
  assert.equal(cfg.unitTypes, undefined);
  assert.match(cfg.externalPlanLinks?.unitPlans?.[0].label || '', /2019\.03\.29 인가본/);
  assert.equal(cfg.externalPlanLinks?.unitPlans?.[0].url, HANNAM3_SOURCES.unitPlans);
  const previews = cfg.externalPlanImages!;
  assert.equal(previews.sitePlan?.images.length,1);
  assert.equal(new Set(previews.unitPlans?.images).size,137);
  assert.ok(previews.unitPlans?.images.every(u=>u.startsWith('https://cleanup.seoul.go.kr/servlet/image?url=/opendata/real/11170-900000100/205/')));
  const plan = renderToStaticMarkup(React.createElement(UnitPlanView, {
    projects: [...REDEVELOPMENT_SEED_PROJECTS], selectedProjectId: 'hannam-3', onSelectProject: () => {},
  }));
  assert.match(plan, /id="site-plan-source-links"/);
  assert.match(plan, /<img [^>]*src="https:\/\/cleanup\.seoul\.go\.kr\/servlet\/image\/assc\//);
  assert.match(plan, /한남3구역<\/option>/);
  assert.match(plan, /seq=614678/);
  assert.doesNotMatch(plan, /id="site-plan-empty-state"/);
});

test('published 2026 household totals and historical sheet labels are independently reconciled', () => {
  const config = getProjectPlanConfig('hannam-3')!;
  const plan = config.publishedPlan!;
  assert.equal(plan.sizes.length,16);
  assert.equal(plan.sizes.reduce((sum,[,units])=>sum+units,0),plan.total);
  assert.equal(plan.total,5970);
  assert.equal(plan.rental,1020);
  assert.equal(plan.buildingCount,123);
  assert.equal(new Set(plan.blocks).size,13);
  assert.equal(plan.sizes.find(([area])=>area===59)?.[1],1480);
  assert.equal(plan.sizes.find(([area])=>area===84)?.[1],1389);
  const sheets = config.externalPlanImages?.unitPlans!;
  assert.equal(sheets.sheetLabels?.length,sheets.images.length);
  assert.equal(sheets.sheetLabels?.filter(sheet=>sheet.area===84).length,36);
  assert.equal(sheets.sheetLabels?.[120].label,'59㎡ A · 확장형');
  assert.equal(config.capabilities.hasBuildingMappings,false);
});
