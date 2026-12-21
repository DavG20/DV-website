"""Builds the data for the careers page.

IMF AI Preparedness Index (2023) and OWID's share of AI job postings (Lightcast / AI Index).

Run from the repo root: python scripts/prepare_careers_data.py
"""

import json
from pathlib import Path
from urllib.request import Request, urlopen

import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"
OUT = ROOT / "data"

IMF = "https://www.imf.org/external/datamapper/api/v1/{}"

SOURCES = {
    "imf_AI_PI.json": IMF.format("AI_PI"),
    "imf_DI.json": IMF.format("DI"),
    "imf_HCLMP.json": IMF.format("HCLMP"),
    "imf_IEI.json": IMF.format("IEI"),
    "imf_RE.json": IMF.format("RE"),
    "owid_ai_job_postings.csv": "https://ourworldindata.org/grapher/share-artificial-intelligence-job-postings.csv?v=1&csvType=full&useColumnShortNames=true",
}

# Most countries start in 2018
AI_POSTINGS_FROM = 2018

# EU members plus five large economies for comparison
IMF_COUNTRIES = {
    "AUT": "Austria", "BEL": "Belgium", "BGR": "Bulgaria", "HRV": "Croatia", "CYP": "Cyprus",
    "CZE": "Czechia", "DNK": "Denmark", "EST": "Estonia", "FIN": "Finland", "FRA": "France",
    "DEU": "Germany", "GRC": "Greece", "HUN": "Hungary", "IRL": "Ireland", "ITA": "Italy",
    "LVA": "Latvia", "LTU": "Lithuania", "LUX": "Luxembourg", "MLT": "Malta", "NLD": "Netherlands",
    "POL": "Poland", "PRT": "Portugal", "ROU": "Romania", "SVK": "Slovakia", "SVN": "Slovenia",
    "ESP": "Spain", "SWE": "Sweden",
    "USA": "United States", "GBR": "United Kingdom", "CHN": "China", "JPN": "Japan", "IND": "India",
}
IMF_REFERENCE = {"USA", "GBR", "CHN", "JPN", "IND"}
PILLARS = {
    "DI": "Digital infrastructure",
    "HCLMP": "Human capital and labor policies",
    "IEI": "Innovation and economic integration",
    "RE": "Regulation and ethics",
}


def download():
    RAW.mkdir(parents=True, exist_ok=True)
    for name, url in SOURCES.items():
        path = RAW / name
        if not path.exists():
            print(f"Downloading {name}")
            # OWID refuses Python's default User-Agent, so send our own.
            request = Request(url, headers={"User-Agent": "DV-website-data-prep"})
            with urlopen(request) as response:
                path.write_bytes(response.read())


def imf_preparedness():
    def values(indicator):
        data = json.loads((RAW / f"imf_{indicator}.json").read_text())
        return {iso: v.get("2023") for iso, v in data["values"][indicator].items()}

    total = values("AI_PI")
    pillars = {key: values(key) for key in PILLARS}
    rows = []
    for iso, name in IMF_COUNTRIES.items():
        if total.get(iso) is None:
            continue
        row = {"country": name, "reference": iso in IMF_REFERENCE, "index": total[iso]}
        for key, label in PILLARS.items():
            row[label] = pillars[key].get(iso)
        rows.append(row)
    df = pd.DataFrame(rows).sort_values("index", ascending=False)
    df.round(4).to_csv(OUT / "imf_ai_preparedness.csv", index=False)


def ai_job_postings():
    df = pd.read_csv(RAW / "owid_ai_job_postings.csv")
    df = df[df.year >= AI_POSTINGS_FROM].rename(columns={"entity": "country", "ai_job_postings_share": "share"})
    df[["country", "year", "share"]].round(2).sort_values(["country", "year"]).to_csv(
        OUT / "owid_ai_job_postings.csv", index=False
    )


def main():
    download()
    ai_job_postings()
    imf_preparedness()
    print("Done")


if __name__ == "__main__":
    main()
