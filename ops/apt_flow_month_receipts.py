"""Validate whole-partition MOLIT export receipts used by the Apt Flow builder."""
from calendar import monthrange
from datetime import date, datetime, timedelta, timezone
from hashlib import file_digest
from pathlib import Path
import re

REGIONS = ('서울', '경기', '인천')
LEGACY_END = '2026-11'
SOURCE = 'https://rt.molit.go.kr/pt/xls/xls.do'
KST = timezone(timedelta(hours=9))

def month_bounds(month):
    if not isinstance(month, str) or not re.fullmatch(r'20[0-9]{2}-(0[1-9]|1[0-2])', month):
        raise ValueError(f'Invalid contract month: {month}')
    y, m = map(int, month.split('-'))
    return date(y, m, 1), date(y, m, monthrange(y, m)[1])

def offset_month(month, n):
    first, _ = month_bounds(month)
    y, m = divmod(first.year * 12 + first.month - 1 + n, 12)
    return f'{y:04}-{m+1:02}'

def window_months(end):
    return [offset_month(end, n) for n in range(-5, 1)]

def affected_windows(contract_month, labels):
    return [label for label in labels if contract_month in window_months(label)]

def flow_receipts(directory, manifest):
    """Manifest must attest the original office export query, not merely a CSV subset."""
    if not isinstance(manifest, list):
        raise ValueError('Expected a list of whole-month MOLIT export receipts')
    keyed, files = {}, {}
    for row in manifest:
        file = row['file']
        region, month = row['region'], row['month']
        start, end = month_bounds(month)
        retrieved = datetime.fromisoformat(row['retrievedAt'])
        # Contract-date data are revisionable even after this conservative filing lag.
        lag = 60 if end < date(2020, 2, 21) else 30
        # February 2020 straddles the change; old-contract deadline may be later.
        not_before = max(end + timedelta(days=lag), date(2020,2,20) + timedelta(days=60)) if month == '2020-02' else end + timedelta(days=lag)
        if (region not in REGIONS or not isinstance(file, str) or
                not re.fullmatch(r'[a-z0-9][a-z0-9._-]*-molit[a-z0-9._-]*\.csv', file) or
                row['url'] != SOURCE or row['queryScope'] != 'province_all_districts_unfiltered' or
                row['dataset'] != 'apartment_ordinary_sale' or row['start'] != start.isoformat() or
                row['end'] != end.isoformat() or retrieved.tzinfo is None or
                retrieved > datetime.now(timezone.utc) or retrieved.astimezone(KST).date() <= not_before or
                type(row['officialTotal']) is not int or row['officialTotal'] < 0):
            raise ValueError(f'Incomplete, immature or unsupported source receipt: {file}')
        with (Path(directory) / file).open('rb') as original:
            digest = file_digest(original, 'sha256').hexdigest()
        if row['sha256'] != digest or file in files or (region, month) in keyed:
            raise ValueError(f'Duplicate receipt or export hash differs: {file}')
        keyed[region, month] = {**row, 'retrieved_at_kst': retrieved.astimezone(KST).date().isoformat()}
        files[file] = keyed[region, month]
    return keyed, files

def source_in_window(receipts, end, regions=REGIONS):
    keys = [(region, month) for region in regions for month in window_months(end)]
    if not all(k in receipts for k in keys):
        return []
    return [receipts[k] for k in keys]

def rolled_months(receipts):
    candidate = offset_month(LEGACY_END, 1)
    result = []
    while source_in_window(receipts, candidate):
        result.append(candidate)
        candidate = offset_month(candidate, 1)
    return result

def selects_partition(receipts, file, region, contract_date):
    selected = receipts.get((region, contract_date[:7]))
    return not selected or selected['file'] == file
