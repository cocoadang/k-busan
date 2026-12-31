export function usablePoint<T extends { coordinates?: [number, number] }>(complex: T): complex is T & { coordinates: [number, number] } {
  const point = complex.coordinates;
  return Array.isArray(point) && point.length === 2 && point.every(Number.isFinite)
    && point[0] >= 33 && point[0] <= 39 && point[1] >= 124 && point[1] <= 132;
}
