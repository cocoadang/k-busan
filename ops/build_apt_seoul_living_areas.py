"""Match the public Apt directory to Seoul's OA-15527 regional living areas."""
import argparse
from collections import Counter
import io
import json
from pathlib import Path
import re
import zipfile

from pyproj import Transformer
import shapefile
from shapely import make_valid
from shapely.geometry import Point, shape


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ('directory', 'source', 'output'):
        parser.add_argument(name, type=Path)
    args = parser.parse_args()
    with zipfile.ZipFile(args.source) as archive:
        def part(extension):
            path, = (name for name in archive.namelist() if name.endswith(extension))
            return io.BytesIO(archive.read(path))
        reader = shapefile.Reader(shp=part('.shp'), shx=part('.shx'), dbf=part('.dbf'), encoding='cp949')
        areas = []
        for record in reader.iterShapeRecords():
            values = record.record.as_dict()
            match = re.fullmatch(r'지역생활권\(([^_]+)_(.+)\)', values['LABEL'])
            if values['CODE'] == 'ZON125' and match:
                areas.append((match[1], match[2], make_valid(shape(record.shape.__geo_interface__))))
    if len(areas) != 116:
        raise ValueError(f'Unexpected Seoul regional living-area count: {len(areas)}')
    # The distributed archive has no PRJ. Accept only stable matches under
    # both plausible Seoul central-belt variants, and check the catalog's district.
    transforms = [Transformer.from_crs(4326, crs, always_xy=True) for crs in (5181, 5174)]
    labels = {}
    counts = Counter()
    for row in json.loads(args.directory.read_text())['directory']:
        if not row['lawd'].startswith('11') or not row.get('coordinates'):
            continue
        lat, lon = row['coordinates']
        matches = []
        for transform in transforms:
            point = Point(transform.transform(lon, lat))
            matches.append({area for district, area, polygon in areas if district == row['district'] and polygon.covers(point)})
        if matches[0] == matches[1] and len(matches[0]) == 1:
            labels[row['id']], = matches[0]
            counts['matched'] += 1
        else:
            counts['unresolved'] += 1
    with args.output.open('w') as handle:
        handle.write('{"source":"https://data.seoul.go.kr/dataList/OA-15527/S/1/datasetView.do","complexes":{\n')
        handle.write(',\n'.join(f'  {json.dumps(key)}: {json.dumps(label, ensure_ascii=False)}' for key, label in sorted(labels.items())))
        handle.write('\n}}\n')
    print(dict(counts), 'represented living areas', len(set(labels.values())))


if __name__ == '__main__':
    main()
