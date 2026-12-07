import busanHousingMap from '../data/busanHousingMap.json';

export const aptRedevelopmentPlaces = [
  ...busanHousingMap.projects.map(({ id, name, latitude, longitude }) => ({ id, name, latitude, longitude })),
  // Representative road-address points for the three project areas published by Gwacheon City.
  // https://www.gccity.go.kr/dept/contents.do?mId=0303010000
  { id: 'gwacheon-5', name: '과천주공 5단지 재건축', latitude: 37.428296, longitude: 126.996537 },
  { id: 'gwacheon-89', name: '과천주공 8·9단지 재건축', latitude: 37.434013, longitude: 126.998445 },
  { id: 'gwacheon-10', name: '과천주공 10단지 재건축', latitude: 37.435339, longitude: 126.995195 },
];

export function aptProjectTimelineUrl(id: string) {
  return '/?view=redevelopment#/timeline/' + encodeURIComponent(id);
}
