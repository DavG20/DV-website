"""Builds the data for the adoption page.

Eurostat isoc_eb_ain2 (by industry), isoc_eb_ai (by company size) and GISCO country borders (map).

Run from the repo root: python scripts/prepare_adoption_data.py
"""

import json
from pathlib import Path
from urllib.request import urlretrieve

import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"
OUT = ROOT / "data"

EUROSTAT = "https://ec.europa.eu/eurostat/api/dissemination/sdmx/2.1/data/{}?format=TSV&compressed=true"
SOURCES = {
    "isoc_eb_ain2.tsv.gz": EUROSTAT.format("isoc_eb_ain2"),
    "isoc_eb_ai.tsv.gz": EUROSTAT.format("isoc_eb_ai"),
    "gisco_countries_60m.geojson": "https://gisco-services.ec.europa.eu/distribution/v2/countries/geojson/CNTR_RG_60M_2020_4326.geojson",
}

# Map window (west, south, east, north). Drops overseas territories.
EUROPE_BOX = (-32, 27, 50, 75)

# % of enterprises using at least one AI technology
INDICATOR = "E_AI_TANY"
UNIT = "PC_ENT"

# NACE sections in the survey (finance isn't covered)
INDUSTRIES = {
    "C10-S951_X_K": "All industries",
    "J": "Information and communication",
    "M": "Professional, scientific and technical",
    "D": "Electricity and gas",
    "L": "Real estate",
    "N": "Administrative and support services",
    "G": "Wholesale and retail trade",
    "C": "Manufacturing",
    "E": "Water supply and waste",
    "I": "Accommodation and food",
    "H": "Transport and storage",
    "F": "Construction",
}

# EU member states
COUNTRIES = {
    "AT": "Austria", "BE": "Belgium", "BG": "Bulgaria", "CY": "Cyprus", "CZ": "Czechia",
    "DE": "Germany", "DK": "Denmark", "EE": "Estonia", "EL": "Greece", "ES": "Spain",
    "FI": "Finland", "FR": "France", "HR": "Croatia", "HU": "Hungary", "IE": "Ireland",
    "IT": "Italy", "LT": "Lithuania", "LU": "Luxembourg", "LV": "Latvia", "MT": "Malta",
    "NL": "Netherlands", "PL": "Poland", "PT": "Portugal", "RO": "Romania", "SE": "Sweden",
    "SI": "Slovenia", "SK": "Slovakia",
}
SIZES = {"10-49": "Small (10-49)", "50-249": "Medium (50-249)", "GE250": "Large (250+)"}


def download():
    RAW.mkdir(parents=True, exist_ok=True)
    for name, url in SOURCES.items():
        path = RAW / name
        if not path.exists():
            print(f"Downloading {name}")
            urlretrieve(url, path)


def read_eurostat(name):
    df = pd.read_csv(RAW / name, sep="\t", compression="gzip")
    key = df.columns[0]
    dims = key.split("\\")[0].split(",")
    df[dims] = df[key].str.split(",", expand=True)
    df = df.drop(columns=key).melt(id_vars=dims, var_name="year", value_name="value")
    df["year"] = df["year"].str.strip().astype(int)
    df["value"] = pd.to_numeric(df["value"].str.extract(r"([\d.]+)")[0], errors="coerce")
    return df[(df.indic_is == INDICATOR) & (df.unit == UNIT)]


def adoption_by_industry():
    # EU-27, firms with 10+ employees
    df = read_eurostat("isoc_eb_ain2.tsv.gz")
    df = df[(df.geo == "EU27_2020") & (df.size_emp == "GE10") & df.nace_r2.isin(INDUSTRIES)].copy()
    df["industry"] = df.nace_r2.map(INDUSTRIES)
    df = df.dropna(subset=["value"])[["industry", "year", "value"]]
    df.sort_values(["industry", "year"]).to_csv(OUT / "eurostat_ai_adoption_by_industry.csv", index=False)


def size_distribution():
    # Latest year only
    df = read_eurostat("isoc_eb_ai.tsv.gz")
    df = df[df.geo.isin(COUNTRIES) & df.size_emp.isin(SIZES)]
    df = df[df.year == df.year.max()].dropna(subset=["value"]).copy()
    df["country"] = df.geo.map(COUNTRIES)
    df["size"] = df.size_emp.map(SIZES)
    df[["country", "size", "year", "value"]].sort_values(["size", "country"]).to_csv(
        OUT / "eurostat_ai_adoption_size_distribution.csv", index=False
    )


def round_coords(coords):
    if isinstance(coords[0], (int, float)):
        return [round(coords[0], 3), round(coords[1], 3)]
    return [round_coords(c) for c in coords]


def ring_area(ring):
    return sum(x1 * y2 - x2 * y1 for (x1, y1), (x2, y2) in zip(ring, ring[1:])) / 2


def d3_winding(polygon):
    # d3 wants outer rings clockwise, the opposite of GeoJSON.
    return [ring if (ring_area(ring) < 0) == (i == 0) else ring[::-1] for i, ring in enumerate(polygon)]


def in_box(polygon):
    west, south, east, north = EUROPE_BOX
    lons = [p[0] for p in polygon[0]]
    lats = [p[1] for p in polygon[0]]
    return min(lons) <= east and max(lons) >= west and min(lats) <= north and max(lats) >= south


def europe_map():
    world = json.loads((RAW / "gisco_countries_60m.geojson").read_text())
    names = {**COUNTRIES, "NO": "Norway"}
    features = []
    for f in world["features"]:
        geometry = f["geometry"]
        polygons = geometry["coordinates"] if geometry["type"] == "MultiPolygon" else [geometry["coordinates"]]
        polygons = [d3_winding(p) for p in polygons if in_box(p)]
        if not polygons:
            continue
        code = f["properties"]["CNTR_ID"]
        features.append({
            "type": "Feature",
            "properties": {"id": code, "name": names.get(code, f["properties"]["NAME_ENGL"])},
            "geometry": {"type": "MultiPolygon", "coordinates": round_coords(polygons)},
        })
    (OUT / "europe_countries.geojson").write_text(json.dumps({"type": "FeatureCollection", "features": features}, separators=(",", ":")))


def main():
    download()
    adoption_by_industry()
    size_distribution()
    europe_map()
    print("Done")


if __name__ == "__main__":
    main()
