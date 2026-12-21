# Apt 생활권 흐름

The `흐름` tab (`/?view=flow`) is an independent comparison, not a reconstruction of a published historical tier table. It neither remaps current living-area membership nor changes the existing `급지` tab.

Original v1: 7 rolling six-calendar-month windows from January 2025 to November 2026, 104 current living areas, 81 with common verified cohorts. Each cohort is fixed across all seven windows; only already selected ordinary-sale representatives with at least one qualifying trade in every window enter. A multi-complex living area requires at least two comparable representatives. A single-complex living area may use its one representative. Missing cohorts are not rated or interpolated. Each observation is the registered peak price per m² for each eligible complex (59 m² and above, brokerage only, excluding cancelled, direct and rights reports), averaged with whole-complex household weights. The current month-relative score is normalized to that same historical window's 압구정 price, not to the current published tier. Tied rounded prices share ranks.

## Build input files

Use `python ops/build_apt_tier_flow.py --input <folder> --out public/apt-tier-flow-v1.json --audit <evidence.json>`. Preserve the original input snapshots and check their dated provenance. The subsequent reviewed Jeongja selection removes Park River; the remaining fixed ordinary-sale cohort is too small, so that release compares 80 and lists Jeongja as insufficient. Only the compact output with aggregated prices and counts is served.

* `tiers.json`: reviewed `/api/apt/living-prices` snapshot; `directory.json`: verified `/api/apt/directory` identity snapshot.
* `kapt-stock.csv`: reconciled K-apt/public register stock with authoritative legal lots; `reb.csv`: [한국부동산원 공식 단지 ID 자료](https://www.data.go.kr/data/15106861/fileData.do). The optional `evidence-*/{A,catalog}-evidence.json` and `live-ties.json` contain existing independently verified group links or exact dated tuples for corroboration, not independent price inputs. Use the same deployed reviewed market records under `src/housing/apt-map-outlines`.
* `seoul-linked.csv`: [서울시 OA-21275](https://data.seoul.go.kr/dataList/OA-21275/S/1/datasetView.do) official linked MOLIT data; use 2025-01-01–2025-11-30 from the 2026-12-09 export (`279de96a6e6d7fa2a9dfb3244abb92792d7c2f47bf4b42e8d83103752b5233b3`).
* [국토부 원본](https://rt.molit.go.kr/pt/xls/xls.do) ordinary apartment sales: `seoul-molit.csv` 2025-12-01–2026-11-30 (`7984886fb1c97082786f59ac407ddb28cfbaef75bd207ef5c0460a4fa26c7d41`); `gyeonggi-molit-1.csv` and `gyeonggi-molit-2.csv` are two non-overlapping annual exports covering 2024-12-08–2026-12-07 combined, clipped to 2025-01-01–2026-11-30 (`b6f40729cf4e56e79ad020668d073cb621329a48ef1c1f3e362ddaf15c7a2e10`, `8a593b0e1db0f4a22e03e7a9769bd4410f29eafa6951ec224f3ef4fc4d831a0a`).
* 압구정신현대 A13511004 grouping: [서울시 공동주택관리](https://openapt.seoul.go.kr/openApt/index.do?aptCode=A13511004), [서울시 고시 제2025-136호](https://urban.seoul.go.kr/view/html/PMNU4030100001?noticeCode=11000NTC202504070006), explicit MOLIT 426/433/434 records at 압구정로 151. Use these 9/11/12 phase keys once within the same verified management entity; do not apply this rule to unrelated market phases.

Before refreshing, confirm each month has valid official data, current cohorts and the anchor still pass exact checks, and drop non-comparable series. The tab uses dates and displays observed transaction coverage, not a hypothetical real-time valuation.

## V2: historical map and timeline

V2 retains the same common ordinary-sale cohorts (80 latest after the Jeongja correction). The draggable timeline adds 12 Seoul-only windows ending June 2022 through March 2025 using the verified citywide [서울부동산정보광장](https://land.seoul.go.kr/land/rtms/transactionInfo.do) transaction exports, with the same six-calendar-month filters and frozen cohorts. If a constituent has no qualified trade, that observation is null. Left-hand windows are explicitly marked Seoul-only; no fabricated pre-window Gyeonggi values or rank deltas across a changed comparison set. Map colors are fixed absolute ㎡ price bands and gray denotes missing; pins represent published living-area anchors, not invented boundaries. V1 remains intact for clients still on the earlier JavaScript.

## V3: dynamic representatives, relative indices only

Each period re-selects up to five eligible complexes per living area by the maximum registered sale price per exclusive square metre in the six complete calendar months. Minima: 400 households and 59 m² exclusive area; one qualifying complex is sufficient. Eligible complexes follow the verified present living-area definitions, explicit inclusions/exclusions and identity evidence; these are not reconstructed former geographic boundaries. Weight selected observations by total households. Divide by the same period's household-weighted 압구정 observation (100); no absolute prices are published in the V3 payload or chart. No interpolation is applied. Rights and known direct/cancelled transactions are excluded; 서울 contract windows through October 2021 can include transactions whose method was not disclosed. Gyeonggi is available from the six-month window ending June 2025.

Build current identity membership with `npx tsx ops/apt_flow_membership.ts`, then `python ops/build_apt_dynamic_flow.py --help`. Provide original 서울부동산정보광장 ordinary-sale exports, named `seoul-era-*.csv` (2006–2025), and the exact MOLIT exports named above under `*-molit*.csv` for overlapping recent months. Retain verified K-apt/REB stock, aliases, legal lots, and matching evidence; keep raw data and audit out of the public asset. Earlier versions remain available to users with earlier JavaScript already loaded.

The later Suji preference excludes Dongcheon Central Xi from comparisons. Sujipark Prugio uses the current exact 1223 parcel, verified by the official Yongin registry and the MOLIT road name/address; the separate K-apt legacy parcel is not a synthetic join. The live tier keeps the other four comparisons; Flow still ranks all eligible actual trades for each period rather than freezing the replacement cohort.

## V4: metropolitan history and added catchments

The data package keeps the source-reported contract month. Use original nationwide MOLIT ordinary-sale matched CSV annual exports (gyeonggi-molit-YYYY.csv, incheon-molit-YYYY.csv). Put each new annual file in the input directory with an entry in molit-coverage.json (official URL, region 서울/경기/인천, start/end corresponding to the form query, total raw records, SHA-256). Provinces become comparable only when all six underlying calendar months have verified province-wide coverage; there is no fill from published aggregate indices. Seoul retains the city export and earlier national source split. Sources before the published brokerage/direct flag may include type-undisclosed trades; rights, cancelled and identifiable direct trades are excluded. Current population and living catchments apply consistently to actual sales in every window; historical legal-dong/parcel + name + year remain the identity checks. Administrative boundaries changed in [Incheon in July 2026](https://www.incheon.go.kr/IC01070101), and counts may be published with current labels on older contracts.

Provide expanded-zones.json with areas (permanently scoped verified complex center or official station anchor, 1.1–1.65 km catchment) and independently verified new complex points. Keep the established area allocation ahead of new scopes. Then, within the allowed subregion, assign each proven complex once to its nearest new anchor; publish a new living area only if there is valid stock and at least one observed historical price. These are product living areas, not administrative-zone polygons. Pin is median of the latest comparable period's representatives. New Incheon complex locations need official REB household count + registered year/road/legal lot and a coordinate corroboration (e.g. exact-identity site outline, official address point); compounds that cannot be matched stay unranked. Previous V3 is unchanged for stale sessions.

The current tier map reviews unassigned apartment groups around stations separately. Each reviewed station specifies a local catchment and requires at least two eligible ordinary-sale representatives. The current comparison rules still cap each group at five and require every pair to be within 2 km. Registered tiers take priority when their catchments overlap. The station review file records the exact location, registration evidence and observed contracts used where canonical coverage is incomplete.

## V5: earliest observed months and verified missing identity fixes

The monthly January–May 2006 labels use the available accumulation since January, clearly marked as 1–5 month reference observations. If no eligible contemporaneous benchmark sale is observed, earliest windows retain source coverage and selected trade counts but no relative scores. The chart does not draw a comparison line across different sample-window lengths. Absolute change/rank deltas still use the first comparable full six-month window, June 2006. The [official publication scope](https://rt.molit.go.kr/pt/info/info.do) starts in January 2006; incomplete municipal 2004–2005 designated-area programs and pre-2006 sampled price indices must not be treated as comparable individual transactions.

Optional gap-exact-links.json allows naming older/new transaction codes per verified stock identity by legal lot, sale register name, year and expected road. Group variants only when evidence shows the same physical, independently registered sale entity; separated trade phases retain distinct IDs and household weights. If a user-curated umbrella area is restricted to one older management code, use the verified phase's inheritSelector just for eligibility, never for merging transactions across phases. Canonical phase IDs still cannot repeat across any two areas.

## Earlier independent survey panel (not reported transactions)

The “2006년 이전 가격 흐름” panel does not affect map indices, comparisons or ranks. The officially published monthly Korea Real Estate Board series (formerly KAB) covers the same-month Seoul, Gyeonggi and Incheon apartment sample-price indices from November 2003 through December 2005, rebased at each region's November 2003 observation. Source workbook: 17_6월 전국주택가격동향조사 시계열.xlsx, 매매_아파트; series publishing metadata [공공데이터포털 15069821](https://www.data.go.kr/data/15069821/fileData.do). The secondary chart contains nationwide *all dwelling* nominal prices, not apartment-only and not a series for individual districts, from 1986 Q1 through 2005 Q4; BIS, original Korean sources Bank of Korea and Korea Appraisal Board, [FRED QKRN628BIS](https://fred.stlouisfed.org/series/QKRN628BIS). Its earlier pre-1986 segment is a land-price series and not included. Source terms [BIS statistics](https://data.bis.org/help/legal). Neither series is a substitute for a missing historical transaction.

### 서울시 2006년 이전 아파트 매매시세

[서울시 시정통계 DT_201004_K020007](https://stat.eseoul.go.kr/statHtml/statHtml.do?conn_path=I2&obj_var_id=&orgId=201&tblId=DT_201004_K020007&up_itm_id=)에서 분기 항목 Q와 평당아파트가격 항목 T002를 선택한다. 2000년 1분기부터 2005년 4분기까지 공개표에서 확인한 서울 전체 24개 관측값만 사용한다. 원단위는 만원/3.3㎡이며 표본 시세를 세대수로 가중한 조사값이다. 지수는 2000년 1분기(원표 668.0)를 100으로 환산했다. 2005년 4분기 원표는 1,286.0이다. 공개표에는 이 조회에서 자치구 차원이 없으므로 시계열을 구성하지 않았다. [서울특별시·알투코리아, 공공누리 제1유형](https://www.data.go.kr/data/15047124/fileData.do). 실거래 지도나 생활권 급지 산정에 사용하지 않는다.

재현: 해당 조회의 `html.do` JSON을 `ops/build_apt_legacy_index.py --seoul`에 넘긴다. 배포 매니페스트의 서울시 해시는 서버 응답의 `result[0]` 원본 표 HTML을 대상으로 하며 세션 메타데이터는 포함하지 않는다.

### 통합 기준 시점 (1986년 이후)

하나의 시점 컨트롤에 관측이 있는 달만 넣고 분기 조사값은 분기 마지막 달에 맞춘다(예: 1986년 1분기 → 1986-03). 생활권 실거래의 기존 88개 시점과 계산 방식은 바뀌지 않는다. 조사 지수와 실거래 지수는 연결하지 않는다. 조사값은 원자료별 첫 관측값 100, 생활권 실거래는 선택 시점 압구정 100이다. 과거 조사의 상대지수 색은 각 시리즈의 기준점 대비 변화이고 생활권 순위가 아니다. BIS 전국 주택 자료는 해당 공개 원본의 최신 분기까지 독립 보조지표로 제공하며 선택월 관측이 없으면 이전 수치를 옮겨 표시하지 않는다. 앱은 `apt-legacy-price-index-v3.json`을 사용하며 구버전 파일은 기존 세션 호환용이다.

### 동일 지도에서 과거 자료 보기

Leaflet 지도 인스턴스는 시점을 바꿔도 유지하며, 2006년 이전에는 광역 조사 핀만, 실거래 시점에는 기존 생활권 핀만 표시한다. 광역 표시용 위치는 검증된 지도 내 참조점(종로·광교·인천시청역)을 재사용한다. 핀은 해당 광역 전체의 시세 지수이며 단지와 경계를 뜻하지 않는다. 서울 조사값이 두 계열에서 동시에 존재하면 서울·경기·인천의 한국부동산원 월간 지수를 우선 지도에 쓰고 서울시 분기 계열은 하단에 그대로 둔다. 전국 주택 지수는 지도 안의 지표로만 표시하고 지역에 배분하지 않는다. 원본이 없는 시점에는 전기 값이나 임의 가격·색을 채우지 않는다.

### 현행 화면: 국토교통부 신고 실거래만 표시

2026-12-10 사용자 요청으로 흐름 화면에서 조사 시세와 BIS 보조지표를 비활성화했다. 시점 컨트롤과 지도는 기존 국토부 신고 실거래 자료(2006-01부터)를 표시하며, 6개월 비교와 압구정=100 산정은 바뀌지 않았다. 서울시 연계 공개분도 서울부동산정보광장 아파트 매매 안내가 밝힌 국토부 신고 데이터다. 이전 조사 자산은 기존 클라이언트 호환을 위해 저장소에 남아 있지만 현재 흐름 화면은 요청하지 않는다.

### 빈 상대지수 보완 (국토부 신고 실거래)

`apt-tier-flow-filled-v5.json`의 자료 공백은 같은 관측 기간·같은 생활권 안에서 확인된 단지의 최고 전용면적 ㎡당 실거래로 보완한다. 기존 관측값의 최대 5개 단지 세대수 가중 평균은 그대로 둔다. 보완 후보도 400세대 이상, 전용 59㎡ 이상, 일반 매매여야 한다. 취소·식별 가능한 직거래와 분양권·입주권을 모두 제외한다. 도시 재개발 전의 단지는 과거 거래 주소와 단지명이 독립적으로 확인된 경우에만 쓰며 현 단지 ID로 합산하지 않는다. 예컨대 둔촌주공의 과거 매매는 올림픽파크포레온의 거래가 아니다. 지역·시점 밖의 거래나 보간은 사용하지 않는다.

동일 시점의 압구정 기준 거래까지 있어야 상대지수를 공개한다. 서울 공식 원본에서 확인된 2006년 1월 압구정 현대5차(71·72동)의 224세대는 기준 미달로 보류하고, 2월은 독립적인 936세대 압구정 한양1차 신고가로 보완한다. `fallbackPeriods`는 보완 시점의 0 기반 인덱스다. 표본 단지는 단지 ID·이름·세대수로 표시하되 절대가격은 공개 JSON에 넣지 않는다. 기준 거래가 없거나 같은 기간에 거래·단지 확인 근거가 없는 지점은 회색으로 남긴다.

재현: 검토된 기존 입력과 동일한 보존 CSV를 사용하고, 단지명·법정동 및 필지·연식·도로명·세대수와 지도 점의 근거를 가진 `fallback-exact-links.json`을 입력 폴더에 둔다. 자료는 한국부동산원 단지 등록자료와 대조하고, 기존 지도 등록 좌표는 같은 지번과 유일한 단지일 때만 재사용한다. 인천은 확인된 공공 주소점, 정확한 독립 주소 좌표 또는 같은 명칭·주소의 OSM 위치를 사용한다. `python ops/build_apt_dynamic_flow.py --input <folder> --out public/apt-tier-flow-filled-v5.json --audit <private-audit.json>`.

### 확인된 시점과 생활권만 표시

흐름 화면의 시점 슬라이더는 압구정 기준 거래가 있어 상대지수를 계산할 수 있는 시점만 포함한다. 지도는 선택한 기간의 관측값과 아래 조건을 충족한 과거 매매를 표시한다. 보이지 않는 시점의 자료도 감사와 재현을 위해 원본에 남긴다.

추가 검증 표본은 `ops/apt-flow-reviewed-stock-20261210.json`에서 확인한다. 재산출할 때 기존 `fallback-exact-links.json`에 단지고유번호 중복 없이 합친다. 석바위시장역의 주안더월드스테이트는 한국부동산원의 단지·동 자료로 101~111·124~132동(1,696세대)을 구분했고, 인천시 101동 주소점과 국토부 원본의 등재명·필지·연식을 대조했다. 전체 3,160세대를 이 거래에 적용하지 않는다.

### 둔촌: 일반 매매 공백의 권리 거래

올림픽파크 포레온은 둔촌 생활권에서 국토부 신고 일반 매매 지수가 없는 시점에만, 같은 계약일 범위 내 전용 59㎡ 이상 권리 거래 중 최고 ㎡당가를 표시한다. 점선과 상세에 실제 신고 구분(입주권/분양권)을 표시한다. 기존 압구정 기준과 일반 매매 수치는 바뀌지 않는다. 가격이 없어 비교할 수 없는 시점은 이전처럼 표시하지 않는다. 입주권·분양권을 합쳐 일반 매매로 간주하지 않는다.

재현: `build_apt_dynamic_flow.py`의 private audit에 추가된 `benchmarkPrices`와 원본과 동일하게 재현된 Flow JSON을 사용한다. `build_apt_poreon_flow_rights.py --help` 참조. 입력 `rights-2020.xls`~`rights-2025.xls`는 [서울부동산정보광장](https://land.seoul.go.kr/land/rtms/transactionInfo.do) 강동구 연도별 국토부 연계 권리 매매 원본이며, 2025년 12월 이후는 [국토부 공개시스템](https://rt.molit.go.kr/pt/xls/xls.do) 서울 분양입주권 원본을 우선한다. 170-1과 633 지번, 둔촌동, 공식 명칭으로 한정한다. 해제·직거래는 제외하며 지수는 출력하되 압구정 및 개별 거래의 절대가는 배포하지 않는다.

### Verified roll-forward and revisions

The checked-in legacy market snapshot remains intact. Rebuilding without verified month receipts retains its November 2026 cutoff. For a replacement or forward build, pass `--verified-months <private-receipts.json>` to `build_apt_dynamic_flow.py`. Preserve the original unmodified region-wide ordinary-sale CSV per contract month, including cancellations. Each JSON list entry includes `file` (an original-name or renamed `*-molit*.csv` in the input directory), `region` (서울/경기/인천), `month`, exact `start` and `end` for that month, `dataset:"apartment_ordinary_sale"`, `queryScope:"province_all_districts_unfiltered"`, the official MOLIT export `url`, original `sha256`, offset-aware actual `retrievedAt`, and the official query's unfiltered `officialTotal`. Receipts must be reviewed against the official query (all municipalities, no extra filter). The builder verifies digest, contract range/region, filing lag and exact CSV count. Elapsed filing lag is not proof of finality; don't invent receipts or timestamps.

Use at most one authoritative receipt per region/month. A new receipt replaces every legacy row for that region/month, including revised reports, canceled reports and deletions. The entire set of selectable windows is rebuilt; private audit lists receipts and affected windows. New windows require six consecutive, independently receipted months for all three regions, and a same-window observed 압구정 benchmark. Unverified partitions cannot advance the date. Preserve historic slider cadence and append verified quarter-end points plus the latest eligible observed point. A dated UI note is shown only for a window with receipts for every included month/region. It shows the range of those actual extraction dates and explicitly allows correction. No legacy 조회 기준일 is inferred from commit, build, or deployment dates.

For a revised Flow base, also rebuild the Poreon overlay with its exact corresponding private benchmark audit, `--recent-molit-receipt <private-rights-receipt.json>` and the authoritative full Seoul rights CSV for 2025-12-01 through the last base period end (inclusive). The rights receipt has equivalent query evidence with `dataset:"apartment_rights"` and an exact CSV row count/hash. The publisher checks the base and rights revisions pair. Rights are computed independently by observed contract kind (입주권/분양권) in each window; the ordinary-sale series and 압구정 denominator are unmodified. The detailed Poreon readout can show both if observed, even when normal sales exist. The existing dashed map marker remains a separate gap indicator. Legacy assets continue to use their existing 16 observed rights windows; no new transactions are inferred.


### Historical representatives and the Kakao map

The Kakao map preserves its viewport as the date changes. Select a living-area marker to see the representatives and household counts for that exact price window. The area pin uses the established living-area coordinates.

`apt-tier-flow-reviewed-history-20261220.json` supplements the observed V5 asset. A review row binds the date range, anchor transaction count, and observed asset digest to a previously empty living-area observation. The publisher ranks verified local complexes with at least 400 households and ordinary sales from 59 m² by their peak sale price per square metre in the selected date range. It chooses up to five comparable representatives, uses household weights and the same-window Apgujeong benchmark, and publishes only the relative index and sample. Exact historical identity keeps a former complex and the later redevelopment as separate observations.

The initial review uses Seoul's MOLIT-linked transaction extracts for Bangbae and Apgujeong and the MOLIT Gwacheon district extract for January and February 2006. The Gwacheon evidence is in `apt-flow-historical-gwacheon-200602.json`. The raw source copies and contract-level audit are operations inputs. The public companion contains only the relative observations, representative lists, and base verification fields.

To rebuild the review, install `xlrd` in the analysis environment and keep the original annual Seoul files named `gangnam-11000-YYYY.xls` and `bangbae-YYYY.xls` for 2006–2013. The first command checks the exact Apgujeong identity and transaction count against each published period and writes a private benchmark receipt. The second generates the public companion.

```sh
python ops/apt_flow_historical_apgujeong.py --seoul-exports <apgujeong-xls-directory> --out <private-benchmark.json>
python ops/publish_apt_flow_history.py --seoul-exports <bangbae-xls-directory> --anchors <private-benchmark.json>
```


### Additional reviewed gaps

Run the extension against the initial 34-window companion. Each reviewed input contains exact registered property identities, qualifying ordinary-sale rows and receipt digests for the complete transaction window. A blank point requires a benchmark whose date range, selected Apgujeong building identities and sale count all agree with the observed base. An expired date or a revised source count is tracked in the audit without generating a new index. A reviewed selling complex already used by another area in the same window stays assigned to that area. The already-published ordinary and rights observations keep their dates and values.

`--audit` reports separately the gaps before a first verified observation, between verified observations, and after a last observation. Audit counts can change category when earlier values are added. The January 2006 window is outside these counts because a comparable Apgujeong benchmark is unavailable.

For the expanded benchmark, use the annual Seoul `gangnam-11000-YYYY.xls` exports for 2006–2026. The recorded brokerage filter applies from November 2021, and an exact cancelled transaction tuple is removed even if it also appears in the export without its cancellation flag. `--omit-unmatched` reports any source revision that changes the count expected by the published base and omits that denominator.

```sh
python ops/apt_flow_historical_apgujeong.py --seoul-exports path/to/apgujeong-xls --through 2026-11 --omit-unmatched --out path/to/extended-benchmark.json
```

The Gwacheon March and June 2008 audit is in `apt-flow-gwacheon-2008-empty-windows.json`. Both current public government sources returned zero ordinary apartment sales for those windows. The evidence retains the dated secondary listing that could not be matched to an official record. The July 2007–December 2007 evidence for older Uiwang stock, and remaining periods with valid trades under 59 m² or in smaller complexes, are evaluated under the same eligibility rules.

Use the initial companion as `--existing` and pass the receipt-backed files together so the publisher can deduplicate same-period assignments across areas. Run it from the repository root.

```sh
python ops/publish_apt_flow_history.py --existing path/to/initial-companion.json \
  --anchors path/to/extended-benchmark.json --audit path/to/private-gap-audit.json \
  --verified-sales ops/apt-flow-historical-followups-seoul.json \
  ops/apt-flow-historical-cheonggye-2022.json ops/apt-flow-historical-dunchon-2020-22.json \
  ops/apt-flow-historical-wirye-2014-15.json ops/apt-flow-historical-uiwang-wonhyo.json \
  ops/apt-flow-historical-garak-2006-19.json ops/apt-flow-historical-followups-ggic.json
```

### 과거 매매로 빈 시점 보완

`--older-sales`는 선택 시점의 6개월 안에 기존 일반 매매·권리 거래 지수나 새로 검증된 일반 매매가 없는 생활권에 적용한다. 공식 조회 범위가 이전 계약일에서 선택 시점 끝까지 연속으로 확인될 때, 가장 최근의 적격 일반 매매가 있는 달과 그 앞 5개월에서 대표 단지를 뽑는다. 전용 59㎡ 이상, 400세대 이상, 단지 간 2km 이내, 가격과 세대수 비교 조건을 기존 표본과 동일하게 적용한다. 분모는 선택 시점 압구정의 6개월 일반 매매 가격이다.

공개 데이터의 `olderSalesSince`와 `olderSaleDate`에 실제 포함된 계약의 최초·최종 일자를 기록한다. 이후 공식 원본에서 선택 기간의 매매나 권리가 확인되면 해당 기간 거래를 우선한다. 조회 범위가 이어지지 않거나 이전 적격 계약이 없으면 빈 상태를 유지한다.

2026-12-21 보완본은 앞서 기록한 검토 입력, `ops/apt-flow-historical-older-*.json`, `ops/apt-flow-historical-godeok-2021.json`, `ops/apt-flow-historical-geomdan-2021.json`, `ops/apt-flow-historical-gosan-2022.json`, `ops/apt-flow-historical-deogeun-2022.json`을 함께 사용한다. `--existing public/apt-tier-flow-reviewed-history-20261220.json --older-sales --out public/apt-tier-flow-reviewed-history-20261221.json`을 지정해 재현한다.
