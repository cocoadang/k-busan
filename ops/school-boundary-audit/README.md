# Elementary school boundary audit

Run from the repository root with the released production directory JSON, the corresponding map catalog in the checkout, the official (same-epoch) school-zone and school-link downloads, the official school-location register and the OSM PBF used for the school polygons. These steps do not query or write Firestore.

```sh
python ops/school-boundary-audit/load_audit_stock.py . directory.json work
/usr/bin/python3 ops/school-boundary-audit/assign_audit_schools.py work/stock.json zones.zip zone-school-link.zip work/assigned.json
python ops/school-boundary-audit/measure_audit_school_boundaries.py work/stock.json work/assigned.json school-locations.zip korea.osm.pbf work
```

Assignment requires GDAL's Python bindings. Measurement requires osmium, pyproj and Shapely 2. Inspect the full measured and omitted reports before promoting threshold records. For 10, compare every verified elementary school campus near the complex regardless of assignment; require either a shared line without interior overlap or a positive gap at most 5 metres. For 9, require a unique official assignment and a projected distance above 5 and below 10 metres. A zero-distance point, intersecting interiors or missing evidence do not generate an override. Keep exact coordinates and do not promote based on the rounded display label.
