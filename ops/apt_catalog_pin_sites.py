"""Replay distances only for pins explicitly matched to a reviewed apartment site."""
import json


def reviewed_pin_sites(housing, sites):
    pins = json.loads((housing / "aptCatalogPinReview.20261222.json").read_text(encoding="utf-8"))["records"]
    selected = pins.keys() & sites.keys()
    if not selected:
        return sites
    shapes = json.loads((housing / "apt-map-outlines/map-coverage-20261222.json").read_text(encoding="utf-8"))
    for key in selected:
        pin, shape = pins[key], shapes[key]
        point, _ = sites[key]
        if (pin["point"] != point or shape["point"] != point or shape["source"] != "seoul_kras"
                or shape.get("identity") != {"name": pin["name"], "homes": pin["homes"]}):
            raise ValueError(f"Recheck apartment identity and geometry for {key}")
        sites[key] = (point, shape["polygons"])
    return sites
