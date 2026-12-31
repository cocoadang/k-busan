import type { CatalogBounds, CatalogBoundary } from '../../../src/housing/aptCatalogBoundaryTiles';

type Point = [number, number];
type Entry<T> = { row: T; point: Point };
type View = {
  bounds: CatalogBounds;
  width: number;
  height: number;
  zoom: number;
  selected?: string;
  showCatalog: boolean;
};

/** Keep marker instances and selection independent of the provider's pan / zoom events. */
export function createAptMapViewport<T extends { id: string }>(items: T[], hooks: {
  point(row: T): Point | undefined;
  samePin?(previous: T, current: T): boolean;
  mount(row: T, point: Point): void;
  mountCatalog(shape: CatalogBoundary): void;
  unmount(id: string): void;
  refresh(): void;
  load(bounds: CatalogBounds, onIncomplete: () => void): Promise<CatalogBoundary[]>;
}) {
  // Keep the full ID index even when the corresponding primary marker is off screen.
  let primary = new Map<string, Entry<T>>();
  let byLatitude: Entry<T>[] = [];
  const mounted = new Set<string>();
  const catalog = new Map<string, CatalogBoundary>();
  let revision = 0;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  function invalidate() {
    if (retryTimer !== undefined) clearTimeout(retryTimer);
    retryTimer = undefined;
    return ++revision;
  }
  let previousView = '';
  let directory: T[] | undefined;

  // Directory snapshots arrive independently of camera movement. Reuse immutable
  // rows and their computed interior points, even when a second feed arrives late.
  function replaceItems(rows: T[]) {
    if (directory === rows) return;
    const next = new Map<string, Entry<T>>();
    for (const row of rows) {
      const entry = primary.get(row.id);
      if (entry?.row === row) {
        next.set(row.id, entry);
        continue;
      }
      const point = hooks.point(row);
      if (point?.every(Number.isFinite)) next.set(row.id, { row, point });
    }
    invalidate();
    previousView = '';
    for (const id of mounted) {
      const before = primary.get(id)!;
      const after = next.get(id);
      if (after === before || (after && after.point[0] === before.point[0] && after.point[1] === before.point[1]
          && hooks.samePin?.(before.row, after.row))) continue;
      hooks.unmount(id);
      mounted.delete(id);
    }
    // A tile may have drawn this ID before its primary record became available.
    for (const id of catalog.keys()) {
      if (!next.has(id)) continue;
      hooks.unmount(id);
      catalog.delete(id);
    }
    primary = next;
    byLatitude = Array.from(primary.values()).sort((a,b) => a.point[0] - b.point[0]);
    directory = rows;
  }
  replaceItems(items);

  function update({ bounds, width, height, zoom, selected, showCatalog }: View) {
    const key = [width, height, zoom, selected, showCatalog, ...bounds].join('|');
    if (key === previousView) return;
    previousView = key;
    const current = invalidate();
    const [south, west, north, east] = bounds;
    // A small fringe avoids flashes and marker churn on short pans.
    const dy = (north - south) * 0.08;
    const dx = (east - west) * 0.08;
    let low = 0, high = byLatitude.length;
    while (low < high) {
      const mid = (low + high) >>> 1;
      if (byLatitude[mid].point[0] < south - dy) low = mid + 1;
      else high = mid;
    }
    const next = new Set<string>();
    if (selected && primary.has(selected)) next.add(selected);
    // At regional zoom levels, retain one clickable dot per overlapping 8px cell.
    // Use a fixed geographic origin so the winning dot does not change on every pan.
    const compact = !showCatalog && width > 0 && height > 0 && dx > 0 && dy > 0;
    const cellY = Number(((north - south) * 8 / height).toPrecision(2));
    const cellX = Number(((east - west) * 8 / width).toPrecision(2));
    const cells = new Set<string>();
    const cellKey = (lat: number, lng: number) => Math.floor(lat / cellY) + ':' + Math.floor(lng / cellX);
    const chosen = selected && primary.get(selected);
    if (compact && chosen) cells.add(cellKey(...chosen.point));
    for (let i = low; i < byLatitude.length; i++) {
      const { row, point: [lat, lng] } = byLatitude[i];
      if (lat > north + dy) break;
      if (lng < west - dx || lng > east + dx) continue;
      if (compact) {
        const cell = cellKey(lat,lng);
        if (cells.has(cell)) continue;
        cells.add(cell);
      }
      next.add(row.id);
    }
    for (const id of mounted) {
      if (next.has(id)) continue;
      hooks.unmount(id);
      mounted.delete(id);
    }
    for (const id of next) {
      if (mounted.has(id)) continue;
      const entry = primary.get(id)!;
      hooks.mount(entry.row, entry.point);
      mounted.add(id);
    }
    for (const [id, shape] of catalog) {
      const [s,w,n,e] = shape[3];
      if (selected === id || (showCatalog && s <= north && n >= south && w <= east && e >= west)) continue;
      hooks.unmount(id);
      catalog.delete(id);
    }
    hooks.refresh();
    if (!showCatalog) return;

    // Catalog tile data is shared with outline lookups. Ignore late responses
    // locally instead of aborting requests that the detail view may still need.
    async function loadVisible(attempt: number) {
      let incomplete = false;
      let rows: CatalogBoundary[];
      try {
        rows = await hooks.load(bounds, () => { incomplete = true; });
      } catch {
        incomplete = true;
        rows = [];
      }
      if (current !== revision) return;
      if (incomplete) {
        const delay = [500, 1500, 4000][attempt];
        if (delay === undefined) previousView = '';
        else retryTimer = setTimeout(() => {
          if (current === revision) void loadVisible(attempt + 1);
        }, delay);
      }
      const wanted = new Set<string>();
      let added = false;
      for (const shape of rows) {
        const id = shape[0];
        if (primary.has(id)) continue;
        wanted.add(id);
        const existing = catalog.get(id);
        if (existing) {
          // A missing outline layer must not replace a polygon with a bare point.
          if (incomplete && existing[4].length && !shape[4].length) continue;
          // A verified point may be upgraded to a boundary on a later tile.
          if (existing[1] === shape[1] && existing[2][0] === shape[2][0] && existing[2][1] === shape[2][1]
            && (existing[4] === shape[4] || (!existing[4].length && !shape[4].length))
            && existing[5] === shape[5] && existing[6] === shape[6]) continue;
          hooks.unmount(id);
        }
        hooks.mountCatalog(shape);
        catalog.set(id, shape);
        added = true;
      }
      if (!incomplete) for (const id of catalog.keys()) {
        if (selected === id || wanted.has(id)) continue;
        hooks.unmount(id);
        catalog.delete(id);
      }
      if (added) hooks.refresh();
    }
    void loadVisible(0);
  }

  function dispose() {
    invalidate();
    for (const id of mounted) hooks.unmount(id);
    for (const id of catalog.keys()) hooks.unmount(id);
    mounted.clear();
    catalog.clear();
  }
  return { replaceItems, update, dispose };
}

/** Exact label overlap test with a bounded neighborhood instead of all earlier labels. */
export function aptLivingLabelGrid() {
  type Pixel = { x: number; y: number };
  const occupied = new Map<number, Pixel[]>();
  const key = (x:number,y:number) => x * 1e6 + y;
  function place(point: Pixel, force = false) {
    const x = Math.floor(point.x / 62), y = Math.floor(point.y / 36);
    if (!force) {
      for (let i = x - 1; i <= x + 1; ++i) {
        for (let j = y - 1; j <= y + 1; ++j) {
          if (occupied.get(key(i,j))?.some(p => Math.abs(p.x - point.x) < 62 && Math.abs(p.y - point.y) < 36)) return false;
        }
      }
    }
    const bucket = key(x,y);
    const cells = occupied.get(bucket);
    if (cells) cells.push(point);
    else occupied.set(bucket, [point]);
    return true;
  }
  return { place };
}
