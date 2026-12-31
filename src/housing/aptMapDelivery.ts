import { aptMapLabelPoint, type AptMapDisplay } from './aptMapDisplay';

export type AptMapPin = {
  id: string;
  name: string;
  coordinates?: [number, number];
  labelPoint?: [number, number];
  details?: { rentalShare: number };
};

type MapRow = AptMapDisplay & {
  id: string;
  name: string;
  coordinates?: readonly number[] | null;
  catalogTile?: boolean;
  details?: { rentalShare?: number | null };
};

// A tile supplies its own pins. Keep every row available to deep links, including
// tiles and rows awaiting a coordinate correction. A label is never a site boundary.
export function indexMapRows<T extends MapRow>(directory: T[]) {
  const byId = new Map(directory.map(row => [row.id, row]));
  let pins: AptMapPin[] | undefined;
  return {
    directory,
    detail: (id: unknown) => typeof id === 'string' ? byId.get(id) ?? null : null,
    pins: () => pins ??= directory.filter(row => !row.catalogTile).map(row => {
      const pin: AptMapPin = { id: row.id, name: row.name };
      if (row.coordinates?.length === 2) pin.coordinates = [row.coordinates[0],row.coordinates[1]];
      const label = aptMapLabelPoint(row);
      if (label) pin.labelPoint = label;
      if (row.details?.rentalShare === 100) pin.details = { rentalShare: 100 };
      return pin;
    }),
  };
}
