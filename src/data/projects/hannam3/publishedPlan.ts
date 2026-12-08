// 서울시 2026-11-26 보도자료 p.2, p.7. 면적군 합계를 원문 5,970세대와 대조했다.
// 색상은 p.7 범례를 화면에서 읽기 쉽게 옮긴 것으로, 개별 주동 배정을 뜻하지 않는다.
export const hannam3PublishedPlan = {
  date: '2026.11.26',
  total: 5970,
  rental: 1020,
  buildingCount: 123,
  blocks: ['1-1BL', '1-2BL', '1-3BL', '1-4BL', '2-1BL', '2-2BL', '3BL', '4BL', '5BL', '6BL', '7-1BL', '7-2BL', '8BL'],
  sourceUrl: 'https://seoulboard.seoul.go.kr/comm/getFile?bbsNo=158&fileNo=2&fileTy=ATTACH&srvcId=BBSTY1&upperNo=471107#page=7',
  sizes: [
    [39, 450, '#008af8'], [46, 444, '#0adce3'], [51, 125, '#c7f7b2'],
    [54, 131, '#ffe16e'], [57, 297, '#ed8400'], [59, 1480, '#f7fa82'],
    [74, 121, '#02de62'], [84, 1389, '#7dc2fa'], [95, 70, '#f900b5'],
    [101, 99, '#7775e1'], [118, 833, '#bb83f9'], [132, 274, '#f981e1'],
    [141, 15, '#cc5abf'], [151, 221, '#ff004f'], [180, 9, '#cdcdcd'], [230, 12, '#eeeeee'],
  ] as const,
};
