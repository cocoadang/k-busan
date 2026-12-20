"""Select comparable alternatives in a period with no current-cohort observation."""

from dataclasses import dataclass
from math import asin, cos, radians, sin, sqrt


@dataclass(frozen=True)
class HistoricalRepresentative:
    id: str
    name: str
    homes: int
    coordinates: tuple[float, float]
    peak: float
    sales: int


def separation_metres(a, b):
    lat1, lng1, lat2, lng2 = map(radians, (*a, *b))
    distance = sin((lat2 - lat1) / 2) ** 2 + cos(lat1) * cos(lat2) * sin((lng2 - lng1) / 2) ** 2
    return 12_742_000 * asin(sqrt(min(1, distance)))


def historical_sample(candidates):
    """Largest comparable set up to five; prefer higher prices, then larger stock."""
    ordered = sorted(
        (c for c in candidates if c.homes >= 400 and c.peak > 0 and c.sales > 0),
        key=lambda c: (-c.peak, -c.homes, -c.sales, c.id),
    )
    best = []

    def compare(a, b):
        return (
            a.id != b.id
            and separation_metres(a.coordinates, b.coordinates) <= 2000
            and max(a.peak, b.peak) <= min(a.peak, b.peak) * 1.75
            and max(a.homes, b.homes) <= min(a.homes, b.homes) * 6.5
        )

    def choose(start, selected):
        nonlocal best
        if len(selected) > len(best):
            best = selected
        if len(best) == 5:
            return
        for i in range(start, len(ordered)):
            if len(selected) + len(ordered) - i <= len(best):
                break
            candidate = ordered[i]
            if all(compare(candidate, earlier) for earlier in selected):
                choose(i + 1, [*selected, candidate])
            if len(best) == 5:
                break

    choose(0, [])
    return best


def historical_observation(sample):
    """Keep exact unit price for one alternative; weight multiple by households."""
    price = sample[0].peak if len(sample) == 1 else round(
        sum(c.peak * c.homes for c in sample) / sum(c.homes for c in sample)
    )
    return [price, sum(c.sales for c in sample)], [[c.id, c.name, c.homes] for c in sample]
