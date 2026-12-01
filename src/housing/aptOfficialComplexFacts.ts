import inventory from './aptRentalInventory.json';

type BuildingRatios = { coverageRatio?: number; floorAreaRatio?: number };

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
};

export function aptOfficialComplexFacts(id: string) {
  const [rental, total] = rentalHomes[id] ?? [];
  return { ...facts[id], rentalShare: total > 0 ? 100 * rental / total : undefined };
}
