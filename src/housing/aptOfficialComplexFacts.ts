import inventory from './aptRentalInventory.json';
import { mixedTenureHouseholds } from './aptMixedTenure';
import { adjacentApartmentBoundary } from './aptAdjacentApartmentBoundaries';

type BuildingRatios = {
  coverageRatio?: number; floorAreaRatio?: number; ratioSource?: string; ratioBasis?: string;
};
type ComplexIdentity = { homes?: number; address?: string; coordinates?: [number, number]; source: string };

// K-apt Gyeonggi public directory: matched by complex name, lot and approval date.
const gyeonggiOfficialDirectory = "https://www.k-apt.go.kr/cmmn/introMmentPop.do?bjdCode=41&searchOccuDate=202610&upYn=Y";

const verifiedIdentities: Readonly<Partial<Record<string, ComplexIdentity>>> = {
  A48090113: { homes: 1551, source: gyeonggiOfficialDirectory },
  A41183816: { homes: 720, source: gyeonggiOfficialDirectory },
  A43772723: { homes: 1074, source: gyeonggiOfficialDirectory },
  A48772001: { homes: 398, source: gyeonggiOfficialDirectory },
  A13580002: { homes: 261, source: "https://openapt.seoul.go.kr/openApt/index.do?aptCode=A13580002" },
  A10024891: { homes: 913, source: "https://soco.seoul.go.kr/youth/pgm/home/yohome/view.do?homeCode=20000353&menuNo=400002" },
  A13879102: { homes: 3930, source: "https://openapt.seoul.go.kr/openApt/index.do?aptCode=A13879102" },
  A14319012: { homes: 1177, source: "https://www.kbland.kr/se/c/16424" },
  // Seoul apartment management register OA-15818, matched by ID and 대흥로 175.
  A10027714: { coordinates: [37.5433497,126.9354096], source: "https://woori-chunsa.com/playgrounds/554404" },
  A10025003: { coordinates: [37.55557,126.94451], source: "https://data.seoul.go.kr/dataList/OA-15818/S/1/datasetView.do" },
  A13822002: { coordinates: [37.5083905,127.0895562], source: "https://openapt.seoul.go.kr/openApt/index.do?aptCode=A13822002" },
  A14007002: { coordinates: [37.5380983,126.9554472], source: "https://openapt.seoul.go.kr/openApt/index.do?aptCode=A14007002" },
  A15286809: { coordinates: [37.4935926,126.8755006], address: "서울특별시 구로구 구일로4길 65", source: "https://openapt.seoul.go.kr/openApt/index.do?aptCode=A15286809" },
  A10027691: { address: "경기도 하남시 아리수로 530", source: "https://www.codil.or.kr/filebank/original/RK/OTKCRK170390/OTKCRK170390.pdf#page=97" },
  A15807707: { address: "서울특별시 양천구 목동로3길 41", source: "https://openapt.seoul.go.kr/openApt/index.do?aptCode=A15807707" },
};

export function aptVerifiedComplexIdentity(id: string) {
  const site = adjacentApartmentBoundary(id);
  if (site) return { coordinates:site.coordinates, source:site.outlineReference } as ComplexIdentity;
  return verifiedIdentities[id];
}

// Ratios from the Korea Housing Management rental inventory, matched by address and household count.
const rentalHomes: Readonly<Partial<Record<string, number[]>>> = inventory.homes;
const facts: Readonly<Partial<Record<string, BuildingRatios>>> = {
  A13522008: { coverageRatio: 15.87, floorAreaRatio: 192.39 },
  A13985908: { coverageRatio: 18.07, floorAreaRatio: 186.43 },
  A14206310: { coverageRatio: 14.21, floorAreaRatio: 158.55 },
  A14276311: { coverageRatio: 13.5, floorAreaRatio: 172 },
  A15703313: { coverageRatio: 21.22, floorAreaRatio: 249.6 },
  A15774708: { floorAreaRatio: 190.43 },
  A15776414: { coverageRatio: 16.72, floorAreaRatio: 173 },
  A15776715: { coverageRatio: 18.53, floorAreaRatio: 222 },
  A15776916: { coverageRatio: 15, floorAreaRatio: 192 },
  A46372312: { coverageRatio: 10.72, floorAreaRatio: 121.55 },
  A46391330: { coverageRatio: 13.8, floorAreaRatio: 128.31 },
  A10019865: { coverageRatio: 25.18, floorAreaRatio: 243.73, ratioSource: "https://newsstore.co.kr/detail.php?number=106115", ratioBasis: "사업시행인가" },
  A10020344: { coverageRatio: 25.7, floorAreaRatio: 419.73, ratioSource: "https://www.ddm.go.kr/www/contents.do?key=963", ratioBasis: "사업시행인가" },
  A10020570: { coverageRatio: 18.73, floorAreaRatio: 299.9, ratioSource: "https://data.seoul.go.kr/dataList/OA-23051/S/1/datasetView.do" },
  A10022652: { coverageRatio: 28, floorAreaRatio: 206.36, ratioSource: "https://data.seoul.go.kr/dataList/OA-23051/S/1/datasetView.do" },
  A10023043: { coverageRatio: 19.89, floorAreaRatio: 299.84, ratioSource: "https://data.seoul.go.kr/dataList/OA-23051/S/1/datasetView.do" },
  A10026318: { coverageRatio: 16.21, floorAreaRatio: 211.82, ratioSource: "https://aptchu.com/apt/41135-77" },
  A13509012: { coverageRatio: 19.94, floorAreaRatio: 276.75, ratioSource: "https://data.seoul.go.kr/dataList/OA-23051/S/1/datasetView.do" },
  A13524009: { coverageRatio: 14.86, ratioSource: "https://seonsu.ai/complex/32068-개포동-대치2단지" },
  A13611202: { coverageRatio: 21.08, floorAreaRatio: 269.82, ratioSource: "https://data.seoul.go.kr/dataList/OA-23051/S/1/datasetView.do" },
  A13813010: { coverageRatio: 14, floorAreaRatio: 177, ratioSource: "https://seonsu.ai/complex/32342-오금동-현대" },
  A13981903: { coverageRatio: 14, ratioSource: "https://seonsu.ai/complex/30573-상계동-상계주공14단지" },
};

export function aptOfficialComplexFacts(id: string) {
  const mixed = mixedTenureHouseholds(id);
  const [rental, total] = mixed ? [mixed.rentalHomes, mixed.homes] : rentalHomes[id] ?? [];
  return { ...facts[id], rentalShare: total > 0 ? 100 * rental / total : undefined };
}
