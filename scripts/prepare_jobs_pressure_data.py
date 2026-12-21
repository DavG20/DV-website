"""Download the raw data for the "Jobs under pressure" section of the jobs page (pages/jobs.html)
and build the three CSV files its charts load.

Charts and their data (js/jobs.js, sections 4 to 6):
- Line chart, AI adoption by EU firms 2021-2025  -> eurostat_ai_adoption_by_year.csv
- Scatter plot, exposure of 923 occupations       -> occupation_gpt_exposure.csv
- Ridgeline, AI-skill job postings by country     -> owid_ai_job_postings.csv

Sources:
- Eurostat isoc_eb_ai, artificial intelligence in enterprises (enterprises with 10+ employees)
- Eloundou, Manning, Mishkin and Rock (2024), "GPTs are GPTs", Science (MIT license), occ_level.csv
- Our World in Data: share of job postings that require AI skills (Lightcast via the AI Index Report)

The same CSVs are also used elsewhere on the site, and other scripts build them too:
occupation_gpt_exposure.csv in prepare_tasks_data.py, owid_ai_job_postings.csv in
prepare_careers_data.py. All of them give identical files.

Run from the repository root:
    python scripts/prepare_jobs_pressure_data.py
To write the CSVs to another folder instead of data/:
    python scripts/prepare_jobs_pressure_data.py <output folder>
"""

import sys
from pathlib import Path
from urllib.request import Request, urlopen

import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"
OUT = ROOT / "data"

SOURCES = {
    "isoc_eb_ai.tsv.gz": "https://ec.europa.eu/eurostat/api/dissemination/sdmx/2.1/data/isoc_eb_ai?format=TSV&compressed=true",
    "gpts_occ_level.csv": "https://raw.githubusercontent.com/openai/GPTs-are-GPTs/main/data/occ_level.csv",
    "owid_ai_job_postings.csv": "https://ourworldindata.org/grapher/share-artificial-intelligence-job-postings.csv?v=1&csvType=full&useColumnShortNames=true",
}

# Eurostat: % of enterprises with 10+ employees that use at least one AI technology
INDICATOR = "E_AI_TANY"
UNIT = "PC_ENT"
SIZE = "GE10"

# EU members, the EU-27 average and Norway (Eurostat geo codes)
COUNTRIES = {
    "EU27_2020": "EU-27", "AT": "Austria", "BE": "Belgium", "BG": "Bulgaria", "CY": "Cyprus",
    "CZ": "Czechia", "DE": "Germany", "DK": "Denmark", "EE": "Estonia", "EL": "Greece",
    "ES": "Spain", "FI": "Finland", "FR": "France", "HR": "Croatia", "HU": "Hungary",
    "IE": "Ireland", "IT": "Italy", "LT": "Lithuania", "LU": "Luxembourg", "LV": "Latvia",
    "MT": "Malta", "NL": "Netherlands", "NO": "Norway", "PL": "Poland", "PT": "Portugal",
    "RO": "Romania", "SE": "Sweden", "SI": "Slovenia", "SK": "Slovakia",
}

# Most countries in the AI job postings data start in 2018
AI_POSTINGS_FROM = 2018

# SOC 2018 major groups (military, 55-0000, is left out)
SOC_GROUPS = {
    "11": "Management",
    "13": "Business and Financial Operations",
    "15": "Computer and Mathematical",
    "17": "Architecture and Engineering",
    "19": "Life, Physical, and Social Science",
    "21": "Community and Social Service",
    "23": "Legal",
    "25": "Educational Instruction and Library",
    "27": "Arts, Design, Entertainment, Sports, and Media",
    "29": "Healthcare Practitioners and Technical",
    "31": "Healthcare Support",
    "33": "Protective Service",
    "35": "Food Preparation and Serving Related",
    "37": "Building and Grounds Cleaning and Maintenance",
    "39": "Personal Care and Service",
    "41": "Sales and Related",
    "43": "Office and Administrative Support",
    "45": "Farming, Fishing, and Forestry",
    "47": "Construction and Extraction",
    "49": "Installation, Maintenance, and Repair",
    "51": "Production",
    "53": "Transportation and Material Moving",
}


def download():
    RAW.mkdir(parents=True, exist_ok=True)
    for name, url in SOURCES.items():
        path = RAW / name
        if not path.exists():
            print(f"Downloading {name}")
            # Our World in Data refuses Python's default user agent
            request = Request(url, headers={"User-Agent": "Mozilla/5.0"})
            with urlopen(request) as response:
                path.write_bytes(response.read())


# --- 1. Line chart: AI adoption by EU enterprises over time ---------------------------------------
def adoption_by_year():
    df = pd.read_csv(RAW / "isoc_eb_ai.tsv.gz", sep="\t", compression="gzip")
    # The first column packs all dimensions, e.g. "freq,size_emp,indic_is,unit,geo\TIME_PERIOD"
    key = df.columns[0]
    dims = key.split("\\")[0].split(",")
    df[dims] = df[key].str.split(",", expand=True)
    df = df.drop(columns=key).melt(id_vars=dims, var_name="year", value_name="value")
    df["year"] = df["year"].str.strip().astype(int)
    # Values look like "12.34 " or ": " (missing), sometimes with a flag letter
    df["value"] = pd.to_numeric(df["value"].str.extract(r"([\d.]+)")[0], errors="coerce")

    df = df[(df.indic_is == INDICATOR) & (df.unit == UNIT) & (df.size_emp == SIZE) & df.geo.isin(COUNTRIES)]
    df = df.assign(country=df.geo.map(COUNTRIES))
    # No survey in 2022: those years have no value and are left out
    df = df.dropna(subset=["value"])
    df[["country", "year", "value"]].sort_values(["country", "year"]).to_csv(
        OUT / "eurostat_ai_adoption_by_year.csv", index=False)


# --- 2. Scatter plot: occupation exposure rated by people and by GPT-4 -----------------------------
def gpt_exposure():
    """Beta exposure (E1 + 0.5 * E2) per O*NET occupation, rated by humans and by GPT-4."""
    df = pd.read_csv(RAW / "gpts_occ_level.csv")
    df = df.rename(columns={
        "O*NET-SOC Code": "onet_soc_code",
        "Title": "occupation",
        "human_rating_beta": "exposure_human",
        "dv_rating_beta": "exposure_gpt4",
    })
    major = df.onet_soc_code.str[:2]
    df = df[major.isin(SOC_GROUPS)].copy()
    df["soc_major_code"] = df.onet_soc_code.str[:2] + "-0000"
    df["occupation_group"] = df.onet_soc_code.str[:2].map(SOC_GROUPS)
    # Python's round() rounds the exact stored value (pandas .round(3) can differ in the last digit)
    for col in ["exposure_human", "exposure_gpt4"]:
        df[col] = df[col].map(lambda v: round(v, 3))
    cols = ["onet_soc_code", "occupation", "soc_major_code", "occupation_group", "exposure_human", "exposure_gpt4"]
    df[cols].to_csv(OUT / "occupation_gpt_exposure.csv", index=False)


# --- 3. Ridgeline: share of job postings asking for AI skills, per country and year ----------------
def ai_job_postings():
    df = pd.read_csv(RAW / "owid_ai_job_postings.csv")
    df = df[df.year >= AI_POSTINGS_FROM].rename(columns={"entity": "country", "ai_job_postings_share": "share"})
    df[["country", "year", "share"]].round(2).sort_values(["country", "year"]).to_csv(
        OUT / "owid_ai_job_postings.csv", index=False)


def main():
    global OUT
    if len(sys.argv) > 1:
        OUT = Path(sys.argv[1])
        OUT.mkdir(parents=True, exist_ok=True)
    download()
    adoption_by_year()
    gpt_exposure()
    ai_job_postings()
    print("Done")


if __name__ == "__main__":
    main()
