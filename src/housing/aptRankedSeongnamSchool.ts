import { createHash } from 'node:crypto';
import { readAptLocationScore, scoreAptLocation, type AptLocationGrade } from './aptLocationScores';
import { seongnam2027SchoolNoticeUrl } from './aptCatalogSeongnam2027SchoolNotice';
import type { AptSchoolEnrollmentNotice } from './aptSchoolEnrollmentNotice';

type SchoolGeometry = readonly [schoolId:string, metres:number, campus:number, version:number, outlineHash:string, outlineSource?:'osm'];
const verified: Readonly<Record<string, SchoolGeometry>> = {
  'catalog-b459d74bbad049433d2758a8': ['B000003754',123.309,469279245,6,'332f355870f120e8479887992a7860991121824f50d419e72dfdbc532f9c58a8'],
  'catalog-64d083b9f93d4a4bf9ed690b': ['B000003754',106.108,469279245,6,'d822ec44fdc707dcac823f608e0c83f0c7466b09d627a000d6ce37c9a3e66d32'],
  'catalog-e15a6d39f857a8318bb46fae': ['B000003754',30.098,469279245,6,'f443b16d0ad8cc0d16a4c199120dd7182b284d31fb7d0d8f8a3fb9d5adf91095'],
  'catalog-aa59aef395c56404a4c6eb7c': ['B000003738',10.529,469094547,2,'69ec55e143d6232694fba4558114ca271ca40dfafb3287cb9e9defb88b5f1dfd','osm'],
  'catalog-76e820cfd14d0dc5a1a9d79e': ['B000003738',135.010,469094547,2,'48107b29c4f432a4d7c4e0a33ad66a34e079ae34db1c306902968da0ecffc5f3','osm'],
  'catalog-1e919067ebbcf599f1e6c236': ['B000003758',16.135,476459043,4,'66438eefaf7f84668a23c4d0f29f8f6495ed5855a508801b406938d060c3fd84','osm'],
  'catalog-7f81596b40234136a609a91a': ['B000003711',10.978,776091310,5,'de26663c4813685b8dc237c01a478291ebce7d5654c28312915a6ff58f6cb5ce'],
  'catalog-a366663a8276ef94d810ca74': ['B000003711',14.588,776091310,5,'bb39acd1c729a9fa874508fba6c5dcdc34368ed4b47f3567e0943dcf428cdcfe'],
  'catalog-e2ddd16e3b4100c1e81c079a': ['B000003711',143.822,776091310,5,'d1f186668a3c31fb401b99920c87f264e7c6e09f1246560a3eb6a2f98b1c7760'],
  'catalog-5bf75a94dc94fc8ea5adffc6': ['B000003747',261.907,468750123,4,'074d852c9826a72a1e8c91c4bdb8e3bbced7053e7f1b4746be31c72362212586'],
  'catalog-ed78c49d69c46d7835adb94c': ['B000003747',261.476,468750123,4,'3fb3b6102f95f025e4ccfcc9b5f51d137cecf20a6c19bb0a8c867b84c816d0fe'],
  'catalog-1038496135c545adcf57f729': ['B000003747',610.844,468750123,4,'bf205de5bcba4f476dfc7307406f4eb259654fd7fcb13d0e06311736cebdc75e'],
  'catalog-d59e00e7dd8baf43e995d59e': ['B000003749',216.719,1316366910,1,'9cb06dab99bc64bfb63f20f6e63ececbf3c9e7c9409b2424f6710eff52e785c3'],
  'catalog-464a0da1df25049941072417': ['B000003743',72.348,154830158,6,'ea956c63f0a850506677267df48c76a6fd6b86a1028fd00e6fc3bea8bc94a292'],
  'catalog-042492df51741fe6c0e7e863': ['B000003743',38.574,154830158,6,'9350e706a280add1e5dd5aa56388e272e9b8a0cc5b93e5df4eab88c7acda5a53'],
  'catalog-4f99483ac50b7beee7799446': ['B000003749',154.510,1316366910,1,'a545fd32125fa4e19052abed4d75b7c4480fcf082dbf95355f893adf80e5b565'],
  'catalog-eb90c76bb06d03403a07e642': ['B000003749',185.412,1316366910,1,'227c959c3476430e8bbca9d5dde8ff7b1be1eebea531155b2c347421d9cc8b1a','osm'],
  'catalog-ce233c5cd74b93996561fa71': ['B000003748',437.485,493934521,3,'11850aa840ff6498b60ec1a9af458e2d36961cecd3482cd0e607252887ae193a'],
  'catalog-363f79b7db6549153033b23d': ['B000003713',32.267,240822071,8,'c6141e5823eef4da081db8bb84d7df5d34e5ac80bea7b7ce52565c8b35dce2f2'],
  'catalog-3ef9ad13b11e28dc617bc8b5': ['B000003769',163.517,428082031,5,'c17b5e10cf0e337ffe8327c0a8dbb4d9725c70a7e1bb78695486a2c4e7105849'],
  'catalog-9ed99a8655b7f7606ad150c9': ['B000003746',51.289,457628925,5,'8653241c0e048085fe3e6389f7cf01cf01026d40af41283841c70eab7c99e3de'],
  'catalog-a8afbd8fbee1fee5b08a5e18': ['B000003746',563.810,457628925,5,'d01c478ddc64f3e22f9e266d7f85d4240f4f53b4e7b809340b74229321922976'],
  'catalog-e30fda3b1d3b4dc050eceb2f': ['B000003734',104.019,468303942,5,'aad922378c8bb23e18fa88b48193b061aa00107efb92e3c81dea9aff94ad01f7'],
  'catalog-f18b53877dc3747472872049': ['B000003743',46.437,154830158,6,'7c25690ef71f5b6d70918652dadd92fb090c8ff104f95f383ca814b3838e495e'],
};

/** A missing-only fallback: exact 2027 full-compound assignment plus two mapped
 * perimeters (EPSG:5186). Never treat their separation as a walk or crossing. */
export function aptRankedSeongnamSchool(existing: AptLocationGrade, id: string, notice: AptSchoolEnrollmentNotice | undefined,
  outline: unknown, outlineSource: string | undefined): AptLocationGrade {
  if (existing.source || existing.crossings !== undefined || readAptLocationScore(existing) !== null
    || !notice || notice.coverage !== 'whole-verified-compound' || notice.academicYear !== 2027
    || notice.noticeUrl !== seongnam2027SchoolNoticeUrl || !Object.hasOwn(verified,id)
    || !Array.isArray(outline) || !outline.length) return existing;
  const [schoolId, metres, campus, version, outlineHash, expectedSource = 'vworld'] = verified[id];
  if (outlineSource !== expectedSource || notice.school.id !== schoolId || createHash('sha256').update(JSON.stringify(outline)).digest('hex') !== outlineHash) return existing;
  return gradeAptSchoolExterior(notice.school.name, metres, campus, version);
}

export function gradeAptSchoolExterior(schoolName: string, metres: number, campus: number, version: number): AptLocationGrade {
  const boundary: AptLocationGrade = {
    grade:1, distanceBasis:'boundary', schoolDistanceMetres:metres,
    label:schoolName+' · 단지 경계→학교 경계 직선거리 '+Math.round(metres).toLocaleString('ko-KR')+'m · © OpenStreetMap contributors',
    source:'https://www.openstreetmap.org/way/'+campus+'/history/'+version,
    pending:'통학로 차도 횡단 횟수·차로 수 확인 필요',
    summary:'공식 배정 학교의 지도 경계까지의 직선거리입니다. 실제 통학로와 횡단 여부는 확인 전입니다.',
  };
  return scoreAptLocation([{grade:null},{grade:null},{grade:null},{grade:null},{grade:null},boundary],0,null)[5];
}
