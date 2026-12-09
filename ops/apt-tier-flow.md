# Apt 생활권 흐름

The `흐름` tab (`/?view=flow`) is an independent comparison, not a reconstruction of a published historical tier table. It neither remaps current living-area membership nor changes the existing `급지` tab.

First release: 7 rolling six-calendar-month windows from January 2025 to November 2026, 104 current living areas, 81 with common verified cohorts. Each cohort is fixed across all seven windows; only already selected ordinary-sale representatives with at least one qualifying trade in every window enter. A multi-complex living area requires at least two comparable representatives. A single-complex living area may use its one representative. Missing cohorts are not rated or interpolated. Each observation is the registered peak price per m² for each eligible complex (59 m² and above, brokerage only, excluding cancelled, direct and rights reports), averaged with whole-complex household weights. The current month-relative score is normalized to that same historical window's 압구정 price, not to the current published tier. Tied rounded prices share ranks.

## Build input files

Use `python ops/build_apt_tier_flow.py --input <folder> --out public/apt-tier-flow-v1.json --audit <evidence.json>`. Preserve the original input snapshots and check their dated provenance. Only the compact output with aggregated prices and counts is served.

* `tiers.json`: reviewed `/api/apt/living-prices` snapshot; `directory.json`: verified `/api/apt/directory` identity snapshot.
* `kapt-stock.csv`: reconciled K-apt/public register stock with authoritative legal lots; `reb.csv`: [한국부동산원 공식 단지 ID 자료](https://www.data.go.kr/data/15106861/fileData.do). The optional `evidence-*/{A,catalog}-evidence.json` and `live-ties.json` contain existing independently verified group links or exact dated tuples for corroboration, not independent price inputs. Use the same deployed reviewed market records under `src/housing/apt-map-outlines`.
* `seoul-linked.csv`: [서울시 OA-21275](https://data.seoul.go.kr/dataList/OA-21275/S/1/datasetView.do) official linked MOLIT data; use 2025-01-01–2025-11-30 from the 2026-12-09 export (`279de96a6e6d7fa2a9dfb3244abb92792d7c2f47bf4b42e8d83103752b5233b3`).
* [국토부 원본](https://rt.molit.go.kr/pt/xls/xls.do) ordinary apartment sales: `seoul-molit.csv` 2025-12-01–2026-11-30 (`7984886fb1c97082786f59ac407ddb28cfbaef75bd207ef5c0460a4fa26c7d41`); `gyeonggi-molit-1.csv` and `gyeonggi-molit-2.csv` are two non-overlapping annual exports covering 2024-12-08–2026-12-07 combined, clipped to 2025-01-01–2026-11-30 (`b6f40729cf4e56e79ad020668d073cb621329a48ef1c1f3e362ddaf15c7a2e10`, `8a593b0e1db0f4a22e03e7a9769bd4410f29eafa6951ec224f3ef4fc4d831a0a`).
* 압구정신현대 A13511004 grouping: [서울시 공동주택관리](https://openapt.seoul.go.kr/openApt/index.do?aptCode=A13511004), [서울시 고시 제2025-136호](https://urban.seoul.go.kr/view/html/PMNU4030100001?noticeCode=11000NTC202504070006), explicit MOLIT 426/433/434 records at 압구정로 151. Use these 9/11/12 phase keys once within the same verified management entity; do not apply this rule to unrelated market phases.

Before refreshing, confirm each month has valid official data, current cohorts and the anchor still pass exact checks, and drop non-comparable series. The tab uses dates and displays observed transaction coverage, not a hypothetical real-time valuation.
