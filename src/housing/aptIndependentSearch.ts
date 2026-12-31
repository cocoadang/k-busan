import { indexMapRows } from './aptMapDelivery';
import {regionalSnapshot, clearRegionalSnapshot} from './aptRegionalSnapshot';
import { centralLivingPrices } from "./aptCentralTiers";
import { centralDirectory, centralDistricts, centralStock } from './aptCentralCatalog';
import { archiveCohort, historicalImportMonths, centralHistory, centralReceipt, resumeHistoricalImports, saveCentralMonth, seedCentralArchive } from './aptCentralSales';
import { aptRoadAddressFields } from './aptRoadAddressEvidence';
import { withAptMapCoverage } from './aptMapCoverage';
import { aptUnifiedCatalogDirectory, completeAptGrades } from './aptUnifiedCatalog';
import { reviewedAnsanMapReference } from './aptAnsanMapReference';
import { reviewedPajuGoyangMapReference } from './aptPajuGoyangMapReference';
import { reviewedAnsanHwaseongMapReference } from './aptAnsanHwaseongMapReference';
import { reviewedGyeonggiReviewedMapReference } from './aptGyeonggiReviewedMapReference';
import { reviewedSuwonGwangjuMapReference } from './aptSuwonGwangjuMapReference';
import { reviewedAdditionalPajuMapReference } from './aptAdditionalPajuMapReference';
import { reviewedAdditionalGoyangMapReference } from './aptAdditionalGoyangMapReference';
import naesonOutlines from './apt-map-outlines/canonical-naeson-dec10.json';
import naesonComparisons from './aptTierNaesonReview.json';
import ownerComparisons from './aptTierGyeonggiOwnerDec10.json';
import type { AptMarketRight } from './aptOfficialTierMarket';
import { calculateRecentMarketPeaks, recentMarketPeakWindow, recentMarketPeakDays, recentMarketPeakFallbackDays, recentMarketPeakBasis } from './aptRecentMarketPeaks';
import indeogwonTheFirstSales from './aptIndeogwonTheFirstSales.json';
import { aptMarketBackfillSales, aptOperatingMarketBackfill } from './aptMarketBackfill';
import { mixedSaleChecks, aptCatalogMarketDirectory, aptCatalogMarketHistory, aptCatalogSavedMarketRows, aptCatalogMarketTierLink, aptVerifiedRightsProjectLink, cleanKnownAptOutlineOverlap, officialAptTierBoundary, officialAptUnpricedPlan } from './aptOfficialTierMarket';
import { verifiedAptBatchBoundary, verifiedAptBatchReferenceBoundary } from './aptBatchMapBoundaries';
import { addAptGtxA } from './aptGtxA';
import { addAptLine1South } from './aptLine1South';
import { addAptShinbundangRideTimes } from './aptShinbundang';
import type { AptTransitNetwork } from './aptTransitRouting';
import { createHash } from 'node:crypto';
import { Firestore, type DocumentSnapshot } from '@google-cloud/firestore';
import type { RequestHandler } from 'express';
import { parseTradeHistoryQuery } from './aptTradeHistoryQuery';
import { tradeHistoryComplexes, type TradeHistoryRow } from './apartmentTradeHistory';
import { XMLParser } from 'fast-xml-parser';
import { classifyMolitTransport, confirmMolitReachability, molitErrorCode, retryTransientMolit } from './molitTransport.ts';
import directory from './kaptLargeApartmentCatalog.json';
import expansion from './aptGyeonggiCatalog.json';
import { aptOfficialComplexFacts, aptVerifiedComplexIdentity } from './aptOfficialComplexFacts';
import { mergeAptMixedTenureDirectory, mixedTenureHouseholds, mixedTenureOwnershipId, aptMixedTenureManagementSource } from './aptMixedTenure';
import { applyAptCadastralWalks } from './aptCadastralWalks';
import { reviewedAptSchoolAssignment, reviewedAptSchoolGrade } from './aptReviewedSchoolRoutes';
import { aptOfficialSchoolZoneMatch } from './aptOfficialSchoolZoneMatch';
import { applyAptShortestWalks } from './aptShortestWalks';
import cadastral from './aptSeoulCadastralOutlines.json';
import { reviewedAptMapOutline, reviewedAptTierReferenceOutline } from './aptReviewedMapOutlines';
import type { AptOutline, AptOutlineSource } from './aptComplexOutline';
import kaptDetails from './aptKaptDetails.json';
import { aptBrandNameGrade } from './aptBrandNameGrade';
import seedSales from './aptOfficialSales.json';
import recommendations from './songApartmentCatalog.json';
import type { BuildingWalk } from './aptBuildingWalks';
import { applyAptLocationEvidence } from './aptLocationEvidence';
import { getApartmentLocationGrades } from '../components/ApartmentRadar';
import reviewedUnitTypes from './aptReviewedUnitTypes.json';
import type { AptUnitType } from './aptSearchMatches';
import { aptSearchSales, isNewerAptSale, type Sale } from './aptBudgetSales';
import { brokeredAptRows, directOnlyKeys, guardAptMonth, molitSale, retryEmptyAptMonth } from './aptTradeRules';
import { selectVerifiedAptSearchGap, type AptSearchGapEvidence } from './aptVerifiedSearchGaps';
import { scoreAptLocation, type AptLocationGrade } from './aptLocationScores';
import { applyAptHexAccess, type AptHexAccess } from "./aptHexAccess";
import { applyAptSchoolProximity } from './aptSchoolProximity';
import hexAccess from "./aptHexAccess.20261209.json";
import { aptLivingPriceRanks, aptLivingRepresentativeLimit, aptLivingMinimumArea, aptLivingMinimumHouseholds, aptLivingRepresentativeSeparation, aptLivingRepresentativePriceRatio, aptLivingRepresentativeHouseholdRatio, aptLivingPriceMonths, aptLivingPriceRows, aptMetropolitanSaleWindowMonths, aptStationArchiveSeedAreas, aptRepresentativeMedian, aptLivingAssignment, aptLivingCenters, type AptSmallReferenceRow, type AptTierVerifiedRow, type AptTierComplex, type AptTierRepresentativeLocation } from './aptLivingPriceMap';
import smallReference from './aptSmallReference.json';
import referencePeaks from './aptSmallReferencePeaks.json';
import verifiedTierSupplement from './aptTierVerifiedSupplements.json';
import seoulRefresh from './aptTierSeoulRefresh.json';
const tierSupplementRows = [...verifiedTierSupplement.rows.filter(row=>!seoulRefresh.ignoredVerifiedDuplicateKeys.includes(String(row[2]))), ...seoulRefresh.rows] as unknown as AptTierVerifiedRow[];
import tierRepresentativeLocations from './aptTierRepresentativeLocations.json';
import indeogwonTierReview from './aptTierIndeogwonReview.json';
import expansionRepresentativeLocations from './aptTierExpansionRepresentativeLocations.json';
import verifiedTierHouseholds from './aptLivingVerifiedHouseholds.json';
import verifiedTierSales from './aptTierSeoulVerifiedSales.json';
import expansionComparables from './aptExpansionComparables.json';
import expansionGapComparables from './aptExpansionGapComparables.json';
import metropolitanArchive from './aptMetropolitanTierArchive.json';
import metropolitanCatalogOutlines from './aptMetropolitanTierCatalogOutlines.json';
import metropolitanIncheonOutlines from './apt-map-outlines/metro-incheon-osm-20261221.json';
import { aptStationTierReviews, aptStationTierSaleRows, aptStationTierSourceKey } from './aptStationTierReview';
import officialStock from './aptOfficialRepresentativeStock.json';
import { aptLivingArea } from './aptLivingAreas';
import { aptSchoolBoundaryGrade, selectAptReviewedSchool } from './aptSchoolBoundaryDistances';
import { aptReviewedOutlineSchoolNotice, aptSchoolEnrollmentNotice, hasAptReviewedOutlineSchoolCandidate } from './aptSchoolEnrollmentNotice';
import { applyAptOfficialAssignedBoundary } from './aptOfficialAssignedBoundary';
import { applyAptRepresentativeSchoolDistance } from './aptRepresentativeSchoolDistance';
import { adjacentApartmentBoundary, correctDeogyuAccess } from './aptAdjacentApartmentBoundaries';

type Grade = AptLocationGrade;
type Grades = Grade[];
type Complex = { id: string; region: string; lawd: string; name: string; dong: string; district: string;
  homes: number; parcel: string; address: string; approvalDate: string | null; grades: Grades; seedSalesJson: string; outlineJson?: string;
  coordinates?: number[]; locationSource?: string;
  details?: { coverageRatio?: number; floorAreaRatio?: number; parkingPerHome?: number; rentalShare?: number; source?: string }; buildingWalks?: BuildingWalk[]; unitTypes?: AptUnitType[] };
type Month = { cancellationsPrefiltered?:boolean; lawd: string; month: string; salesJson: string; cancelledJson?: string; directJson?: string; fetchedAt: string; unresolved: string[] };
type Manifest = { asOf: string; through: string; count: number; revision: string };
type CadastralOutline = {
  outline: number[][][][]; address?: string; coordinates?: number[];
  outlineSource?: AptOutlineSource; reference?: string; replaceExisting?: boolean;
};
const cadastralOutlines = {...cadastral.complexes,...naesonOutlines} as Readonly<Partial<Record<string, CadastralOutline>>>;
const verifiedLayouts: Readonly<Partial<Record<string, { types: AptUnitType[] }>>> = reviewedUnitTypes;
const targets = new Set(['서울', '과천', '분당', '구성남', '하남']);
const catalogRows = directory.complexes.filter(([id, region, , , , , homes]) =>
  targets.has(String(region)) && (aptVerifiedComplexIdentity(String(id))?.homes ?? Number(homes)) >= 1000);
const collection = 'apt_complexes_v1';
const batches = 'apt_sales_district_month_v1';
const meta = 'apt_search_v1';
const marketMonths = 'apt_market_snapshot_month_v1';
const marketHistory = 'apt_market_history_v1';
const seedPrices: Record<string, Sale[]> = Object.fromEntries(Object.entries(seedSales.prices).map(([id, sales]) =>
  [id, sales.map((row): Sale => {
    const [date, area, price, floor] = row;
    if (row.length !== 4 || typeof date !== 'string' || !/^20\d\d-\d\d-\d\d$/.test(date) ||
        typeof area !== 'number' || !Number.isFinite(area) || area <= 0 ||
        typeof price !== 'number' || !Number.isSafeInteger(price) || price <= 0 ||
        typeof floor !== 'number' || !Number.isSafeInteger(floor)) throw Error('APT_INVALID_SEED_SALE');
    return [date, area, price, floor];
  })]));
const endpoint = 'https://apis.data.go.kr/1613000/RTMSDataSvcAptTradeDev/getRTMSDataSvcAptTradeDev';
const parser = new XMLParser({ parseTagValue: false });
const normalized = (value: unknown) => String(value ?? '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '').replace(/아파트$/, '');
const parcelKey = (value: unknown) => {
  const match = String(value ?? '').trim().match(/^(산\s*)?0*(\d+)(?:\s*-\s*0*(\d+))?$/);
  return match ? (match[1] ? '산' : '') + Number(match[2]) + '-' + Number(match[3] || 0) : '';
};
const monthsInKorea = (now = Date.now(), count = 3) => {
  const current = new Date(now + 9 * 3_600_000);
  return Array.from({ length: count }, (_, index) => count - index - 1).map(offset => new Date(Date.UTC(current.getUTCFullYear(), current.getUTCMonth() - offset, 1))
    .toISOString().slice(0, 7).replace('-', ''));
};
const firestore = () => new Firestore({
  projectId: process.env.APT_FIRESTORE_PROJECT || 'busan-redevelopment',
  databaseId: process.env.APT_FIRESTORE_DATABASE || 'apt-data',
});

const kstYear = (now = Date.now()) => new Date(now + 9 * 3_600_000).getUTCFullYear();
const details: Record<string, (string | null)[]> = kaptDetails;

function gradesAsOf(grades: Grades, approvalDate: string | null, source = directory.source) {
  if (!approvalDate) return [...grades];
  const age = kstYear() - Number(approvalDate.slice(0, 4));
  const copy = [...grades];
  copy[3] = { label: approvalDate + ' 사용승인 · ' + age + '년 경과',
    grade: 5 - [5, 10, 15, 25].filter(limit => age > limit).length, source };
  return copy;
}

type ExpansionRow = {
  id: string; region: string; lawd: string; district: string; dong: string; name: string; homes: number;
  address: string; parcel: string; approvalDate: string; builder: string | null; rental?: boolean;
  coordinates?: number[]; locationSource?: string; station?: [number, string]; school?: [number, string];
  schoolZone?: boolean; railRegistry?: boolean; relief?: number; reliefRadius?: number;
};

const osmSource = 'https://www.openstreetmap.org/copyright';
const terrainSource = 'https://registry.opendata.aws/copernicus-dem/';

function expandedComplex(row: ExpansionRow): Complex {
  const { builder, rental, station, school, schoolZone, railRegistry, relief, reliefRadius, ...identity } = row;
  const brand = aptBrandNameGrade(row.name, builder, row.id, row.approvalDate);
  const locationPending = { grade: null, pending: '위치 근거 확인 필요' };
  const grades: Grades = [
    brand,
    station ? { grade: 1, label: station[1] + ' · 직선거리 ' + station[0] + 'm 추정', source: railRegistry ? expansion.railSource : osmSource } : locationPending,
    { grade: 1 + [500, 1000, 1500, 2000].filter(limit => row.homes >= limit).length,
      label: row.homes.toLocaleString('ko-KR') + '세대', source: expansion.source },
    { grade: null },
    relief === undefined ? { grade: null, pending: '고도 표본 확인 필요' } :
      { grade: 1, label: '주변 표본 추정 고도차 ' + relief + 'm' + (reliefRadius ? ' · 반경 ' + reliefRadius + 'm 표본' : ''), source: terrainSource },
    school ? { grade: 1, label: school[1] + (schoolZone ? ' · 단지 기준점 통학구역' : ' · 인근 공립·국립초 · 배정 미확인')
      + ' · 직선거리 ' + school[0] + 'm 추정 · 횡단 미확인', source: expansion.schoolSource } : locationPending,
  ];
  return {
    ...identity, grades: gradesAsOf(grades, row.approvalDate, expansion.source), seedSalesJson: '[]',
    details: { source: expansion.source, ...(rental ? { rentalShare: 100 } : {}) },
  };
}

const expansionBuilders = new Map(expansion.complexes.map(row => [row.id, row.builder]));
const expandedComplexes = new Map<string, Complex>((expansion.complexes as ExpansionRow[]).map(row => [row.id, expandedComplex(row)]));
const entirelyRental = (complex: Pick<Complex, 'id' | 'details'>) =>
  !!mixedTenureOwnershipId(complex.id) || (aptOfficialComplexFacts(complex.id)?.rentalShare ?? complex.details?.rentalShare) === 100;

function profileName(name: string, dong: string, lawd: string) {
  const aliases = [normalized(name)];
  if (lawd === '41290' && aliases[0] === '과천래미안슈르') aliases.push('래미안슈르');
  const candidates = recommendations.apartments.filter(entry => entry.region === lawd && entry.neighborhood === dong
    && [entry.name, ...entry.aliases].some(value => aliases.includes(normalized(value))));
  return candidates.length === 1 ? candidates[0].name : undefined;
}

export async function seedAptSearch(db = firestore()) {
  const complexes = catalogRows.map((row): Complex => {
    const [id, region, lawd, district, dong, name, seedHomes, parcel, address] = row;
    const homes = aptVerifiedComplexIdentity(String(id))?.homes ?? Number(seedHomes);
    const profile = profileName(String(name), String(dong), String(lawd));
    const [approvalDate = null, builder] = details[String(id)] ?? [];
    const grades: Grades = applyAptLocationEvidence(String(id), getApartmentLocationGrades(profile ?? String(name)));
    grades[0] = aptBrandNameGrade(String(name), builder, String(id), approvalDate);
    grades[2] = { ...grades[2], label: Number(homes).toLocaleString('ko-KR') + '세대',
      grade: 1 + [500, 1000, 1500, 2000].filter(limit => Number(homes) >= limit).length, source: directory.source };
    return { id: String(id), region: String(region), lawd: String(lawd), name: String(name), dong: String(dong),
      district: String(district), homes: Number(homes), parcel: String(parcel), address: String(address),
      approvalDate, grades: JSON.parse(JSON.stringify(grades)), seedSalesJson: JSON.stringify(seedPrices[String(id)] ?? []) };
  });
  if (new Set(complexes.map(row => row.id)).size !== complexes.length ||
      complexes.some(row => !/^A\d{8}$/.test(row.id) || row.homes < 1000)) throw Error('APT_INVALID_DIRECTORY');
  const manifest: Manifest = { asOf: directory.asOf, through: seedSales.through,
    count: complexes.length, revision: 'kapt-' + directory.asOf.replace(/-/g, '') + '-' + createHash('sha256').update(JSON.stringify(complexes)).digest('hex').slice(0, 12) };
  const ref = db.collection(meta).doc('active');
  const seed = db.collection('apt_search_seeds_v1').doc(manifest.revision);
  const destination = seed.collection(collection);
  // Stage a complete snapshot before exposing the directory to readers.
  for (let offset = 0; offset < complexes.length; offset += 400) {
    const batch = db.batch();
    for (const row of complexes.slice(offset, offset + 400)) batch.set(destination.doc(row.id), row);
    await batch.commit();
  }
  if ((await destination.count().get()).data().count !== complexes.length) throw Error('APT_DIRECTORY_COUNT_MISMATCH');
  await ref.set(manifest);
  return { count: complexes.length, sales: complexes.reduce((sum, row) => sum + (seedPrices[row.id]?.length ?? 0), 0),
    graded: complexes.map(row => gradesAsOf(row.grades, row.approvalDate)).reduce((counts, grades) => counts.map((n, i) => n + (grades[i].grade !== null ? 1 : 0)), [0, 0, 0, 0, 0, 0]) };
}

async function readDirectory(db: Firestore) {
  const manifest = (await db.collection(meta).doc('active').get()).data() as Manifest | undefined;
  if (!manifest || !/^kapt-\d{8}-[a-f0-9]{12}$/.test(manifest.revision)) throw Error('APT_DIRECTORY_NOT_READY');
  const snapshot = await db.collection('apt_search_seeds_v1').doc(manifest.revision).collection(collection).get();
  if (snapshot.size !== manifest.count) throw Error('APT_DIRECTORY_COUNT_MISMATCH');
  const existingIds = new Set(snapshot.docs.map(doc => doc.id));
  const complexes = mergeAptMixedTenureDirectory([...snapshot.docs.map(doc => doc.data() as Complex),
    ...Array.from(expandedComplexes.values()).filter(complex => !existingIds.has(complex.id))]).filter(complex =>
    (aptVerifiedComplexIdentity(complex.id)?.homes ?? complex.homes) >= 1000);
  return { manifest: { ...manifest, count: complexes.length }, complexes };
}

async function loadMonth(key: string, lawd: string, month: string) {
  let expected: number | undefined;
  const rows: Record<string, string>[] = [];
  for (let page = 1; page <= 30; page++) {
    const url = new URL(endpoint);
    url.search = new URLSearchParams({ serviceKey: key, LAWD_CD: lawd, DEAL_YMD: month, pageNo: String(page), numOfRows: '500' }).toString();
    const xml = await retryTransientMolit(async () => {
      let response: Response;
      try {
        response = await fetch(url, { signal: AbortSignal.timeout(18_000), redirect: 'error' });
      } catch (error) {
        throw Error(classifyMolitTransport(error));
      }
      if (!response.ok) throw Error('MOLIT_HTTP_' + response.status);
      try{return await response.text();}
      catch(error){throw Error(classifyMolitTransport(error));}
    });
    const body = parser.parse(xml);
    const code = String(body.response?.header?.resultCode ?? body.OpenAPI_ServiceResponse?.cmmMsgHeader?.returnReasonCode ?? '');
    if (!/^0{1,3}$/.test(code)) throw Error('MOLIT_RESPONSE_' + (/^\d{1,3}$/.test(code) ? code : 'INVALID'));
    const count = String(body.response.body?.totalCount ?? '').trim();
    if (!/^\d+$/.test(count)) throw Error('MOLIT_INCONSISTENT_TOTAL');
    const total = Number(count);
    const item = body.response.body?.items?.item;
    if (!Number.isSafeInteger(total) || total < 0 || (expected !== undefined && total !== expected)) throw Error('MOLIT_INCONSISTENT_TOTAL');
    expected = total;
    if (body.response.body?.pageNo!=null && Number(body.response.body.pageNo)!==page)throw Error('MOLIT_INCOMPLETE_MONTH');
    if (item) {
      const pageRows:Record<string,string>[]=[item].flat();
      if(pageRows.some(row=>String(row.sggCd??'').trim()!==lawd||
          String(row.dealYear)+String(row.dealMonth).padStart(2,'0')!==month))
        throw Error('MOLIT_UNEXPECTED_DISTRICT_MONTH');
      rows.push(...pageRows);
    }
    if (rows.length === total) return rows;
    if (!item || rows.length > total) break;
  }
  throw Error('MOLIT_INCOMPLETE_MONTH');
}

// MOLIT publishes the ownership complex names separately from K-apt management names.
const molitNames: Record<string, string> = {
  A43770703: '의왕내손e편한세상',
  A10045302: '남산타운',
  A13185607: '건영2차아파트',
  A13307204: '대림e-편한세상',
  A15106901: '두산',
  A42703002: '래미안슈르',
};

// MOLIT CSV aliases verified against the exact legal lot and road building number.
const parcelBoundMolitNames: Readonly<Partial<Record<string,{name:string;lawd:string;dong:string;parcel:string;road:string}>>> = {
  A42270608: {name:'소새울역중흥에스클래스', lawd:'41194', dong:'소사본동', parcel:'411-1', road:'소사동로72번길/32-0'},
  A42375506: {name:'주공6', lawd:'41210', dong:'하안동', parcel:'296-0', road:'금당로/11-0'},
};

// Independently verified from the official name, neighborhood and matching reported trades.
const verifiedMolitSequences: Readonly<Partial<Record<string, string[]>>> = {
  'A10023076': ['11380-11600'],
  'A10023350': ['11590-5152'],
  'A10024274': ['41135-594'],
  'A10024398': ['11470-5691','11470-5692'],
  'A10024872': ['11470-5628'],
  'A10025070': ['11560-2113'],
  'A10025092': ['11620-5925'],
  'A10025104': ['11740-4675'],
  'A10025245': ['11290-4861'],
  'A10026318': ['41135-75'],
  'A10026418': ['11200-3161'],
  'A10026748': ['11200-3114'],
  'A10027817': ['11410-4479','11410-4480'],
  'A12175203': ['11440-5406','11440-5407','11440-5408','11440-5410'],
  'A13202312': ['11320-42'],
  'A13290107': ['11320-101'],
  'A13520002': ['11680-4298'],
  'A13920707': ['11350-40'],
  'A13981903': ['11350-34'],
  'A13982604': ['11350-202'],
  'A13982704': ['11350-41'],
  'A13983105': ['11350-203','11350-29'],
  'A13986306': ['11350-120'],
  'A14003106': ['11170-35'],
  'A15383307': ['11545-22'],
  'A15721010': ['11500-6868'],
  'A15728011': ['11500-6867'],
  'A46376107': ['41135-105'],
  'A46377908': ['41135-80'],
  'A46379226': ['41135-139'],
  'A46381114': ['41135-240']
};

type TradeComplex = Pick<Complex, 'id' | 'lawd' | 'dong' | 'name' | 'parcel' | 'details'> & { address?: string };

function tradeRoadKey(road: unknown, number: unknown, subNumber: unknown) {
  const street = normalized(road);
  const main = Number(number);
  const sub = Number(subNumber || 0);
  return street && Number.isSafeInteger(main) && main > 0 && Number.isSafeInteger(sub) && sub >= 0
    ? street + '/' + main + '-' + sub : '';
}

function complexRoadKeys(address?: string) {
  return (address ?? '').split(',').flatMap(part => {
    const match = part.trim().match(/([^\s]+(?:로|길))\s+(\d+)(?:-(\d+))?(?=\s|\(|$)/);
    return match ? [tradeRoadKey(match[1], match[2], match[3])] : [];
  }).filter(Boolean);
}

export function projectSales(rows: Record<string, string>[], complexes: TradeComplex[], month: string) {
  complexes = complexes.filter(complex => !entirelyRental(complex));
  const bySequence = new Map(complexes.flatMap(complex =>
    (verifiedMolitSequences[complex.id] ?? []).map(sequence => [sequence, complex] as const)));
  const byParcel = new Map<string, TradeComplex[]>();
  const byRoad = new Map<string, TradeComplex[]>();
  for (const complex of complexes) {
    const key = normalized(complex.dong) + '/' + parcelKey(complex.parcel);
    if (complex.parcel) byParcel.set(key, [...(byParcel.get(key) ?? []), complex]);
    if (expandedComplexes.has(complex.id)) {
      for (const road of complexRoadKeys(complex.address)) byRoad.set(road, [...(byRoad.get(road) ?? []), complex]);
    }
  }
  const sales: Record<string, Sale[]> = {};
  const cancelled: Record<string, string[]> = {};
  const direct: Record<string, string[]> = {};
  const unresolved = new Set<string>();
  for (const row of rows) {
    const parcel = parcelKey(row.jibun);
    const candidates = parcel ? byParcel.get(normalized(row.umdNm) + '/' + parcel) ?? [] : [];
    const name = normalized(row.aptNm);
    const sequence = String(row.aptSeq ?? '').trim();
    const verified = bySequence.get(sequence);
    const road = tradeRoadKey(row.roadNm, row.roadNmBonbun, row.roadNmBubun);
    const named = (complex: TradeComplex) => {
      const guarded=parcelBoundMolitNames[complex.id];
      if (guarded) {
        const district=String(row.sggCd ?? '').trim();
        return (normalized(guarded.name)===name || normalized(complex.name)===name) &&
          complex.lawd===guarded.lawd && (!district || district===guarded.lawd) &&
          normalized(complex.dong)===normalized(guarded.dong) && normalized(row.umdNm)===normalized(guarded.dong) &&
          parcelKey(complex.parcel)===guarded.parcel && parcel===guarded.parcel && (!road || road===guarded.road);
      }
      return normalized(complex.name)===name ||
        (Object.hasOwn(molitNames,complex.id) && normalized(molitNames[complex.id])===name);
    };
    const parcelMatches = candidates.filter(named);
    const roadMatches = (byRoad.get(road) ?? []).filter(complex =>
      normalized(complex.dong) === normalized(row.umdNm) && named(complex));
    const matches = verified
      ? (sequence.startsWith(verified.lawd + '-') && normalized(verified.dong) === normalized(row.umdNm) ? [verified] : [])
      : [...new Set([...parcelMatches, ...roadMatches])];
    if (matches.length !== 1) {
      for (const candidate of complexes) {
        if (candidates.includes(candidate) || roadMatches.includes(candidate) || (normalized(candidate.dong) === normalized(row.umdNm) &&
          normalized(candidate.name) === name)) unresolved.add(candidate.id);
      }
      continue;
    }
    const id = matches[0].id;
    const sale = molitSale(row, month);
    if (String(row.cdealDay ?? '').replace(/[-\s]/g, '') || String(row.cdealType ?? '').trim() === 'O') {
      (cancelled[id] ??= []).push(sale.join('|'));
    } else {
      (sales[id] ??= []).push(sale);
      if (String(row.dealingGbn ?? '').trim()==='직거래') (direct[id] ??= []).push(sale.join('|'));
    }
  }
  return { sales, cancelled, direct, unresolved: [...unresolved] };
}

let centralSeed:Promise<void>|undefined;
export function prepareCentralArchive() {
  if(!process.env.K_REVISION || process.env.APT_CENTRAL_IMPORT!=='20261230' || centralSeed)return;
  const secret = process.env.APT_MOLIT_API_KEY?.trim() || process.env.MOLIT_API_KEY?.trim() || process.env.DATA_GO_KR_API_KEY?.trim();
  if(!secret)return;
  const db=firestore();
  centralSeed=seedCentralArchive(db,loadMonth,secret.includes('%')?decodeURIComponent(secret):secret,archiveCohort,regionalSnapshot,true)
    .catch(()=>{console.warn('[apt] Central archive initialization incomplete');}).finally(async()=>{clearRegionalSnapshot();await db.terminate().catch(()=>{});});
}
export async function centralArchiveStatus() {
  // Candidate verification can wait for the migration already started at boot.
  if(centralSeed)await Promise.race([centralSeed,new Promise(resolve=>setTimeout(resolve,8000))]);
  const db=firestore();
  try{return await centralReceipt(db);}finally{await db.terminate().catch(()=>{});}
}

export async function refreshAptSales(db = firestore(), now = Date.now()) {
  const secret = process.env.APT_MOLIT_API_KEY?.trim() || process.env.MOLIT_API_KEY?.trim() || process.env.DATA_GO_KR_API_KEY?.trim();
  if (!secret) throw Error('MOLIT_KEY_UNAVAILABLE');
  const key = secret.includes('%') ? decodeURIComponent(secret) : secret;
  const { complexes } = await readDirectory(db);
  const byDistrict = new Map<string, Complex[]>();
  for (const complex of complexes) {
    const district = byDistrict.get(complex.lawd) ?? [];
    district.push(complex);
    byDistrict.set(complex.lawd, district);
  }
  const months = monthsInKorea(now);
  const currentMonth = months[2];
  const firstDistrict = byDistrict.has('11650') ? '11650' : byDistrict.keys().next().value;
  if (!firstDistrict) throw Error('APT_DIRECTORY_EMPTY');
  const alternate = [...byDistrict.keys()].find(district => district !== firstDistrict);
  const probes = new Map((await confirmMolitReachability(firstDistrict, alternate,
    district => loadMonth(key, district, currentMonth))).map(probe => [probe.district, probe] as const));
  const collectionRef = db.collection(batches);
  const fetchedAt = new Date(now).toISOString();
  let written = 0;
  const failures: string[] = [];
  for (const [lawd, district] of byDistrict) {
    await Promise.all(months.map(async month => {
      try {
        const probe = month === currentMonth ? probes.get(lawd) : undefined;
        if (probe?.status === 'failed') { failures.push(lawd + '/' + month + '/' + probe.code); return; }
        const ref = collectionRef.doc(lawd + '_' + month);
        const didWrite = await retryEmptyAptMonth(async retry => {
          const rows = !retry && probe?.status === 'available' ? probe.rows : await loadMonth(key, lawd, month);
          const latest = projectSales(rows, district, month);
          return db.runTransaction(async transaction => {
            const existing = await transaction.get(ref);
            if (existing.exists && String(existing.get('fetchedAt') ?? '') >= fetchedAt) return false;
            guardAptMonth(existing, rows.length);
            transaction.set(ref, { lawd, month, fetchedAt, rawCount: rows.length, unresolved: latest.unresolved,
              salesJson: JSON.stringify(latest.sales), cancelledJson: JSON.stringify(latest.cancelled), directJson: JSON.stringify(latest.direct) });
            return true;
          });
        });
        if (didWrite) written++;
      } catch (error) {
        const code = molitErrorCode(error);
        failures.push(lawd + '/' + month + '/' + (code === 'APT_REFRESH_FAILED' ? 'WRITE_FAILED' : code));
      }
    }));
  }
  // Continue to refresh all newly covered districts via the authenticated job.
  for(const district of centralDistricts){
    await Promise.all(months.map(async month=>{
      try{await retryEmptyAptMonth(()=>saveCentralMonth(db,loadMonth,key,district,month));written++;}
      catch(error){failures.push(district+'/'+month+'/'+molitErrorCode(error));}
    }));
  }
  if(written>0 && failures.every(reason=>/\/MOLIT_(?:UNRESOLVED|EMPTY)_REPLACEMENT$/.test(reason))){
    try{
      const report=await resumeHistoricalImports(db,loadMonth,key,historicalImportMonths(months),now);
      if(report?.issue)failures.push('regional/history/'+report.issue);
    }catch(error){failures.push('regional/history/'+molitErrorCode(error));}
  }
  return { written, failures };
}

export async function publishAptMarketSearchSnapshot(db = firestore()) {
  const snapshots = await db.collection(marketHistory).select('officialTo').get();
  const references = snapshots.docs.filter(doc => /^A\d{8}$/.test(doc.id) && doc.get('officialTo')).map(doc => doc.ref);
  const groups = new Map<string, { sales: Record<string, Sale[]>; cancelled: Record<string, string[]> }>();
  const group = (date: string) => {
    const month = date.slice(0, 7).replace('-', '');
    let bucket = groups.get(month);
    if (!bucket) { bucket = { sales: {}, cancelled: {} }; groups.set(month, bucket); }
    return bucket;
  };
  let count = 0;
  for (let start = 0; start < references.length; start += 30) {
    const docs = await db.getAll(...references.slice(start, start + 30), { fieldMask: ['salesJson', 'cancelledKeys'] });
    for (const doc of docs) {
      for (const row of JSON.parse(doc.get('salesJson') ?? '[]') as Sale[]) {
        (group(row[0]).sales[doc.id] ??= []).push(row);
        count++;
      }
      for (const key of (doc.get('cancelledKeys') ?? []) as string[]) {
        (group(key).cancelled[doc.id] ??= []).push(key);
      }
    }
  }
  if (groups.size === 0) throw Error('APT_MARKET_SNAPSHOT_EMPTY');
  const batch = db.batch();
  for (const [month, bucket] of groups) {
    batch.set(db.collection(marketMonths).doc(month), {
      month,
      salesJson: JSON.stringify(bucket.sales),
      cancelledJson: JSON.stringify(bucket.cancelled),
    });
  }
  await batch.commit();
  return { months: groups.size, count };
}

export function selectAptSearchMonths(now: number, available: string[]) {
  const recent = monthsInKorea(now, 4);
  const currentMonth = recent[recent.length - 1];
  // A successful collection for the current month does not make it a full contract month.
  const previousAvailable = available.filter(month => month < currentMonth).sort().slice(-3);
  return [...new Set([...recent, ...previousAvailable])].sort();
}

function savedSalesByMonth(documents: DocumentSnapshot[]) {
  return new Map(documents.map(doc => [doc.id, {
    sales: JSON.parse(doc.get('salesJson') ?? '{}') as Record<string, Sale[]>,
    cancelled: JSON.parse(doc.get('cancelledJson') ?? '{}') as Record<string, string[]>,
  }]));
}

function collectedSalesByDistrictMonth(documents: DocumentSnapshot[]) {
  return new Map(documents.map(doc => {
    const report = doc.data() as Month;
    const sales = JSON.parse(report.salesJson) as Record<string, Sale[]>;
    const direct = JSON.parse(report.directJson ?? '{}') as Record<string,string[]>;
    for (const id of Object.keys(direct)) direct[id] = directOnlyKeys(sales[id] ?? [], direct[id]);
    return [doc.id, { ...report, sales, direct,
      cancelled: JSON.parse(report.cancelledJson ?? '{}') as Record<string, string[]> }] as const;
  }));
}

async function readOlderAptSearchMonths(db: Firestore, before: string) {
  const [archive, collected] = await Promise.all([
    db.collection(marketMonths).where('month', '<', before).get(),
    db.collection(batches).where('month', '<', before).get(),
  ]);
  return { official: savedSalesByMonth(archive.docs), live: collectedSalesByDistrictMonth(collected.docs) };
}

export function latestOlderAptSearchSale(id: string, recent: Sale[], older: () => Sale[]) {
  if (aptSearchSales(id, recent).length) return undefined;
  return aptSearchSales(id, older()).reduce<Sale | undefined>(
    (latest, sale) => !latest || isNewerAptSale(sale, latest) ? sale : latest, undefined);
}

function reviewedOutline(complex: Pick<Complex, 'id' | 'outlineJson'>) {
  const parcel = cadastralOutlines[complex.id];
  return complex.outlineJson && !parcel?.replaceExisting ? undefined : parcel;
}

function aptPublicComplex(complex: Omit<Complex, 'seedSalesJson'>) {
  const grades = gradesAsOf(applyAptLocationEvidence(complex.id, complex.grades), complex.approvalDate, complex.grades[3].source);
  grades[0] = aptBrandNameGrade(complex.name, details[complex.id]?.[1]
    ?? expansionBuilders.get(complex.id), complex.id, complex.approvalDate);
  const reviewed = aptVerifiedComplexIdentity(complex.id);
  const parcel = reviewedOutline(complex);
  const mixed = mixedTenureHouseholds(complex.id);
  const homes = mixed?.homes ?? reviewed?.homes ?? complex.homes;
  const address = reviewed?.address ?? parcel?.address ?? complex.address;
  const coordinates = reviewed?.coordinates ?? parcel?.coordinates ?? complex.coordinates;
  if (mixed || reviewed?.homes !== undefined) {
    grades[2] = {
      grade: 1 + [500, 1000, 1500, 2000].filter(limit => homes >= limit).length,
      label: homes.toLocaleString('ko-KR') + '세대',
      source: mixed ? aptMixedTenureManagementSource : reviewed?.source,
    };
  }
  const official = aptOfficialComplexFacts(complex.id);
  const age = complex.approvalDate ? kstYear() - Number(complex.approvalDate.slice(0, 4)) : null;
  const existingWalks = complex.outlineJson && !parcel ? grades : applyAptCadastralWalks(complex.id, grades);
  const locationEvidence = applyAptShortestWalks(complex.id, existingWalks);
  locationEvidence[5] = aptSchoolBoundaryGrade(
    selectAptReviewedSchool(locationEvidence[5], reviewedAptSchoolGrade(complex.id)), complex.id,
  );
  const livingArea = aptLivingArea(complex.id, complex.lawd);
  const publishedNotice = aptSchoolEnrollmentNotice({ ...complex, homes }, 2027);
  const reviewDisplay = !publishedNotice && hasAptReviewedOutlineSchoolCandidate(complex.id);
  const primaryGeometry = reviewDisplay || (publishedNotice && publishedNotice.coverage !== 'split-zone'
    && publishedNotice.boundaryDistance?.apartmentBoundarySource === 'osm') ? publicMapOutline(complex) : undefined;
  const displayGeometry = reviewDisplay ? primaryGeometry ?? reviewedDisplayOutline({ ...complex, homes }) : undefined;
  const outlineReference = displayGeometry && 'outlineReference' in displayGeometry ? displayGeometry.outlineReference : undefined;
  const schoolEnrollment2027 = publishedNotice
    ?? (reviewDisplay ? aptReviewedOutlineSchoolNotice({ ...complex, homes }, outlineReference) : undefined);
  const schoolDistanceNotice = schoolEnrollment2027?.coverage !== 'split-zone' && schoolEnrollment2027?.assignmentOnly
    ? undefined : schoolEnrollment2027;
  const reviewedSchoolAssignment = schoolDistanceNotice ? undefined
    : reviewedAptSchoolAssignment(complex.id) ?? aptOfficialSchoolZoneMatch({ ...complex, homes });
  const fullGrades = applyAptSchoolProximity(
    applyAptHexAccess(locationEvidence, (hexAccess as unknown as Record<string, AptHexAccess>)[complex.id]), complex.id,
  );
  const outlined = schoolEnrollment2027 && schoolEnrollment2027.coverage !== 'split-zone'
    && schoolEnrollment2027.boundaryDistance?.apartmentBoundarySource === 'osm'
    ? (schoolEnrollment2027.currentAssignmentSource ? displayGeometry : primaryGeometry) : undefined;
  fullGrades[5] = applyAptRepresentativeSchoolDistance(complex.id, fullGrades[5], schoolDistanceNotice,
    outlined && 'outlineReference' in outlined ? outlined.outlineReference : undefined);
  if (!schoolDistanceNotice) {
    fullGrades[5] = applyAptOfficialAssignedBoundary({ ...complex, homes }, fullGrades[5], reviewedSchoolAssignment);
  }
  correctDeogyuAccess(complex.id, fullGrades, !!(schoolEnrollment2027 || reviewedSchoolAssignment));
  const layout = verifiedLayouts[complex.id];
  return {
    ...complex, homes, address,
    ...aptRoadAddressFields({...complex, homes, address}),
    ...(layout ? { unitTypes: [...(complex.unitTypes ?? []), ...layout.types] } : {}),
    ...(schoolEnrollment2027 ? { schoolEnrollment2027 } : {}),
    ...(!schoolEnrollment2027 && reviewedSchoolAssignment ? { reviewedSchoolAssignment } : {}),
    ...(livingArea ? { livingArea } : {}),
    ...(coordinates ? { coordinates } : {}),
    details: { ...complex.details, ...official, rentalShare: official.rentalShare ?? complex.details?.rentalShare },
    unifiedGrades: true,
    grades: completeAptGrades(complex.id, scoreAptLocation(fullGrades, homes, age)),
  };
}

function publicMapOutline(complex: Pick<Complex, 'id' | 'outlineJson'>) {
  const verified = cadastralOutlines[complex.id];
  // A surveyed geometry must not be hidden by an older stored outline.
  const parcel = verified?.outlineSource === 'gov24' ? verified : reviewedOutline(complex);
  if (parcel) return {
    outline: parcel.outline, outlineSource: parcel.outlineSource ?? 'vworld',
    ...(Object.hasOwn(naesonOutlines,complex.id) && parcel.coordinates ? { coordinates: parcel.coordinates as [number,number] } : {}),
    ...(parcel.reference && (parcel.outlineSource === 'plan' || parcel.outlineSource === 'sales_plan') ? { outlineReference: parcel.reference } : {}),
  };
  if (complex.outlineJson) return { outline: cleanKnownAptOutlineOverlap(complex.id, JSON.parse(complex.outlineJson)) };
  return adjacentApartmentBoundary(complex.id) ?? reviewedAptMapOutline(complex.id) ?? verifiedAptBatchBoundary(complex.id);
}

function reviewedDisplayOutline(display: Parameters<typeof reviewedAnsanMapReference>[0]) {
  return reviewedAnsanMapReference(display) ?? reviewedPajuGoyangMapReference(display) ?? reviewedAnsanHwaseongMapReference(display) ?? reviewedGyeonggiReviewedMapReference(display) ?? reviewedSuwonGwangjuMapReference(display) ?? reviewedAdditionalPajuMapReference(display) ?? reviewedAdditionalGoyangMapReference(display);
}

// Use a long-lived read client only for handlers which never terminate it.
// Collectors and one-shot history clients have independent lifetimes.
let readClient: Firestore | undefined;
const directoryStore = () => readClient ??= firestore();
const directoryReads = new WeakMap<Firestore, { until: number; value: ReturnType<typeof readDirectory> }>();
function sharedDirectory(db: Firestore) {
  const now = Date.now();
  const hit = directoryReads.get(db);
  if (hit && hit.until > now) return hit.value;
  const value = readDirectory(db);
  directoryReads.set(db, { until: now + 60_000, value });
  void value.catch(() => { if (directoryReads.get(db)?.value === value) directoryReads.delete(db); });
  return value;
}

function mapRow({ seedSalesJson: _seed, buildingWalks: _walks, ...complex }: Complex) {
  const { outlineJson, ...display } = aptPublicComplex(complex);
  const geometry = publicMapOutline({ id: complex.id, outlineJson });
  return withAptMapCoverage({ ...display, ...(geometry ?? reviewedDisplayOutline(display)) });
}

export function createAptDirectoryHandler(makeDb = directoryStore): RequestHandler {
  let db: Firestore | undefined;
  const read = () => sharedDirectory(db ??= makeDb()).then(({ manifest, complexes }) => {
    const byId = new Map(complexes.map(row => [row.id, row]));
    const resolved = new Map<string, ReturnType<typeof mapRow>>();
    function project(row: Complex) {
      const hit = resolved.get(row.id);
      if (hit) return hit;
      const result = mapRow(row);
      resolved.set(row.id, result);
      return result;
    }
    // Yield before large projections so a concurrent detail request is not
    // blocked by scoring and geometry work for all the other complexes.
    async function build() {
      const directory: ReturnType<typeof mapRow>[] = [];
      for (let i = 0; i < complexes.length; i++) {
        if (i % 128 === 0) await new Promise<void>(resolve => setImmediate(resolve));
        directory.push(project(complexes[i]));
      }
      return { result: { ...manifest, directory }, index: indexMapRows(directory) };
    }
    let all: ReturnType<typeof build> | undefined;
    return {
      detail(id: unknown) {
        const row = typeof id === 'string' && byId.get(id);
        return row ? project(row) : null;
      },
      list: () => all ??= build().catch(error => { all = undefined; throw error; }),
    };
  });
  let cached: { expiresAt: number; day: string; data: ReturnType<typeof read> } | undefined;
  return async (req, res) => {
    const now = Date.now();
    const day = new Date(now + 9 * 3_600_000).toISOString().slice(0, 10);
    if (!cached || cached.expiresAt <= now || cached.day !== day) {
      const data = read();
      cached = { expiresAt: now + 300_000, day, data };
      void data.catch(() => { if (cached?.data === data) cached = undefined; });
    }
    try {
      const directory = await cached.data;
      res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=300');
      if (req.query?.view === 'detail') { res.json({ complex: directory.detail(req.query.id) }); return; }
      const { result, index } = await directory.list();
      if (req.query?.view === 'pins') res.json({ directory: index.pins() });
      else res.json(result);
    } catch {
      res.setHeader('Cache-Control', 'no-store');
      res.status(503).json({ error: 'APT_DIRECTORY_UNAVAILABLE' });
    }
  };
}

export async function collectAptSalesForOperation(db = firestore()) {
  const ref = db.collection(meta).doc('collection_status');
  const now = new Date().toISOString();
  try {
    const result = await refreshAptSales(db);
    const status = result.failures.length ? 'partial' : 'ok';
    await ref.set({ attemptedAt: now, status, ...result, ...(status === 'ok' ? { succeededAt: now } : {}) }, { merge: true });
    return { ...result, status };
  } catch (error) {
    const code = molitErrorCode(error);
    await ref.set({ attemptedAt: now, status: 'failed', written: 0, failures: [code] }, { merge: true });
    return { status: 'failed', written: 0, failures: [code] };
  } finally {
    await db.terminate();
  }
}


// The map's exact catalog sidecar shares the ordinary-sale history, not its
// price-per-m² peak pins or separate pre-sale rights. Existing loaded month
// snapshots supply cancellation and explicit unresolved-identity evidence.
type CatalogSearchCandidate = {
  address?: string;
  homes?: number;
  approvalDate?: string | null;
  id: string;
  name: string;
  grades: AptLocationGrade[];
  details?: { rentalShare?: number };
  outline?: AptOutline;
  outlineSource?: AptOutlineSource;
  outlineReference?: string;
};

export function catalogAptSearchSidecar<T extends CatalogSearchCandidate = ReturnType<typeof aptCatalogMarketDirectory>[number]>(
  existingIds:ReadonlySet<string>, selectedMonths:ReadonlySet<string>, through:string,
  archives:ReadonlyMap<string,{sales:Record<string,Sale[]>;cancelled:Record<string,string[]>}>,
  reports:Iterable<{month:string;sales:Record<string,Sale[]>;cancelled:Record<string,string[]>;direct?:Record<string,string[]>;unresolved?:string[]}>,
  candidates?: readonly T[],
) {
  const catalogIds = new Set<string>();
  const sourceDirectory: readonly (T | ReturnType<typeof aptCatalogMarketDirectory>[number])[] =
    candidates ?? aptCatalogMarketDirectory();
  const directory = sourceDirectory.flatMap(
    ({outline: _outline, outlineSource: _source, outlineReference: _reference, ...complex}) => {
      if (existingIds.has(complex.id) || catalogIds.has(complex.id)) return [];
      catalogIds.add(complex.id);
      return [complex];
    },
  );
  const excluded=new Map<string,Set<string>>();
  const unresolved=new Map<string,Set<string>>();
  const additional=new Map<string,Sale[]>();
  const addSales=(source:Record<string,Sale[]>)=>{
    for(const [id,rows] of Object.entries(source)) {
      if(!catalogIds.has(id))continue;
      const sales=additional.get(id)??[];
      sales.push(...rows);
      additional.set(id,sales);
    }
  };
  const addExclusions=(source:Record<string,string[]>)=>{
    for(const [id,keys] of Object.entries(source)) {
      if(!catalogIds.has(id))continue;
      const set=excluded.get(id)??new Set<string>();
      for(const key of keys)set.add(key);
      excluded.set(id,set);
    }
  };
  for(const archive of archives.values()) { addExclusions(archive.cancelled); addSales(archive.sales); }
  for(const report of reports) {
    addExclusions(report.cancelled);
    if (report.direct) addExclusions(report.direct);
    addSales(report.sales);
    for(const id of report.unresolved??[]) {
      if(!catalogIds.has(id))continue;
      const months=unresolved.get(id)??new Set<string>();
      months.add(report.month);
      unresolved.set(id,months);
    }
  }
  const prices:Record<string,Sale[]>={},fallbackPrices:Record<string,Sale>={};
  const recordedSaleIds:string[]=[];
  const identityHolds:Record<string,{officialHomes:number;catalogHomes:number;source:string}>={};
  for(const {id,check,verified} of mixedSaleChecks){
    const site=directory.find(row=>row.id===id);
    if(!site) continue;
    addExclusions({[id]:check.denied.map(value=>value.row.join('|'))});
    if(verified && site.name===check.name && site.homes===check.catalogHomes &&
      site.address===check.roadAddress && site.approvalDate===check.approved &&
      Math.abs((site.details?.rentalShare ?? -1)-100*check.rentalHomes/check.catalogHomes)<1e-6)continue;
    identityHolds[id]={officialHomes:check.officialHomes,catalogHomes:check.catalogHomes,
      source:'https://openapt.seoul.go.kr/openApt/index.do?aptCode='+id};
  }
  for(const {id,details} of directory) {
    if (Object.hasOwn(identityHolds,id) || entirelyRental({id,details})) continue;
    const history = aptCatalogMarketHistory(id)?.rows ?? [];
    const loaded = additional.get(id) ?? [];
    if (!history.length && !loaded.length) continue;
    const rejected = excluded.get(id);
    const heldMonths = unresolved.get(id);
    const seen = new Set<string>();
    const recent: Sale[] = [];
    const older: Sale[] = [];
    for (const row of [...history, ...loaded]) {
      const [date, area, price, floor] = row;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > through || !Number.isFinite(area) || area <= 0 ||
          !Number.isSafeInteger(price) || price <= 0 || !Number.isSafeInteger(floor)) continue;
      const key = row.join('|');
      const month = date.slice(0, 7).replace('-', '');
      if (seen.has(key) || rejected?.has(key) || heldMonths?.has(month)) continue;
      seen.add(key);
      if (selectedMonths.has(month)) recent.push(row);
      else older.push(row);
    }
    if (!seen.size) continue;
    recordedSaleIds.push(id);
    if(recent.length)prices[id]=recent;
    const fallback=latestOlderAptSearchSale(id,recent,()=>older);
    if(fallback)fallbackPrices[id]=fallback;
  }
  return {directory,prices,fallbackPrices,recordedSaleIds,identityHolds};
}

export function createAptSearchHandler(): RequestHandler {
  let db: Firestore | undefined;
  let cache: { key: string; until: number; value: Promise<unknown> } | undefined;
  let olderCache: { before: string; until: number; value: ReturnType<typeof readOlderAptSearchMonths> } | undefined;
  return async (_req, res) => {
    const now = Date.now();
    const recent = monthsInKorea(now);
    const currentMonth = recent[recent.length - 1];
    const key = recent.join(',');
    const store = db ??= directoryStore();
    if (!cache || cache.key !== key || cache.until <= Date.now()) {
      const value = (async () => {
        const scan = monthsInKorea(now, 6);
        const before = scan[0];
        if (!olderCache || olderCache.before !== before || olderCache.until <= now) {
          const older = readOlderAptSearchMonths(store, before);
          olderCache = { before, until: now + 30 * 60_000, value: older };
          void older.catch(() => { if (olderCache?.value === older) olderCache = undefined; });
        }
        const [{ manifest, complexes }, snapshots, csv, older] = await Promise.all([
          sharedDirectory(store), store.collection(batches).where('month', 'in', scan).get(),
          store.getAll(...scan.map(month => store.collection(marketMonths).doc(month))), olderCache.value,
        ]);
        const official = new Map([...older.official, ...savedSalesByMonth(csv)]);
        const collected = collectedSalesByDistrictMonth(snapshots.docs);
        const live = new Map([...older.live, ...collected]);
        const snapshotMonths = csv.filter(doc => doc.exists).map(doc => doc.id);
        const districts = new Set(complexes.map(complex => complex.lawd));
        const complete = scan.filter(month => snapshotMonths.includes(month) || [...districts].every(district => live.has(district + '_' + month)));
        const months = selectAptSearchMonths(now, complete);
        const searchMonths = new Set(months);
        const savedMonths = new Set([...official.keys(), ...Array.from(live.values(), report => report.month)]);
        const historicalMonths = [...savedMonths].filter(month => month <= currentMonth && !searchMonths.has(month));
        const prices: Record<string, Sale[]> = {};
        const fallbackPrices: Record<string, Sale> = {};
        const fallbackPriceEvidence: Record<string, AptSearchGapEvidence> = {};
        const directory = complexes.map(({ seedSalesJson, ...complex }) => {
          if (!entirelyRental(complex)) {
            const seed = new Map<string, Sale[]>();
            for (const sale of JSON.parse(seedSalesJson) as Sale[]) {
              const month = sale[0].slice(0, 7).replace('-', '');
              const rows = seed.get(month) ?? [];
              rows.push(sale);
              seed.set(month, rows);
            }
            const monthSales = (month: string, verifiedGapRows: Sale[] = []) => {
              const report = live.get(complex.lawd + '_' + month);
              const archive = official.get(month);
              const cancelled = new Set(archive?.cancelled[complex.id]);
              const saved = [...(seed.get(month) ?? []), ...(archive?.sales[complex.id] ?? []), ...verifiedGapRows]
                .filter(sale => !cancelled.has(sale.join('|')));
              const {rows} = reconcileAptMonth(complex.id, complex.parcel, saved, report?.sales[complex.id] ?? [],
                report?.cancelled[complex.id] ?? [], report?.unresolved);
              return brokeredAptRows(rows, report?.direct[complex.id]);
            };
            const sales = months.flatMap(month => monthSales(month));
            if (sales.length) prices[complex.id] = sales;
            const fallback = latestOlderAptSearchSale(complex.id, sales, () => {
              const olderMonths = new Set([...historicalMonths, ...[...seed.keys()]
                .filter(month => month <= currentMonth && !searchMonths.has(month))]);
              return [...olderMonths].flatMap(month => monthSales(month));
            });
            if (fallback) fallbackPrices[complex.id] = fallback;
            else {
              const verified = selectVerifiedAptSearchGap(complex, sales, fallback, currentMonth, searchMonths, month => {
                const liveMonth = live.get(complex.lawd + '_' + month);
                return {
                  archiveCancelled: official.get(month)?.cancelled[complex.id],
                  liveCancelled: liveMonth?.cancelled[complex.id],
                  liveDirect: liveMonth?.direct?.[complex.id],
                  liveUnresolved: liveMonth?.unresolved,
                  reconcile: checked => monthSales(month, checked),
                };
              });
              if (verified) {
                fallbackPrices[complex.id] = verified.sale;
                fallbackPriceEvidence[complex.id] = verified.evidence;
              }
            }
          }
          const { buildingWalks: _walks, outlineJson: _outline, ...display } = aptPublicComplex(complex);
          return display;
        });
        const confirmed = [...collected.values()].filter(report => recent.includes(report.month) && districts.has(report.lawd)).length;
        const centralMonths=[...collected.values()].filter(report=>recent.includes(report.month)&&centralDistricts.includes(report.lawd)).length;
        const latestContractDate = Object.values(prices).reduce((latest, rows) => rows.reduce((date, row) => row[0] > date ? row[0] : date, latest), '');
        const latestApiSyncAt = [...collected.values()].filter(r=>!r.cancellationsPrefiltered).reduce((latest, report) => report.fetchedAt > latest ? report.fetchedAt : latest, '');
        return { source: 'APT_FIRESTORE', ...manifest, months, snapshotMonths: snapshotMonths.filter(month => months.includes(month)), confirmedDistrictMonths: confirmed,
          expectedDistrictMonths: districts.size * recent.length, latestContractDate, latestApiSyncAt,
          regionalCoverage:{confirmed:centralMonths,expected:centralDistricts.length*recent.length,
            fromMirror:[...collected.values()].filter(r=>recent.includes(r.month)&&centralDistricts.includes(r.lawd)&&r.cancellationsPrefiltered).length},
          retainedMonths: months.filter(month => !recent.includes(month)), directory, prices, fallbackPrices, fallbackPriceEvidence,
          mapSearch: catalogAptSearchSidecar(new Set(directory.map(complex=>complex.id)), searchMonths,
            new Date(now + 9*3_600_000).toISOString().slice(0,10), official, live.values(), [...aptUnifiedCatalogDirectory(new Date(now)), ...centralDirectory(new Date(now))]) };
      })();
      cache = { key, until: Date.now() + 60_000, value };
      void value.catch(() => { if (cache?.value === value) cache = undefined; });
    }
    res.setHeader('Cache-Control', 'no-store');
    try { res.json(await cache.value); } catch { res.status(503).json({ error: 'APT_SEARCH_DB_UNAVAILABLE' }); }
  };
}


// A small public summary; no per-complex browser requests or calls to the external MOLIT API.
const tierOfficialBroker = verifiedTierSales.sales as unknown as Record<string,Sale[]>;
const tierOfficialExcluded = verifiedTierSales.excluded as unknown as Record<string,Sale[]>;
const tierOfficialDirect = verifiedTierSales.direct as unknown as Record<string,Sale[]>;
const tierSeoulBroker = seoulRefresh.ordinaryById as unknown as Readonly<Partial<Record<string,{rows:Sale[];marketHistorySource?:string}>>>;
const publishedBrokerSales: Record<string,Sale[]> = Object.fromEntries(
  Object.entries(tierSeoulBroker).flatMap(([id,record])=>record?.marketHistorySource ? [[id,record.rows]] : []),
);
export function reconcileTierSales(id:string, district:string, dong:string, month:string, saved:Sale[], direct:readonly string[], cancelled:readonly string[]): Sale[] {
  const removed = new Set([...direct,...cancelled,...(tierOfficialExcluded[id] ?? []).map(row=>row.join('|')),
    ...(tierOfficialDirect[district+'/'+dong] ?? []).map(row=>row.join('|'))]);
  const recent = tierSeoulBroker[id]?.rows ?? [];
  const supplement = [...(tierOfficialBroker[id] ?? []), ...recent].filter(row=>row[0].slice(0,7).replace('-','')===month);
  return [...new Map([...saved,...supplement].map(row=>[row.join('|'),row])).entries()].filter(([key])=>!removed.has(key)).map(([,row])=>row);
}

export function createAptLivingPriceHandler(makeDb = directoryStore): RequestHandler {
  let db: Firestore | undefined;
  let cache: {key:string; expiresAt:number; value:Promise<{full: object; recommendation: object}>} | undefined;
  return async (req,res) => {
    const now = Date.now();
    const months = aptLivingPriceMonths(now);
    const key = months.at(-1)!;
    if (!cache || cache.key !== key || cache.expiresAt <= now) {
      const store = db ??= makeDb();
      const value = (async () => {
        const {manifest,complexes} = await sharedDirectory(store);
        const excludedRentalIds = new Set(complexes.filter(entirelyRental).map(complex=>complex.id));
        const located = complexes.filter(complex=>!excludedRentalIds.has(complex.id)).map(complex=>{
          const reviewed = aptVerifiedComplexIdentity(complex.id);
          const homes = mixedTenureHouseholds(complex.id)?.homes ?? reviewed?.homes ?? complex.homes;
          const point = reviewed?.coordinates ?? reviewedOutline(complex)?.coordinates ?? complex.coordinates;
          const coordinates: [number,number] | undefined = point?.length === 2 ? [point[0],point[1]] : undefined;
          return {...complex,homes,coordinates,planningArea:aptLivingArea(complex.id,complex.lawd)};
        });
        const centers = aptLivingCenters(located);
        const assignments = new Map(located.map(complex=>[complex.id,aptLivingAssignment(complex,centers)]));
        const reference = located.filter(complex=>assignments.get(complex.id));
        const verifiedStations = aptStationTierReviews.filter(review=>
          aptLivingAssignment({...review,id:review.id.startsWith('A') ? review.id : aptStationTierSourceKey(review.id)},centers)===review.area);
        const stationByKey = new Map(verifiedStations.map(review=>[aptStationTierSourceKey(review.id),review]));
        const stationRows = verifiedStations.flatMap(aptStationTierSaleRows);
        const districts = new Set(reference.filter(c=>!entirelyRental(c)).map(c=>c.lawd));
        const batchRefs = months.flatMap(month=>[...districts,...centralDistricts].map(district=>store.collection(batches).doc(district+'_'+month)));
        const [csv, ...batchesRead] = await Promise.all([
          store.getAll(...months.map(month=>store.collection(marketMonths).doc(month)),{fieldMask:['salesJson','cancelledJson']}),
          ...Array.from({length:Math.ceil(batchRefs.length/100)},(_,i)=>store.getAll(...batchRefs.slice(i*100,i*100+100))),
        ]);
        const live = collectedSalesByDistrictMonth(batchesRead.flat().filter(doc=>doc.exists));
        const official = savedSalesByMonth(csv.filter(doc=>doc.exists));
        const prices: Record<string,Sale[]> = {};
        const reconcileSales = (complex: typeof reference[number], month:string, archive:ReturnType<typeof savedSalesByMonth>,
          collected:ReturnType<typeof collectedSalesByDistrictMonth>, seed:Sale[]=[]):Sale[] => {
          const {id,district,dong,parcel,lawd} = complex;
          const report = collected.get(lawd+'_'+month);
          const snapshot = archive.get(month);
          const cancelled = new Set(snapshot?.cancelled[id]);
          const saved = [...seed, ...(snapshot?.sales[id] ?? [])].filter(row=>!cancelled.has(row.join('|')));
          const reconciled = reconcileAptMonth(id,parcel,saved,report?.sales[id] ?? [],report?.cancelled[id] ?? [],report?.unresolved).rows;
          return reconcileTierSales(id,district,dong,month,reconciled,report?.direct[id] ?? [],[...cancelled,...(report?.cancelled[id] ?? [])]);
        };
        const directory: AptTierComplex[] = reference.map(complex=>{
          const {id,name,district,dong,coordinates,homes,planningArea} = complex;
          const seed = new Map<string,Sale[]>();
          const archivedSales = aptStationArchiveSeedAreas.has(assignments.get(id) ?? '') ? aptMarketBackfillSales[id] ?? [] : [];
          const registeredSales = JSON.parse(complex.seedSalesJson) as Sale[];
          for (const sale of [...registeredSales,...archivedSales]) {
            const month = sale[0].slice(0,7).replace('-','');
            const previous = seed.get(month) ?? [];
            previous.push(sale);
            seed.set(month,previous);
          }
          prices[id] = months.flatMap(month=>reconcileSales(complex,month,official,live,seed.get(month)));
          return {id,name,district,dong,coordinates,homes,planningArea};
        });
        const byId = new Map(complexes.map(complex => [complex.id, complex]));
        const archivedCatalogOutlines = metropolitanCatalogOutlines as unknown as Readonly<Partial<Record<string,
          readonly [coordinates:[number,number],outline:AptOutline,source:AptOutlineSource]>>>;
        const archivedIncheonOutlines = metropolitanIncheonOutlines as unknown as Readonly<Partial<Record<string,
          {name:string;coordinates:[number,number];outline:AptOutline;source:string}>>>;
        const archiveCatalogEntry = (sourceKey:string | undefined) => {
          if (!sourceKey?.startsWith('reference:catalog-')) return undefined;
          const id = sourceKey.slice('reference:'.length);
          const archived = archivedCatalogOutlines[id];
          if (!archived) return undefined;
          const [coordinates,outline,outlineSource] = archived;
          return {id,coordinates,outline,outlineSource};
        };
        let marketDirectory: Map<string,ReturnType<typeof aptCatalogMarketDirectory>[number]> | undefined;
        const archiveMarketEntry = (sourceKey:string | undefined) => {
          if (!sourceKey?.startsWith('reference:catalog-')) return undefined;
          marketDirectory ??= new Map(aptCatalogMarketDirectory().map(complex=>[complex.id,complex]));
          return marketDirectory.get(sourceKey.slice('reference:'.length));
        };
        const representativeGeometry = (area:string, item:AptTierRepresentativeLocation) => {
          const complex = item.id ? byId.get(item.id) : undefined;
          const officialReference = officialAptTierBoundary(area,item);
          // An exact reviewed identity with a verified center uses the same polygon in both views.
          const linkedReference = !item.id && officialReference?.coordinates ? officialReference : undefined;
          const market = archiveMarketEntry(item.sourceKey);
          const marketOutline = market && 'outline' in market && market.outline?.length ? {
            outline:market.outline,outlineSource:market.outlineSource,outlineReference:market.outlineReference,
          } : undefined;
          const archived = archiveCatalogEntry(item.sourceKey);
          const archivedOutline = archived ? { coordinates:archived.coordinates,outline:archived.outline,outlineSource:archived.outlineSource } : undefined;
          const regionalId = item.sourceKey?.startsWith('reference:reb-') ? item.sourceKey.slice('reference:'.length) : undefined;
          const incheon = regionalId ? archivedIncheonOutlines[regionalId] : undefined;
          const incheonOutline = incheon?.name===item.name && item.coordinates &&
            incheon.coordinates[0]===item.coordinates[0] && incheon.coordinates[1]===item.coordinates[1]
            ? {outline:incheon.outline,outlineSource:'osm' as const,outlineReference:incheon.source} : undefined;
          const station = item.sourceKey ? stationByKey.get(item.sourceKey) : undefined;
          const stationOutline = station?.outline && station.outlineSource ? {
            outline:station.outline,outlineSource:station.outlineSource,outlineReference:station.outlineReference,
          } : undefined;
          return (complex ? publicMapOutline(complex) ?? reviewedDisplayOutline(complex) : undefined)
            ?? marketOutline ?? archivedOutline ?? incheonOutline ?? stationOutline ?? linkedReference ??
            reviewedAptTierReferenceOutline(area,item) ?? verifiedAptBatchReferenceBoundary(area,item.name,item.coordinates) ??
            officialReference;
        };
        const tierFeed = {directory,prices,months,centers,officialStock,metropolitanRecentMonths:aptMetropolitanSaleWindowMonths,
          excludedRentalIds, representativeSeparationMetres:aptLivingRepresentativeSeparation,
          representativePriceRatio:aptLivingRepresentativePriceRatio,
          representativeHouseholdRatio:aptLivingRepresentativeHouseholdRatio,
          resolveRepresentativeLocation: (area:string, item:AptTierRepresentativeLocation) => {
            if (item.id?.startsWith('catalog-')) {
              const plan = officialAptUnpricedPlan(item.id, item.name);
              if (plan?.coordinates) return plan.coordinates;
            }
            const archived = archiveMarketEntry(item.sourceKey);
            const geometry = representativeGeometry(area,item);
            return archived?.coordinates ?? (geometry && 'coordinates' in geometry ? geometry.coordinates : item.coordinates);
          },
          isRentalRepresentative: (area:string, item:AptTierRepresentativeLocation) => {
            const market = archiveMarketEntry(item.sourceKey);
            const id = item.id ?? market?.id ?? archiveCatalogEntry(item.sourceKey)?.id ?? aptCatalogMarketTierLink(area,item);
            return id !== undefined && (excludedRentalIds.has(id) || entirelyRental({id}) || market?.details?.rentalShare===100);
          },
          priceBasis:'highest-unit-price' as const,householdWeight:true,minimumHouseholds:aptLivingMinimumHouseholds,
          referencePeaks:referencePeaks.rows,
          referenceHouseholds:{...metropolitanArchive.homes,...expansionComparables.homes,...expansionGapComparables.homes,...verifiedTierHouseholds.reference,
            ...Object.fromEntries(verifiedStations.map(review=>[review.id,review.homes]))},
          representativeLocations:{...metropolitanArchive.coordinates,...expansionComparables.coordinates,...tierRepresentativeLocations.coordinates,...indeogwonTierReview.coordinates,...expansionRepresentativeLocations.coordinates,
            ...Object.fromEntries([...stationByKey].map(([key,review])=>[key,review.coordinates]))},
          verifiedSupplement:[...tierSupplementRows,...(expansionComparables.rows as unknown as AptTierVerifiedRow[]),...(expansionGapComparables.rows as unknown as AptTierVerifiedRow[])],
          smallReference:smallReference.rows as unknown as AptSmallReferenceRow[],
        };
        const initial = aptLivingPriceRows({...tierFeed,olderMonths:[]});
        const missing = new Set(initial.rows.filter(row=>row.price===null && row.eligibleComplexes>0).map(row=>row.name));
        const stationMonths = new Set(stationRows.map(row=>row[2]+'/'+row[4]));
        const verifiedArchive = [...(metropolitanArchive.rows as unknown as AptTierVerifiedRow[]).filter(row=>!stationMonths.has(row[2]+'/'+row[4])),...stationRows];
        const olderMonths = new Set(verifiedArchive.map(row=>row[4]));
        if (missing.size) {
          const older = await readOlderAptSearchMonths(store,months[0]).catch(()=>undefined);
          if (older) {
            const byDistrict = new Map<string,Set<string>>();
            for (const report of older.live.values()) {
              const districtMonths = byDistrict.get(report.lawd) ?? new Set(older.official.keys());
              districtMonths.add(report.month);
              byDistrict.set(report.lawd,districtMonths);
            }
            for (const complex of reference) {
              if (!missing.has(assignments.get(complex.id) ?? '')) continue;
              for (const month of byDistrict.get(complex.lawd) ?? older.official.keys()) {
                olderMonths.add(month);
                prices[complex.id].push(...reconcileSales(complex,month,older.official,older.live));
              }
            }
          }
        }
        const canonicalMonths = new Set(Object.entries(prices).flatMap(([id,rows])=>rows.flatMap(([date,area,,floor])=>
          area>=aptLivingMinimumArea && floor>0 ? [id+'/'+date.slice(0,7).replace('-','')] : [])));
        const supplements = verifiedArchive.filter(row=>!row[2].startsWith('large:') ||
          !canonicalMonths.has(row[2].slice('large:'.length)+'/'+row[4]));
        const {recommendationTiers, ...livingPrices} = aptLivingPriceRows({...tierFeed,olderMonths:[...olderMonths],
          verifiedSupplement:[...tierFeed.verifiedSupplement,...supplements]});
        const info = {source:'APT_FIRESTORE',revision:manifest.revision,checkedAt:new Date(now).toISOString()};
        const rows = livingPrices.rows.map(row => {
          const rankedComparisons = row.rankedComparisons.map(item => {
            const { sourceCoordinates, sourceKey, ...representative } = item;
            // Reviewed links match the original transaction reference before the
            // public map places the pin at the verified complex center.
            const reference = {...representative, sourceKey, coordinates:sourceCoordinates};
            const geometry = representativeGeometry(row.name,reference);
            const station = sourceKey ? stationByKey.get(sourceKey) : undefined;
            const stationMarketId = station && aptMarketBackfillSales[station.id]?.length ? station.id : undefined;
            const marketId = representative.id ? undefined : archiveMarketEntry(sourceKey)?.id ?? archiveCatalogEntry(sourceKey)?.id ?? aptCatalogMarketTierLink(row.name,reference) ?? stationMarketId;
            const projectReference = representative.id ? undefined : aptVerifiedRightsProjectLink(row.name,reference);
            const archivedPoint = station?.coordinates ?? (sourceKey && Object.hasOwn(metropolitanArchive.coordinates,sourceKey)
              ? (metropolitanArchive.coordinates as Readonly<Record<string,number[]>>)[sourceKey] : undefined);
            const mapPointUrl = !representative.id && !marketId && archivedPoint?.length===2 && archivedPoint.every(Number.isFinite)
              ? `https://map.kakao.com/link/map/${archivedPoint[0]},${archivedPoint[1]}` : undefined;
            return {...representative,...geometry,coordinates:representative.coordinates,...(marketId ? {marketId} : {}),
              ...(mapPointUrl ? {mapPointUrl} : {}),...(projectReference ? {projectReference} : {})};
          });
          const unpricedRepresentatives = row.unpricedRepresentatives?.map(item=>{
            const plan=officialAptUnpricedPlan(item.marketId,item.name);
            return plan ? {...item,...plan,coordinates:item.coordinates} : item;
          });
          return {...row, rankedComparisons, ...(unpricedRepresentatives ? {unpricedRepresentatives} : {}), anchor: aptRepresentativeMedian(rankedComparisons) ?? row.anchor};
        });
        const {centralRows,centralTiers,ranked}=centralLivingPrices(live.values(),{baseline:rows,minimumArea:aptLivingMinimumArea,
          minimumHouseholds:aptLivingMinimumHouseholds,limit:aptLivingRepresentativeLimit,ranks:aptLivingPriceRanks,median:aptRepresentativeMedian});
        const combinedRows = rows.map(row=>({...row,score:ranked.get(row.name)?.rank??row.score}));
        const tiers = Object.fromEntries(Object.entries(recommendationTiers).map(([id,tier])=>
          [id,{...tier,...ranked.get(tier.name)}]));
        const full = {...info,centralRows,
          smallReferenceAsOf:smallReference.asOf,
          seoulRightsSnapshot:verifiedTierSupplement.seoulRightsSnapshot,
          gyeonggiRightsSnapshot:verifiedTierSupplement.gyeonggiRightsSnapshot,
          metropolitanArchiveSources:metropolitanArchive.sources,
          officialSeoulDealingThrough:verifiedTierSales.end,
          ...livingPrices, rows:combinedRows, highestScore:Math.max(1,...Array.from(ranked.values(),x=>x.rank))};
        return { full, recommendation: {...info, centralTiers, tiers} };
      })();
      cache = {key,expiresAt:now+30*60_000,value};
      void value.catch(()=>{if(cache?.value===value)cache=undefined;});
    }
    try {
      const result = await cache.value;
      res.setHeader('Cache-Control','public, max-age=120, s-maxage=300');
      res.json(req.query.view === 'recommendation' ? result.recommendation : result.full);
    } catch {
      res.status(503).json({error:'APT_LIVING_PRICE_UNAVAILABLE'});
    }
  };
}

const historyCatalogIds = new Map([
  ['gwacheon_raemian_sur', 'A42703002'],
  ['gangdong_gracium', 'A10025263'],
  ['mapo_raemian_prugio', 'A12175203'],
  ['yongsan_ichon_hangaram', 'A14072701'],
]);

function historyMonths(start: string, end: string) {
  const cursor = new Date(Date.UTC(Number(start.slice(0, 4)), Number(start.slice(4)) - 1));
  const months: string[] = [];
  while (months.length < 36) {
    const month = cursor.toISOString().slice(0, 7).replace('-', '');
    if (month > end) break;
    months.push(month);
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }
  return months;
}

function reconcileAptMonth(id: string, parcel: string, saved: Sale[], fresh: Sale[], cancelled: string[], unresolved?: string[]) {
  // A district response may be complete while its trades fail to match a specific complex.
  if (unresolved && parcel && !unresolved.includes(id) && (fresh.length || cancelled.length || !saved.length)) {
    return { rows: fresh, complete: true };
  }
  const rows = new Map(fresh.map(row => [row.join('|'), row]));
  const removed = new Set(cancelled);
  for (const row of saved) {
    const key = row.join('|');
    if (!removed.has(key) && !rows.has(key)) rows.set(key, row);
  }
  return { rows: [...rows.values()], complete: false };
}

export function projectAptHistoryMonth(id: string, parcel: string, month: string, seed: Sale[], report?: Month, privateKeys?: Set<string>) {
  const saved = seed.filter(row => row[0].slice(0, 7).replace('-', '') === month);
  const fresh = report ? (JSON.parse(report.salesJson) as Record<string, Sale[]>)[id] ?? [] : [];
  const cancelled = report ? (JSON.parse(report.cancelledJson ?? '{}') as Record<string, string[]>)[id] ?? [] : [];
  if (privateKeys && report?.directJson) {
    const direct = (JSON.parse(report.directJson) as Record<string, string[]>)[id] ?? [];
    for (const key of directOnlyKeys(fresh, direct)) privateKeys.add(key);
  }
  return reconcileAptMonth(id, parcel, saved, fresh, cancelled, report?.unresolved);
}

// One bounded, cached query for the map; never reads transaction history per visible pin.
export function createAptRecentMarketPeaksHandler(makeDb = firestore, clock = Date.now): RequestHandler {
  let cache:{date:string; until:number; result:Promise<unknown>}|undefined;
  let db:Firestore|undefined;
  let olderCache:{key:string;until:number;result:ReturnType<typeof readOlderDistrictPeakRows>}|undefined;
  async function readOlderDistrictPeakRows(store:Firestore,months:string[]) {
    const snapshot = await store.collection(batches).where('month','in',months).get();
    return [...collectedSalesByDistrictMonth(snapshot.docs).values()];
  }
  return async (_req,res) => {
    const now=clock(), window=recentMarketPeakWindow(now);
    if (!cache || cache.date!==window.through || cache.until<=now) {
      const result=(async()=>{
        const store=db ??= makeDb();
        const olderMonths=window.months.filter(month=>!window.recentMonths.includes(month));
        const olderKey=olderMonths.join(',');
        if(!olderCache || olderCache.key!==olderKey || olderCache.until<=now) {
          const olderResult=readOlderDistrictPeakRows(store,olderMonths);
          olderCache={key:olderKey,until:now+30*60_000,result:olderResult};
          void olderResult.catch(()=>{if(olderCache?.result===olderResult)olderCache=undefined;});
        }
        const [archive,batch,older]=await Promise.all([
          store.getAll(...window.months.map(month=>store.collection(marketMonths).doc(month))),
          store.collection(batches).where('month','in',window.recentMonths).get(),
          olderCache.result,
        ]);
        const collected=[...collectedSalesByDistrictMonth(batch.docs).values()];
        const districtReports=[...older,...collected];
        const copies=[...savedSalesByMonth(archive).values(),...districtReports];
        const survivingCancelledKeys=new Map<string,Set<string>>();
        // A latest district report can explicitly contain both an active row and a
        // cancellation with identical projected fields. Only that report can prove
        // the surviving occurrence; an archived match alone may be the cancelled one.
        for(const {sales,cancelled,unresolved,direct} of districtReports) {
          const unresolvedIds=new Set(unresolved ?? []);
          for(const [id,keys] of Object.entries(cancelled)) {
            if(unresolvedIds.has(id) || !sales[id]?.length)continue;
            const rejected=new Set(keys);
            for(const row of sales[id]) {
              const key=row.join('|');
              if(!rejected.has(key) || direct[id]?.includes(key))continue;
              const surviving=survivingCancelledKeys.get(id) ?? new Set<string>();
              surviving.add(key);
              survivingCancelledKeys.set(id,surviving);
            }
          }
        }
        const cancellations=[...copies.map(copy=>copy.cancelled),...districtReports.map(report=>report.direct)];
        const live=calculateRecentMarketPeaks([
          ...copies.map(copy=>copy.sales), aptCatalogSavedMarketRows, publishedBrokerSales,
        ],cancellations,window,survivingCancelledKeys);
        // Frozen exports fill missing entries; they never replace an existing live peak.
        const supplemental=calculateRecentMarketPeaks([aptMarketBackfillSales],cancellations,window,survivingCancelledKeys);
        const peaks={...supplemental.peaks,...live.peaks};
        const latestObservedContractDate=[live.latestObservedContractDate,supplemental.latestObservedContractDate]
          .sort((a,b)=>(b ?? '').localeCompare(a ?? ''))[0];
        const latestApiSyncAt=collected.filter(r=>!r.cancellationsPrefiltered).reduce((latest,report)=>report.fetchedAt>latest?report.fetchedAt:latest,'') || null;
        return {since:window.since,through:window.through,days:recentMarketPeakDays,fallbackSince:window.fallbackSince,fallbackDays:recentMarketPeakFallbackDays,basis:recentMarketPeakBasis,latestApiSyncAt,latestObservedContractDate,peaks};
      })();
      cache={date:window.through,until:now+5*60_000,result};
      void result.catch(()=>{if(cache?.result===result)cache=undefined;});
    }
    try {
      const result=await cache.result;
      res.setHeader('Cache-Control','public, max-age=60, s-maxage=300');
      res.json(result);
    } catch { res.status(503).json({error:'APT_MARKET_PEAKS_UNAVAILABLE'}); }
  };
}

export function createAptMarketHistoryHandler(makeDb = firestore): RequestHandler {
  return async (req, res) => {
    const suppliedId = typeof req.query.complex === 'string' ? req.query.complex : '';
    const id = mixedTenureOwnershipId(suppliedId) ?? suppliedId;
    if(Object.hasOwn(centralStock,id)) {
      const db=makeDb();
      try {
        const data=await centralHistory(db,id,monthsInKorea(Date.now(),36));
        res.setHeader('Cache-Control','public, max-age=60, s-maxage=300');
        res.json(data);
      }catch{res.status(503).json({error:'APT_MARKET_HISTORY_UNAVAILABLE'});}
      finally{await db.terminate().catch(()=>{});}
      return;
    }
    const catalog = aptCatalogMarketHistory(id);
    if (catalog) {
      res.setHeader('Cache-Control','public, max-age=120, s-maxage=300');
      res.json(catalog);
      return;
    }
    if (!/^A\d{8}$/.test(id)) { res.status(400).json({ error: 'APT_INVALID_COMPLEX' }); return; }
    let store: Firestore | undefined;
    try {
      store = makeDb();
      const manifest = (await store.collection(meta).doc('active').get()).data() as Manifest | undefined;
      if (!manifest || !/^kapt-\d{8}-[a-f0-9]{12}$/.test(manifest.revision)) throw Error('APT_DIRECTORY_NOT_READY');
      const complexRef = store.collection('apt_search_seeds_v1').doc(manifest.revision).collection(collection).doc(id);
      const [complexDoc, supplement] = await store.getAll(complexRef, store.collection(marketHistory).doc(id));
      const complex = (complexDoc.data() as Complex | undefined) ?? expandedComplexes.get(id);
      if (!complex) { res.status(404).json({ error: 'APT_COMPLEX_NOT_FOUND' }); return; }
      if (entirelyRental(complex)) {
        res.json({ rows: [], completeMonths: [], asks: [], historySource: null, officialThrough: null });
        return;
      }
      const monthAt = (offset: number) => {
        const kst = new Date(Date.now() + 9 * 3600_000);
        return new Date(Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth() + offset, 1)).toISOString().slice(0, 7).replace('-', '');
      };
      const months = historyMonths(monthAt(-35), monthAt(0));
      const reports = await store.getAll(...months.map(month => store!.collection(batches).doc(complex.lawd + '_' + month)));
      const saved = JSON.parse(complex.seedSalesJson) as Sale[];
      const additional = JSON.parse(supplement.get('salesJson') ?? '[]') as Sale[];
      const cancelled = new Set<string>(supplement.get('cancelledKeys') ?? []);
      const archive = id === indeogwonTheFirstSales.id ? indeogwonTheFirstSales : undefined;
      const backfill = Object.hasOwn(aptOperatingMarketBackfill,id) ? aptOperatingMarketBackfill[id] : undefined;
      const archivedRows = (archive?.rows ?? []) as Sale[];
      const fallback = [...saved, ...archivedRows, ...(backfill?.rows ?? [])]
        .filter(row => !cancelled.has(row.join('|'))).concat(additional);
      const rows = new Map<string, Sale>();
      const privateKeys = new Set<string>();
      const completeMonths: string[] = [];
      for (const [index, month] of months.entries()) {
        const result = projectAptHistoryMonth(id, complex.parcel, month, fallback, reports[index].data() as Month | undefined, privateKeys);
        if (result.complete) completeMonths.push(month);
        for (const deal of result.rows) rows.set(deal.join('|'), deal);
      }
      // Central Xi has two independently reported phases on the same lot;
      // the older active alias supplies only phase 2. Keep matching ordinary
      // rows from both verified phases, while later recorded cancellations win.
      const reviewedOrdinary = naesonComparisons.complexes.find(entry=>entry.kaptId===id && 'canonicalOrdinary' in entry && entry.canonicalOrdinary);
      const verifiedBroker = tierSeoulBroker[id];
      const extraSales:Sale[] = [
        ...(publishedBrokerSales[id] ?? []),
        ...(reviewedOrdinary?.rows ?? []).flatMap<Sale>(([date,area,price,floor,kind])=>
          kind===0 ? [[String(date),Number(area),Number(price),Number(floor)]] : []),
      ];
      const reviewedCancelled = new Set(cancelled);
      if (extraSales.length) for (const report of reports) {
        const archive = report.data() as Month | undefined;
        const removed=(JSON.parse(archive?.cancelledJson ?? '{}') as Record<string,string[]>)[id] ?? [];
        for (const key of removed) reviewedCancelled.add(key);
      }
      for (const deal of extraSales) {
        const key=deal.join('|');
        if (!reviewedCancelled.has(key) && !rows.has(key)) rows.set(key,deal);
      }
      // Apply private-deal exclusions after merging all snapshots and supplements.
      for (const key of privateKeys) rows.delete(key);
      const asks = JSON.parse(supplement.get('asksJson') ?? '[]');
      res.setHeader('Cache-Control', 'public, max-age=120, s-maxage=300');
      const verifiedThrough = supplement.get('officialTo') ?? archive?.officialThrough ?? null;
      const publishedBackfill = backfill && backfill.rows.some(row => rows.has(row.join('|'))) ? backfill : undefined;
      // Owner-reviewed rights remain separate from the sale history and price chart.
      const reviewedRights = [...ownerComparisons.complexes,...naesonComparisons.complexes].find(entry=>entry.kaptId===id && 'canonicalRights' in entry && entry.canonicalRights);
      const rightsRows = (reviewedRights?.rows ?? []).flatMap<AptMarketRight>(([d,a,p,f,kind])=>
        kind===1 || kind===2 ? [[String(d),Number(a),Number(p),Number(f),kind===1 ? '입주권' : '분양권']] : [])
        .sort((a,b)=>b[0].localeCompare(a[0]));

      res.json({ rows: [...rows.values()], completeMonths, asks, historySource: supplement.get('historySource') ?? archive?.source ??
        verifiedBroker?.marketHistorySource ?? (publishedBackfill ? 'https://rt.molit.go.kr/pt/xls/xls.do' : null),
        officialThrough: verifiedThrough ?? publishedBackfill?.officialThrough ?? null,
        ...(archive || publishedBackfill ? {officialSince:archive?.officialSince ?? publishedBackfill?.officialSince} : {}),
        ...(rightsRows.length ? {rightsRows, rightsOfficialThrough:'2026-11-30'} : {}) });
    } catch {
      res.status(503).json({ error: 'APT_MARKET_HISTORY_UNAVAILABLE' });
    } finally {
      await store?.terminate().catch(() => {});
    }
  };
}

export function createAptTransitNetworkHandler(makeDb = firestore): RequestHandler {
  return async (_req, res) => {
    let store: Firestore | undefined;
    try {
      store = makeDb();
      const snapshot = await store.doc('apt_transit_v1/network').get();
      const payload = snapshot.get('payloadJson');
      if (typeof payload !== 'string') throw Error('APT_TRANSIT_NETWORK_NOT_READY');
      res.setHeader('Cache-Control', 'public, max-age=600, s-maxage=1800');
      res.json(addAptLine1South(addAptShinbundangRideTimes(addAptGtxA(JSON.parse(payload) as AptTransitNetwork))));
    } catch {
      res.status(503).json({ error: 'APT_TRANSIT_NETWORK_UNAVAILABLE' });
    } finally {
      await store?.terminate().catch(() => {});
    }
  };
}

export function createAptTradeHistoryHandler(makeDb = firestore): RequestHandler {
  let db: Firestore | undefined;
  return async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const query = parseTradeHistoryQuery(req.query);
    if (!query) { res.status(400).json({ error: 'TRADE_HISTORY_INVALID_SELECTION' }); return; }
    const id = historyCatalogIds.get(query.complex);
    const family = tradeHistoryComplexes.find(complex => complex.id === query.complex)
      ?.families.find(item => item.id === query.family);
    if (!id || !family) { res.status(400).json({ error: 'TRADE_HISTORY_INVALID_SELECTION' }); return; }
    const store = db ??= makeDb();
    try {
      const manifest = (await store.collection(meta).doc('active').get()).data() as Manifest | undefined;
      if (!manifest || !/^kapt-\d{8}-[a-f0-9]{12}$/.test(manifest.revision)) throw Error('APT_DIRECTORY_NOT_READY');
      const months = historyMonths(query.start, query.end);
      const [complexSnapshot, supplement, ...snapshots] = await store.getAll(
        store.collection('apt_search_seeds_v1').doc(manifest.revision).collection(collection).doc(id),
        store.collection(marketHistory).doc(id),
        ...months.map(month => store.collection(batches).doc(query.district + '_' + month)),
      );
      const complex = complexSnapshot.data() as Complex | undefined;
      if (!complex || complex.lawd !== query.district) throw Error('APT_HISTORY_COMPLEX_NOT_READY');
      const saved = JSON.parse(complex.seedSalesJson) as Sale[];
      const additional = JSON.parse(supplement.get('salesJson') ?? '[]') as Sale[];
      const cancelled = new Set<string>(supplement.get('cancelledKeys') ?? []);
      const seed = [...new Map([...saved.filter(row => !cancelled.has(row.join('|'))), ...additional]
        .map(row => [row.join('|'), row])).values()];
      const completeMonths: string[] = [];
      const rows: TradeHistoryRow[] = [];
      for (const [index, month] of months.entries()) {
        const report = snapshots[index].data() as Month | undefined;
        const result = projectAptHistoryMonth(id, complex.parcel, month, seed, report);
        if (result.complete) completeMonths.push(month);
        for (const [dealDate, exactArea, amountManwon, floor] of result.rows) {
          if (Math.floor(exactArea) === family.area)
            rows.push({ dealDate, exactArea, amountManwon, floor, cancelled: false });
        }
      }
      rows.sort((a, b) => b.dealDate.localeCompare(a.dealDate) || b.amountManwon - a.amountManwon || b.floor - a.floor);
      const pageSize = 20;
      const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
      if (query.page > totalPages) { res.status(400).json({ error: 'TRADE_HISTORY_INVALID_SELECTION' }); return; }
      const offset = (query.page - 1) * pageSize;
      res.json({ source: 'APT_FIRESTORE', coverage: 'saved_snapshot_only', revision: manifest.revision,
        checkedAt: new Date().toISOString(), completeMonths, ...query, totalPages,
        storedRows: rows.length, activeRows: rows.length, cancelledRows: 0,
        rows: rows.slice(offset, offset + pageSize) });
    } catch {
      res.status(503).json({ error: 'TRADE_HISTORY_UNAVAILABLE' });
    }
  };
}

// The existing Apt polling endpoint invokes this guard. Keep cold starts independent of the supplier.
let lastAttempt = 0;
let running: ReturnType<typeof refreshAptSales> | undefined;
export function refreshAptSalesIfDue() {
  if (running) return running;
  if (Date.now() - lastAttempt < 6 * 3_600_000) return Promise.resolve({ skipped: 'RECENT_APT_API_ATTEMPT' });
  lastAttempt = Date.now();
  running = refreshAptSales().finally(() => { running = undefined; });
  return running;
}
