# 2026-09-20 school-zone overlay evidence (Apt directory)

Checked 1,327 live Apt directory rows on 2026-12-17 (observed response ETag `W/"2dc1c0-HPtE4hTolMnXy6hzuuK4UD7g+io"`). This is a map snapshot, not a 2027 or unit-level assignment. It is not a gate, shortest walking route, or traffic-crossing audit.

## Sources and method

* [KOIES ordinary/split and joint elementary zones (2026-09-20)](https://www.data.go.kr/data/15159265/fileData.do), archive SHA-256 `66b7650d5eef3b900061083b3d8f5c8f6dcb8eb00b891e6b03132f08fdca2911`.
* [KOIES school-zone linkage](https://schoolzone.emac.kr/publicData/dataInfo.do), 2026-09-20 archive SHA-256 `a102ef9cb6c31dfc0b26a1c8972ad5e4eb9ab680d88ec42fdb1a284742192c85`.
* [National school identity/location rolls](https://www.data.go.kr/data/15021148/standard.do), 2026-10-01 KOIES CSV archive SHA-256 `43f9e58339953a0bc4bb09dfbf6ba8e8023146a7c2f6f1953356870203a6f379`. Exact school ID must have a unique operating elementary-school row with matching official name.
* [Apt public directory](https://apt.dsoom.com/api/apt/directory), rendered compound polygons and declared boundary sources. Read with GDAL/OGR, transform to the school-zone shapefile CRS and intersect positive area. Require full coverage (residual at most 0.01 m²), no material positive overlap among the ordinary assigned zone areas (0.015 m² comparison tolerance for rounded derived values), exact eligible complex identifiers, and a Gov24/VWorld/OSM declared boundary source. There are no GeoJSON alterations in this change. Arc names normalize only for conflict checks, never as an identity join. Documented live school labels had to match at least one official candidate; discrepancies and inactive/ambiguous schools are not promoted. Match rows contain official school IDs, schooling zone IDs, source type and exact identity guard; they carry no new meters, grades, seller claims or values.

## Coverage

* 821 single-zone full, 183 split-zone full, 86 joint-zone review, 61 partial, 171 no compound outline, 3 invalid outline, 1 plan only, 1 no official zone intersection.
* 583 full, known-source candidates. Excluded 18 with incomplete management identity, 3 with stronger structured official notices, 2 with a stale closed-school ID, and 1 with genuinely overlapping school zones. 559 additions: 471 single, 88 separate split territories (including 6 with three schools), 429 OSM and 130 VWorld. Relative to all rows, 768 are not additions; that does not mean that they have no school evidence.
* Current final official notices take product precedence; reviewed assignments precede these bulk fallbacks. A representative distance is still a separate field and trade/search/commute ranking is unchanged. Manual review remains necessary for building-specific assignment and all real school routes.

### Separate 2027 Yangju final notice

These two records remain excluded from the September 2026 GIS data. The [final notice 제2026-221호, 2026-11-19](https://www.goedy.kr/goedy/na/ntt/selectNttInfo.do?bbsId=10209&mi=10288&nttSn=1691041), attachment 2, worksheet `2027학년도` (SHA-256 `fbac08c1b534ad07804799e9e2b8d72ebda20b1d66298e8f4216dedc2f60a422`) explicitly lists:

- `A10023519` 양주옥정디에트르프레스티지, 201–215동, rows 350–352: current 천보초 `B000027079` (옥정로7길65), not former school `B000004742`.
- `A10023160` 양주옥정 LH엘리프, 401–412동, rows 392–393: 회암초 `B000027078`.

School IDs use the official October 2026 school identity roll. These rows establish 2027 only, the named residential buildings only, and no distance, grade, crossing, or path changes.
