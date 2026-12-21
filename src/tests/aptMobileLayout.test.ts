import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SiteLayout } from '../../packages/web/SiteLayout';
import { ProjectTimelineView } from '../../apps/redevelopment/screens/ProjectTimelineView';
import { STANDARD_REDEVELOPMENT_STAGES, resolveProjectStatutoryStage } from '../utils/redevelopmentStages';

const primaryPages = [
  ['search', '내집 찾기', '/'],
  ['map', '지도', '/?view=map'],
  ['tiers', '급지', '/?view=tiers'],
  ['redevelopment', '정비사업', '/?view=redevelopment'],
] as const;

test('primary pages keep one semantic title and the existing navigation but drop the title card', () => {
  for (const [page, label, href] of primaryPages) {
    const html = renderToStaticMarkup(createElement(SiteLayout, {
      page,
      children: createElement('div', { id: 'page-content' }, '페이지 필터 및 하위 메뉴'),
    }));
    assert.ok(html.includes(`<h1 id="apt-page-title" class="sr-only">${label}</h1>`));
    assert.match(html, /<main[^>]*aria-labelledby="apt-page-title"/);
    assert.ok(html.includes(`href="${href}" aria-current="page"`));
    assert.doesNotMatch(html, /아파트 검색|지도·시세|정비사업 분석/);
    assert.equal(html.match(/aria-current="page"/g)?.length, 1);
    assert.doesNotMatch(html, /<header/);
    assert.match(html, /id="page-content"/);
  }
});

test('timeline keeps all official steps in a keyboard-scrollable row and displays the current and next stages', () => {
  const project = 'chokjin-3';
  const status = resolveProjectStatutoryStage(project);
  const html = renderToStaticMarkup(createElement(ProjectTimelineView, {
    selectedProjectId: project, onSelectProject: () => {}, events: [],
  }));
  assert.match(html, /id="timeline-project-select"/);
  assert.match(html, /<dl[^>]*sm:hidden/);
  assert.ok(html.includes(`>${status.currentStage}</dd>`));
  assert.ok(html.includes(`>${status.nextStage}</dd>`));
  assert.match(html, /<div role="region" aria-label="전체 정비사업 단계" tabindex="0"[^>]*overflow-x-auto/);
  const list = html.match(/<ol role="list"[^>]*>(.*?)<\/ol>/)?.[1];
  assert.ok(list);
  assert.equal(list.match(/<li\b/g)?.length, STANDARD_REDEVELOPMENT_STAGES.length);
  assert.equal(list.match(/aria-current="step"/g)?.length, 1);
  const expected = STANDARD_REDEVELOPMENT_STAGES.map(stage => stage.step === status.currentStandardStep ? status.currentStage : stage.name);
  let offset = 0;
  for (const step of expected) {
    const next = list.indexOf(step, offset);
    assert.ok(next >= offset, step);
    offset = next + step.length;
  }
});

test('an intermediate approval stays before its next formal milestone', () => {
  const project = 'gwacheon-10';
  const status = resolveProjectStatutoryStage(project);
  assert.equal(status.currentStandardStep, null);
  const html = renderToStaticMarkup(createElement(ProjectTimelineView, {
    selectedProjectId: project, onSelectProject: () => {}, events: [],
  }));
  const list = html.match(/<ol role="list"[^>]*>(.*?)<\/ol>/)?.[1];
  assert.ok(list);
  assert.equal(list.match(/<li\b/g)?.length, STANDARD_REDEVELOPMENT_STAGES.length + 1);
  assert.equal(list.match(/aria-current="step"/g)?.length, 1);
  const current = list.indexOf(`>${status.currentStage}</span>`);
  assert.ok(current >= 0 && list.indexOf(`>${status.nextStage}</span>`, current) > current);
});
