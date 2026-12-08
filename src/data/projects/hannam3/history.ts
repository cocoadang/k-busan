import type { FirestoreDocumentDoc, FirestoreEventDoc } from '../../../schema/firestoreSchema.ts';
import { HANNAM3_SOURCES } from './sourceLinks.ts';

const checkedAt = '2026-12-08T00:00:00Z';
type HistoryRow = {
  date: string; event: string; url: string; published?: true; actor?: 'association';
  noticeNumber?: string; details?: string; followUp?: { title: string; url: string; publishedAt: string };
};

const history: readonly HistoryRow[] = [
  { date: '2009-10-01', event: '정비구역 지정', url: HANNAM3_SOURCES.association },
  { date: '2012-09-04', event: '조합설립인가', url: HANNAM3_SOURCES.association },
  { date: '2019-03-29', event: '사업시행계획인가', url: HANNAM3_SOURCES.association },
  { date: '2023-06-23', event: '관리처분계획인가', url: HANNAM3_SOURCES.association },
  { date: '2025-05-29', event: '재정비촉진계획 변경결정 및 지형도면 고시', url: HANNAM3_SOURCES.planNotice,
    published: true, noticeNumber: '서울특별시 고시 제2025-294호' },
  { date: '2026-09-10', event: '정비기반시설 공사 업체 선정 입찰공고', url: HANNAM3_SOURCES.infrastructureBid,
    actor: 'association', published: true },
  { date: '2026-11-26', event: '기반시설 공사 착공', url: HANNAM3_SOURCES.siteStart, published: true,
    details: '서울시 발표 5,970세대. 내부도로 등 기반시설 공사 착수로, 공동주택 건축공사 개시일과 구분됩니다.',
    followUp: { title: '서울시 공사 범위 및 일정 설명', url: HANNAM3_SOURCES.constructionScope, publishedAt: '2026-12-03' } },
];

export const HANNAM3_HISTORICAL_EVENTS: readonly FirestoreEventDoc[] = history.map(item => {
  const title = `한남3구역 ${item.event}`;
  const sourceName = item.url === HANNAM3_SOURCES.association ? '서울시 정비사업 정보몽땅'
    : item.actor === 'association' ? '한남3구역 조합' : '서울특별시';
  const source = { title, url: item.url, source: sourceName, sourceTier: 'official' as const,
    publishedAt: item.published ? item.date : '' };
  return {
    id: `evt_hist_hannam_3_${item.date.replaceAll('-', '')}`, projectId: 'hannam-3',
    category: '사업단계', eventType: item.event, title,
    summary: item.details || item.event, eventDate: item.date, importance: item.actor === 'association' ? 3 : 4, confidence: 1,
    isHistorical: true, telegramEligibleByRecency: false, alreadyDispatched: true,
    sourceTier: 'official', verificationStatus: 'verified',
    ...(item.noticeNumber ? { noticeNumber: item.noticeNumber } : {}),
    documentUrlVerified: !!item.published, documentIdentifierVerified: !!item.noticeNumber,
    actorType: item.actor || 'official', primarySource: source, sources: [
      { ...source, sourceType: 'official-web', discoveredAt: checkedAt },
      ...(item.followUp ? [{ ...item.followUp, source: '서울특별시', sourceTier: 'official' as const, sourceType: 'official-web' as const, discoveredAt: checkedAt }] : []),
    ],
    firstSeenAt: checkedAt, lastSeenAt: checkedAt,
  };
});

export const HANNAM3_PUBLIC_DOCUMENTS: FirestoreDocumentDoc[] = [
  { date: '2026-12-03', title: '한남3구역 기반시설 공사 및 준공 목표 설명', url: HANNAM3_SOURCES.constructionScope,
    content: '서울시 설명: 2030년 말은 현재 공사계획상 준공 목표입니다.', sourceName: '서울특별시' },
  { date: '2026-11-26', title: '한남3구역 기반시설 공사 착공 · 5,970세대 계획', url: HANNAM3_SOURCES.siteStart,
    content: '공동주택 건축공사 개시일과 구분됩니다.', sourceName: '서울특별시' },
  { date: '2026-09-10', title: '한남3구역 정비기반시설 공사 업체 선정 입찰공고', url: HANNAM3_SOURCES.infrastructureBid,
    content: '한남3구역 조합 공개 입찰공고.', sourceName: '한남3구역 조합' },
].map(({ date, ...doc }) => ({
  ...doc, id: `doc_public_hannam_3_${date.replaceAll('-', '')}`,
  sourceType: 'official-web', sourceTier: 'official', publishedAt: date, discoveredAt: date,
  matchedProjectIds: ['hannam-3'], relatedness: 'relevant', confidence: 1,
}));
