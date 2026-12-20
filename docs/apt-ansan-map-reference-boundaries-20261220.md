# Ansan map-display reference boundaries

Seven previously missing Apt map geometries are display-only OpenStreetMap residential boundaries, independently matched to [official K-apt identities](https://www.k-apt.go.kr/cmmn/introMmentPop.do?bjdCode=41&searchOccuDate=202610&upYn=Y) by registered lot and homes. The date-stamped data file links each raw way and version and is made available under the ODbL 1.0; [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The geometry is not a legal survey or route/score evidence.

| Complex | Way (version) | Mapped area (EPSG:5186) |
| --- | --- | --- |
| A42621003 건건이편한세상 | 601022444 v3 | 64,152.092 m² |
| A42683706 성포선경 | 470429436 v2 | 87,530.576 m² |
| A42590617 고잔3차푸르지오 | 474206603 v3 | 76,276.238 m² |
| A42586610 안산고잔 그린빌18단지 | 469591780 v4 | 65,136.343 m² |
| A42586612 호수마을풍림 | 474206542 v1 | 121,451.988 m² |
| A42590614 푸르지오1차대우 | 648091406 v4 | 67,774.172 m² |
| A42618201 신안1단지 | 470544225 v3 | 88,047.300 m² |

OGR validation (December 20, 2026): all valid, current Apt anchor contained, no positive overlap beyond 0.01 m² with any existing nearby public outline. The fallback is applied after canonical grades, only to the map directory and only in the absence of another geometry. Existing or deliberately empty outlines are not overwritten. No polygon guessed for the remaining gaps.
