# Apt 검색 운영 점검

등록 범위는 서울과 경기도의 1,000세대 이상 아파트다. 기존 Apt 운영 목록은 Firestore에 유지한다. 경기도 신규 단지는 [2026-09-09 K-apt 공개자료 재게시본](https://apt.hilite.co.kr/region/경기도/)의 단지코드로 합치고, 기존 코드가 있으면 Firestore 자료를 우선한다. 신규 지역의 국토부 거래 수집은 합쳐진 목록의 시·군·구 코드를 사용한다. 전부 임대 공급 단지는 등록 수에 포함되며, 매매 검색과 지도 주거 단지 표시는 제외한다. 등록 단지 수와 실제 매매 검색 건수는 수집된 거래 자료와 검색 조건에 따라 다르다.

검색 결과는 단지별 신고 거래가와 브랜드·역세권·대단지·신축·평지·초등학교 점수로 표시한다. 점수를 산정할 근거가 없는 항목은 미확인으로 표시한다. 이달과 직전 3개월의 전용 40~60㎡ 신고 거래를 검색한다. 직전 3개월 중 수집 자료를 확보하지 못한 달이 있으면 이전에 확보한 달까지 검색에 포함한다. 면적별 최신 거래 중 예산 범위에서 가장 높은 거래를 단지당 한 건 표시한다.

이 기간에 전용 40~60㎡ 유효 거래가 없는 단지는 Apt DB의 이전 기록 중 가장 최근 유효 거래 한 건에 예산을 적용한다. 이전 거래로 검색된 카드에는 계약일을 표시한다. 검색 API는 이 거래를 단지별 `fallbackPrices`로 제공하며, 이전 저장 자료를 최대 30분 동안 재사용한다.

## 6각형 점수

검색과 지도·시세는 각 지표를 0~10점으로 표시하고 검색 순위에도 같은 점수를 사용한다. `grades[].score`는 표시·정렬용 점수이며 `grades[].grade`는 저장된 5단계 등급이다. [산정 코드](../src/housing/aptLocationScores.ts)

| 지표 | 점수 산정 |
| --- | --- |
| 브랜드 | 시공능력평가 순위 기준. 10~1점 상한은 1·3·5·10·15·20·30·50·75·100위. 순위 미확인 기본점수는 1점. |
| 역세권 | 가장 가까운 역 출입구까지의 거리 기준. 도로 횡단 횟수는 점수에 반영하지 않는다. 10~1점 상한은 150·225·300·400·500·625·750·875·1,000·1,250m. |
| 대단지 | 세대수 기준. 1~10점 하한은 300·500·750·1,000·1,250·1,500·1,750·2,000·2,500·3,000세대. |
| 신축 | 사용승인 연도 기준. 10~1점 상한은 2·4·6·8·10·13·16·20·25·30년. |
| 평지 | 추정 고저차 기준. 10~1점 상한은 2.5·5·7.5·10·15·20·25·30·35·45m. |
| 초등학교 | 배정 초등학교와 단지가 붙어 있고 교문까지 차도를 건너지 않는 보행 연결을 확인하면 10점. 그 외에는 통학 거리 기준. 10~1점 상한은 100·150·200·275·350·425·500·625·750·1,000m. 차도 횡단 조건에 따라 상한을 낮추며 횡단 미확인은 최대 8점. 등록 출입구 사이 보행거리 200m 이내에 차도 횡단 1회가 확인되면 9점. 인접·무횡단이며 350m 이하면 9점 이상. |

경기도 단지의 좌표는 [아파트단지 기준정보](https://geomarket.kr/user/dataset/view.do?data_sn=25)와 공개 지도에서 확인했다. 역세권은 [국가철도공단 역사 위치](https://data.kric.go.kr/rips/M_01_01/detail.do?id=32)와 OpenStreetMap의 운영 철도역·출구를 대조해 단지에서 가장 가까운 역 출입구까지의 공개 보행망 최단거리로 계산한다. 역명이 등록된 출구는 역명이나 역의 정류장 관계로 연결하며 출구 번호가 있는 경우 거리에 함께 표기한다. 초등학교는 [공식 통학구역, 학교 위치, 학교·학구도 연계정보](https://schoolzone.emac.kr/publicData/publicDataList.do)를 학교 ID로 연결하고, 지도에 등록된 정문·후문과 연결 보행로를 비교한다. 두 개 이상의 통학구역이 적용되면 후보 학교별 경로를 비교해 가장 높은 점수를 쓴다. 배정을 확인할 수 없을 때 사용한 인근 국공립학교는 배정 미확인으로 표시한다. 공개 보행망을 연결하지 못한 단지는 보유한 거리 자료를 사용한다. 출입구나 경계가 빠져 기준점에서 연결했을 때는 추정으로 표시한다.

고덕 그라시움은 서울고덕초(학교 경계 쪽 보행로 약 66m)와 서울강덕초(정문 쪽 약 359m) 중 높은 8점을 적용한다. 신금호파크자이는 배정 학교인 서울금호초 정문 쪽 보행로 약 146m로 8점을 적용한다. 과천위버필드는 221동 쪽 단지 경계 인근 보행로부터 우체국사거리에서 별양로를 한 번 건너 문원초 정문에 이르는 약 197m 경로로 9점을 적용한다. 정문 위치는 [과천시 안전비상벨 좌표](https://feb.purpleo.co.kr/view/47472)를 사용했다. 고저차는 Copernicus GLO-30과 공개 건물 윤곽으로 추정했다.

정량 근거 없이 분류만 저장된 지표는 해당 등급에 대응하는 점수를 사용한다. 등급도 없는 지표는 미확인으로 표시한다.

검색 순위 가중치는 검색에 적용되는 회사 위치 수에 따라 정한다. 도보·버스·지하철·혼합 경로의 편도 총 소요시간을 공통 기준으로 사용한다. 기본점수는 5분 이내 100점, 65분 10점, 90분 이상 1점이며 그 사이는 선형으로 감소한다. 도보는 탑승 감점이 없고 첫 탑승과 환승 후 탑승마다 지하철은 10점, 버스는 20점을 차감한다. 혼합 경로는 탑승하는 교통수단별로 합산한다. 확인된 경로는 최저 1점, 경로 미확인은 0점이며 회사 두 곳의 통근 점수는 같은 비중으로 평균한다.

| 회사 위치 | 매매가 | 6각형 | 통근시간 |
| --- | ---: | ---: | ---: |
| 2곳 | 40% | 30% | 30% |
| 1곳 | 25% | 15% | 60% |
| 없음 | 75% | 25% | 0% |

## 검색 오류 확인

회사 위치에 도로명과 건물번호를 붙여 입력하면 검색 전에 띄어쓰기를 보정한다. 건물번호가 있는 검색은 도로명과 번호가 모두 일치하는 후보만 반환한다. 번호가 있는 주소와 회사명은 카카오 주소·장소를 먼저 조회하고, 결과를 얻지 못하면 Photon으로 조회한다.

1. `GET /api/apt/search`의 `source`가 `APT_FIRESTORE`인지 확인하고 `revision`, `months`, `confirmedDistrictMonths`를 기록한다.
2. 503이면 Cloud Run의 Firestore 접근과 `apt-data`의 `apt_search_v1/active`를 확인한다.
3. 국토교통부 갱신 실패는 Cloud Run의 `[apt] official trade refresh failed` 로그를 확인한다. 수집 완료 달은 수집본을 읽고, 다른 달은 보유한 공개 파일 자료를 표시한다.
4. 기존 실거래 이력 URL은 Apt DB에서 저장된 자료의 범위를 표시한다. 기존 예산 추천과 단지 목록 API는 410에서 새 검색 API 경로를 안내한다.

국토부 CSV를 `apt_market_history_v1`에 갱신한 뒤 `node --import tsx scripts/apt_publish_market_search.ts`로 검색용 월별 자료를 갱신한다. 검색 API의 `snapshotMonths`를 확인한다. 매물 호가는 검증된 원문이 있는 경우에 별도로 표시한다.

## 지도·시세 실거래 통합 이관

이관 도구의 기본 실행은 **오프라인 검산만** 하며 Firestore 인증과 쓰기를 하지 않는다.

1. `node --import tsx scripts/apt_import_unified_market.ts`로 국토부 일반 매매 확정본(카탈로그 114개, 인덕원더퍼스트, 소새울역중흥S클래스와 광명하안주공6단지)을 검산한다.
2. 권한이 있는 Cloud Shell 또는 승인된 운영 실행 환경에서 `node --import tsx scripts/apt_import_unified_market.ts --preview-db`를 실행해 기존 거래·해제와 비교한다. 대상은 `apt-data`다. 출력의 프로젝트, 건수, 최대 문서 크기, 계획 SHA-256을 검토한다. DB 내용은 변경되지 않는다.
3. 승인된 계획만 `node --import tsx scripts/apt_import_unified_market.ts --apply=<planSha256>`로 반영한다. 계획이 달라지면 멈추며 다시 검산한다. 단지 별 이력에서 기존 매물 호가·기타 필드는 변경하지 않고, 월별 기존 자료·수집 보고서에서 해당 단지의 정상 거래와 해제 키를 합친다. 같은 계약일/전용면적/금액/층 조합은 한 번만 넣는다. 동일 키에 해제가 있으면 보수적으로 제외하고 해제 키를 남긴다.
4. 단지별 저장본(`apt_market_history_v1/{canonicalId}`)과 월별 조회 인덱스(`apt_market_snapshot_month_v1/catalog-v1_YYYYMM`)가 모두 다시 읽어 일치할 때만 `apt_search_v1/catalog_market_index`에 READY를 기록한다. 기존 월별 문서(`YYYYMM`)는 이 도구가 덮어쓰지 않는다. 지도는 공식 단지코드 또는 기존 카탈로그 코드 한 개를 사용하며, 별칭은 같은 이력을 조회하는 데만 쓴다. 이관이 끝난 뒤에도 원본 자료 및 기존 이력 문서는 삭제하지 않는다.

5. 별도 후보 리비전에서만 `APT_UNIFIED_MARKET_CATALOG=true`를 먼저 켠다. 지도 단지 목록·거래 이력·가격 핀과 급지 상세 링크를 확인한 뒤에만 운영 리비전에 켠다. 이상이 있으면 이전 리비전 또는 설정값을 유지한다. 급지 계산에 직접 쓰는 분양권·입주권 보완 집계는 이 일반 매매 이관 범위에 포함하지 않는다.

오프라인 검산 수는 이전 DB와 합치기 전의 원본 수다. DB 미포함 단지나 미검증 거래는 별도 공식 원본으로 확인해야 하며, 이 도구는 외부 조회나 실시간 수집을 수행하지 않는다.

## 서울·경기 전체 거리 재산정

검색·지도 API는 `src/housing/aptShortestWalks.json`과 `src/housing/aptReviewedSchoolRoutes.json`을 운영 단지 목록에 적용한다. 개별 검증 결과는 검토된 통학로 자료에 넣는다. 전체 거리 갱신에는 아래의 두 명령을 사용한다.

| 스크립트 | 용도 |
| --- | --- |
| `build_apt_shortest_walks.py` | 서울·경기 운영 단지의 역·학교 거리 일괄 산정 |
| `complete_apt_walks.py` | 누락 경로와 짧은 1회 횡단 후보 산정 |
| `build_apt_walks.py` | 공간자료 기반 단지 경계·동별 경로 산정 및 공유 보행망 모듈 |
| `apt_building_walks.py`, `apt_complex_walks.py` | 보행망과 단지 경계 계산에 쓰는 라이브러리 |

생성한 경로와 후보 파일은 `artifacts/`에 둘 수 있다. 검증을 마친 거리와 근거만 운영 자료에 반영한다.

운영 단지 목록과 [최신 OpenStreetMap PBF](https://download.geofabrik.de/asia/south-korea.html)를 사용한다. 학교 통학구역 SHP, 학교 위치 CSV, 학교·학구도 연계정보 CSV는 학구도안내서비스에서 제공하는 ZIP 파일을 사용한다. 도시철도 역사 XLSX는 [국가철도공단 역사 위치](https://data.kric.go.kr/rips/M_01_01/detail.do?id=32)에서 내려받는다.

```sh
python ops/build_apt_shortest_walks.py --directory directory.json --schools schools.zip --zones zones.zip --links school-zone-links.zip --rail rail.xlsx --as-of YYYY-MM-DD --output walks.json korea.pbf
```

누락 거리 및 한 번 횡단하는 통학로를 추가 검토할 때는 같은 원본에 대해 다음 명령을 사용한다.

```sh
python ops/complete_apt_walks.py --directory directory.json --schools schools.zip --zones zones.zip --links school-zone-links.zip --rail rail.xlsx --output updates.json --candidates pending.json korea.pbf
```

`updates.json`은 단지별 추가 측정 결과이다. `pending.json`은 공개망에서 경로가 연결되지 않아 별도 조회가 필요한 좌표 목록이다.

학교 출입구 및 역 출구 좌표가 보행로의 절점과 일치하지 않으면 짧은 연결 구간을 추정해 인접한 보행로에 붙인다. 차도 횡단 여부와 단지 출입구 개방 여부는 별도 확인 대상이다. 출입구나 보행망을 확보하지 못한 단지는 거리 근거를 구분해 표시한다.

## 학교 인접 단지 점검

2026년 12월 6일 운영 목록 1,332곳의 배정 학교와 OpenStreetMap 단지·학교 경계, 보행로, 차량 통행로를 대조했다. 경계가 맞닿거나 지도 오차와 짧은 연결 통로를 포함해 25m 이내인 곳에서 같은 높이의 차도를 건너지 않는 보행 경로를 검사했다. 학교와 단지가 지도상 같은 좌표에 겹치는 경우, 두 부지 안의 보행로가 실제로 연결된 지점만 인정했다. 지도에 연결이 끊겨 있는 일부 단지는 공개 현장 자료로 보완했다. 추정 거리는 확인된 연결 경로가 있는 경우에만 그 경로의 거리로 표기한다.

공개 지도에서 연결된 보행로를 확인한 곳은 8곳이며, 현장 자료로 4곳을 추가했다. 기준에 맞는 통학로를 확인한 12곳을 `aptReviewedSchoolRoutes.json`에 기록했다. 배정 학교 또는 경계·보행로가 미확인된 단지는 자료 확보 후 다시 확인한다. [점검 실행 및 단지별 결과](https://github.com/cocoadang/k-busan/actions/runs/47645163715).

## 배포 확인

`main`에 변경이 반영되면 [GitHub Actions](../.github/workflows/deploy.yml)가 빌드와 테스트를 실행하고 Cloud Run 후보 리비전을 생성한다. 후보의 상태, 화면 번들, 검색 API, 저장된 거래 이력과 평면도를 확인한 뒤 운영 트래픽을 전환한다. 일시적인 503은 재시도하며, 후보 검증에 실패하면 현재 운영 리비전이 계속 요청을 처리한다. 전환 후 운영 주소 검증에 실패하면 직전 리비전으로 복구한다. 수동 재실행은 Actions의 `Run workflow`에서 `main`을 선택한다.

운영 화면에서는 예산 검색을 제출해 결과에 매매가와 6각형이 표시되거나 조건에 맞는 거래가 없다는 안내가 나오는지 확인한다.

## 공간자료로 6각형 보강

`ops/build_apt_terrain.py`와 `ops/build_apt_walks.py`는 K-apt 단지 목록을 동일한 날짜의 [OpenStreetMap 국내 추출본](https://download.geofabrik.de/asia/south-korea.html)과 대조한다. Python 환경에 osmium, shapely, pyproj, rasterio, numpy, scipy, pyshp가 필요하다. 지형 분석에는 수도권을 덮는 [Copernicus GLO-30 공개 타일](https://registry.opendata.aws/copernicus-dem/), 학교 분석에는 [공식 초등학교 통학구역 ZIP](https://www.data.go.kr/data/15159265/fileData.do)을 사용한다.

```sh
python ops/build_apt_terrain.py catalog.json korea.pbf terrain.json dem-126.tif dem-127.tif
python ops/build_apt_walks.py catalog.json korea.pbf schoolzones.zip outlines.json --complex-routes --outlines-only
python ops/build_apt_walks.py catalog.json korea.pbf schoolzones.zip walks.json --complex-routes --use-outlines outlines.json
node --import tsx scripts/apt_apply_spatial_evidence.ts terrain.json walks.json --dry-run --complex-routes
node --import tsx scripts/apt_apply_spatial_evidence.ts terrain.json walks.json --apply --complex-routes
```

- 같은 단지의 분리된 경계를 지도에 함께 표시한다. 단지 경계를 보행로가 통과하는 지점과 등록 출입구에서 배정 학교와 지하철까지 각각 가장 짧은 경로를 산정한다. 출입구가 추정이면 보행망 추정으로 표시한다.
- 평지는 건물 근처를 제외한 주변 표면고도의 10–90백분위 차이로 추정한다. GLO-30은 표면고도라 시설과 수목이 영향을 줄 수 있다.
- 통학구역이 단지 전체 경계와 충분히 일치하면 학교를 표시한다. 차도 횡단 근거는 별도로 확보해야 한다.
- 길음동부센트레빌·힐스테이트메디알레·미사강변13단지·신정양천의 누락 경로는 2026-12-04 OpenStreetMap 보행망과 [Valhalla](https://valhalla.openstreetmap.de/) 보행 경로로 보강했다. 길음은 단지 기준점에서 미아사거리역 4번 출구와 서울미아초 정문까지의 경로다. 힐스테이트메디알레는 남측 역말로8길의 단지 경계 인근 도로를 출발점으로 사용했다. 미사강변13단지와 신정양천은 각 단지 기준점에서 배정 학교의 지도 기준점으로 경로를 조회했다. 네 학교 점수에는 기존 횡단 미확인 기준을 적용했다.
- © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL. Copernicus DEM 2021 공개 자료를 사용한다.

## 검증 결과 보관

문서 벤치마크 요약 스크립트는 `artifacts/benchmarks/`에 결과를 기록한다. 재현을 위한 기존 입력과 운영 검증 기록은 `docs/validation/`에 보관한다. `ops/data/molit-sales-20261128.json`은 과거 수집본이며 운영 검색은 Apt Firestore 자료를 읽는다.
