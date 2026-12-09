# Mixed ownership and rental management groups

The policy is a public-directory projection, not a write to the source register or transaction database. Ownership's existing report key and sale history are retained. Pure rental complexes and independently traded phases keep their own identities. Current map geometry is retained, not reconstructed from the management rows.

K-apt November 2026 and BuildingHUB aggregate/title register checks:

| Development | Ownership / rental K-apt IDs | Ownership + rental |
|---|---|---:|
| 행당대림 | A13307204 / A13377902 | 2399 + 1005 |
| 남산타운 | A10045302 / A10045301 | 3116 + 2034 |
| SK북한산시티 | A14272304 / A14272311 | 3830 + 1497 |
| 롯데캐슬베네치아 | A10044002 / A10044001 | 1534 + 336 |
| 약수하이츠 | A10045404 / A10045402 | 1598 + 684 |
| 텐즈힐1단지 | A10027920 / A10027969 | 1369 + 333 |

행당대림: legal lot 행당동 347; title rows with residential use sum to 35 buildings and 3404 homes. 남산타운: 신당동 844. SK북한산시티 is one named development at 미아동 1353 and 1353-1; do not use the rental layout as the combined footprint. 베네치아: 황학동 2545; 약수하이츠: 신당동 842; 텐즈힐1: 하왕십리동 1066. Keep templates at the existing scope; no new complexes are added by this change.

Do not infer co-membership from a street address. In particular 장암주공1·2 have distinct plans/approvals. Do not extrapolate a combined ratio for 행당한진타운, 마포태영, 옥수하이츠 or 능곡샘터마을2 while official denominators conflict.

Sources: [K-apt management records](https://www.k-apt.go.kr/cmmn/introMmentPop.do?bjdCode=11&searchOccuDate=202611), [BuildingHUB public ledger](https://www.hub.go.kr/portal/opn/lps/idx-lgcpt-pvsn-srvc-list.do?opnLgcptTaskSeCd=03).

## Same-parcel follow-up

Update the same six-case projection for four further complexes with live ownership rows; their smaller rental management records were not previously published in the live feeds.

| Development | Ownership / rental IDs | Parcel | Ownership + rental |
|---|---|---|---:|
| 답십리청솔우성 | A13003202 / A13075403 | 답십리동 80, 1123010500100800000 | 1110 + 432 |
| 신내9단지 | A13187305 / A13176902 | 신내동 657, 1126010600106570000 | 1315 + 335 |
| 도봉서원 | A13201208 / A13275302 | 도봉동 641, 1132010800106410000 | 1716 + 734 |
| 관악산벽산타운1단지 | A15303002 / A15303202 | 시흥동 1010, 1154510300110100000 | 1772 + 564 |

답십리청솔우성: the 16 apartment-only title records match K-apt and [KB](https://kbland.kr/se/c/1224), even though the mixed-use aggregate is higher. 신내9: K-apt and [KB](https://kbland.kr/se/c/2562) and the aggregate ledger agree, while apartment title rows total 1649; use the confirmed K-apt management cohorts, not an estimate from the title rows. 도봉서원: the [Seoul council record](https://clik.nanet.go.kr/minutes/viewer.do?DOCID=CLIKC3817606769907931&collection=minutes) expressly reports the two counts, agreeing with [K-apt](https://www.k-apt.go.kr/cmmn/introMmentPop.do?bjdCode=11&searchOccuDate=202611) and [KB](https://www.kbland.kr/se/c/1122); overlapping or differently scoped building title totals are not used. 관악산벽산타운1: K-apt's 별도 ‘관악벽산2단지’ management record is the 564 rental units of the single verified development [KB](https://kbland.kr/se/c/911), not another advertised sale phase or a neighboring parcel.

## Residential-register reconciliation and omitted map records

The public facts inventory already contained both management IDs under separate hashes. None of the nine had an active map pin: each individual management entry fell below 1,000 households and none entered the verified geometry/price map supplements. Register nine canonical map entries (not a change to the primary search inclusion rule). Build dates/addresses and positions come from the Seoul apartment management data (OA-15818), and the two Munchon locations from the cadastral address identity plus separately labeled OSM geometry. The sale reports were matched by province/district, legal dong, lot and exact declared name in the MOLIT CSV; cancellations were excluded. Do not duplicate aliases. Leave a missing/incomplete shared outline blank rather than reusing a partial residential outline.

National BuildingHUB November residential title totals exclude the specific commercial/auxiliary blocks, including a few commercial records that still carry the shared housing use code:

| Asset | Residential homes | Rental homes |
|---|---:|---:|
| 청계벽산 | 1332 | 510 |
| 텐즈힐2구역 | 1148 | 211 |
| 오류동부골든 | 1236 | 304 |
| 문촌마을7단지 | 1150 | 645 |
| 문촌마을9단지 | 912 | 496 |
| 창전삼성 | 951 | 311 |
| 천호삼성 | 643 | 247 |
| 래미안수유 | 690 | 180 |
| 오금현대백조 | 438 | 153 |
| 샘터마을2 | 2922 | 504 |
| 천호태영 | 649 | 264 |
| 옥수하이츠 | 774 | 238 |
| 홍제유원하나 | 704 | 150 |
| 마포태영 | 1992 | 568 |
| 돈암한신한진 | 4516 | 580 |

For 샘터마을2, 506 physical units in the four affected buildings are not the 504 public rentals reported by [LH](https://apply.lh.or.kr/lhapply/apply/wt/wrtanc/selectWrtancInfo.do?aisTpCd=08&ccrCnntSysDsCd=03&mi=1026&panId=2015122300012404&uppAisTpCd=06). The [official SH notice](https://www.myhome.go.kr/hws/com/fms/cvplFileDownload.do?atchFileId=FLE00000116&fileSn=0) supports 천호태영 and 마포태영. 홍제유원하나 150 is corroborated by the [municipal council statement](https://mas.smc.seoul.kr/attach/record/SEOUL/appendix/a11/A0069375.pdf#page=29); 돈암 580 by [Seoul OpenApt](https://openapt.seoul.go.kr/openApt/index.do?aptCode=A13606005). For 돈암 the combined published development displays the ratio; no separate transactions or report codes are merged. For 옥수하이츠 retain the existing tier comparison's matched market-report cohort and market history, and project 774 only on the map card. The nine new map entries and two newly verified map-only additions use their own MOLIT sale archive.

Do not merge 신당삼성, 공덕2차삼성래미안, 신공덕2차삼성래미안, and e편한세상서울대입구 in this audit: current master and attached-site parcel records show distinct lots. 방화2-1/2-2 and 군자주공13/14 remain separately named developments with separate tenure and market scopes despite shared overall sites.
