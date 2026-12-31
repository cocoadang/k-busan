import type { AptMapPin } from './aptMapDelivery';

// Only project build-owned fields. Grades depend on the current date and remain
// on the live detail endpoint. Firestore-backed primary pins never go here.
export function readMarketPins(bytes: Buffer) {
  const snapshot = JSON.parse(bytes.toString('utf8')) as {directory: AptMapPin[]};
  const ids = new Set(snapshot.directory.map(row => row.id));
  if (!ids.size || ids.size !== snapshot.directory.length || snapshot.directory.some(row =>
    !row.id || !row.name || !row.coordinates?.every(Number.isFinite) ||
    Object.keys(row).some(k => !['id','name','coordinates','labelPoint','details'].includes(k)))) {
    throw Error('APT_PIN_SNAPSHOT_INVALID');
  }
  return { bytes, ids };
}
