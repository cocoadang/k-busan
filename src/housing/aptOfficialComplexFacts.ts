type OfficialComplexFacts = { coverageRatio?: number; floorAreaRatio?: number; rentalShare: number; source: string };

const rentalInventory = 'https://www.data.go.kr/data/15068613/fileData.do';
const facts: Readonly<Partial<Record<string, OfficialComplexFacts>>> = {
  A13522008: { coverageRatio: 15.87, floorAreaRatio: 192.39, rentalShare: 100, source: rentalInventory },
  A13985908: { coverageRatio: 18.07, floorAreaRatio: 186.43, rentalShare: 100, source: rentalInventory },
  A14206310: { coverageRatio: 14.21, floorAreaRatio: 158.55, rentalShare: 100, source: rentalInventory },
  A14276311: { coverageRatio: 13.5, floorAreaRatio: 172, rentalShare: 100, source: rentalInventory },
  A15703313: { coverageRatio: 21.22, floorAreaRatio: 249.6, rentalShare: 100, source: rentalInventory },
  A15774708: { floorAreaRatio: 190.43, rentalShare: 100, source: rentalInventory },
  A15776414: { coverageRatio: 16.72, floorAreaRatio: 173, rentalShare: 100, source: rentalInventory },
  A15776715: { coverageRatio: 18.53, floorAreaRatio: 222, rentalShare: 100, source: rentalInventory },
  A15776916: { coverageRatio: 15, floorAreaRatio: 192, rentalShare: 100, source: rentalInventory },
  A46372312: { coverageRatio: 10.72, floorAreaRatio: 121.55, rentalShare: 100, source: rentalInventory },
  A46391330: { coverageRatio: 13.8, floorAreaRatio: 128.31, rentalShare: 100, source: rentalInventory },
  A13984005: { rentalShare: 0, source: 'https://www.k-apt.go.kr/kaptinfo/kaptSimilarZoneList.do?kapt_code=A13204408&search_date=201501' },
};

export function aptOfficialComplexFacts(id: string) {
  return facts[id];
}
