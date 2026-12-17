"""Download the raw datasets and build the small CSV files used by the charts.

Run from the repository root:
    python scripts/prepare_data.py
"""

from pathlib import Path
from urllib.request import urlretrieve

import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"
OUT = ROOT / "data"

SOURCES = {
    "job_exposure.csv": "https://huggingface.co/datasets/Anthropic/EconomicIndex/resolve/main/labor_market_impacts/job_exposure.csv",
    "isoc_eb_ai.tsv.gz": "https://ec.europa.eu/eurostat/api/dissemination/sdmx/2.1/data/isoc_eb_ai?format=TSV&compressed=true",
    "ilo_gai.csv": "https://rplumber.ilo.org/data/indicator/?id=EMP_TEMP_SEX_GAI_NB_A&format=.csv",
}

EU_NAMES = {
    "EU27_2020": "EU-27", "AT": "Austria", "BE": "Belgium", "BG": "Bulgaria", "CY": "Cyprus",
    "CZ": "Czechia", "DE": "Germany", "DK": "Denmark", "EE": "Estonia", "EL": "Greece",
    "ES": "Spain", "FI": "Finland", "FR": "France", "HR": "Croatia", "HU": "Hungary",
    "IE": "Ireland", "IT": "Italy", "LT": "Lithuania", "LU": "Luxembourg", "LV": "Latvia",
    "MT": "Malta", "NL": "Netherlands", "NO": "Norway", "PL": "Poland", "PT": "Portugal",
    "RO": "Romania", "SE": "Sweden", "SI": "Slovenia", "SK": "Slovakia",
}

# Countries shown in the grouped bar chart (enterprise size comparison) and the
# stacked bar chart (number of AI technologies used)
SIZE_COUNTRIES = ["EU27_2020", "DK", "FI", "SE", "NL", "DE", "FR", "IT", "ES", "PL", "RO"]
SIZE_LABELS = {"10-49": "Small (10-49)", "50-249": "Medium (50-249)", "GE250": "Large (250+)"}

# AI technologies enterprises can use (Eurostat indicator -> label)
TECHNOLOGIES = {
    "E_AI_TTM": "Text mining",
    "E_AI_TNLG": "Writing text or code (language generation)",
    "E_AI_TSR": "Speech recognition",
    "E_AI_TPA": "Workflow automation and decision support",
    "E_AI_TML": "Machine learning for data analysis",
    "E_AI_TIR": "Image recognition",
    "E_AI_TAR": "Autonomous robots and vehicles",
}

ILO_COUNTRIES = {
    "CHE": "Switzerland", "GBR": "United Kingdom", "FRA": "France", "CZE": "Czechia",
    "URY": "Uruguay", "BRA": "Brazil", "MEX": "Mexico", "THA": "Thailand", "IDN": "Indonesia",
    "LKA": "Sri Lanka", "EGY": "Egypt", "PAK": "Pakistan", "NGA": "Nigeria", "BGD": "Bangladesh",
}
WAFFLE_COUNTRY = "FRA"

# Ordered from no exposure to highest exposure
EXPOSURE = {
    "GAI_GRADIENT_X": "Not exposed",
    "GAI_GRADIENT_5": "Minimal",
    "GAI_GRADIENT_1": "Gradient 1 (low)",
    "GAI_GRADIENT_2": "Gradient 2 (moderate)",
    "GAI_GRADIENT_3": "Gradient 3 (significant)",
    "GAI_GRADIENT_4": "Gradient 4 (highest)",
}


# US Standard Occupational Classification major groups (first two digits of occ_code)
SOC_GROUPS = {
    "11": "Management", "13": "Business and finance", "15": "Computer and math",
    "17": "Architecture and engineering", "19": "Science", "21": "Community and social service",
    "23": "Legal", "25": "Education and library", "27": "Arts, design and media",
    "29": "Healthcare professionals", "31": "Healthcare support", "33": "Protective service",
    "35": "Food service", "37": "Building maintenance", "39": "Personal care",
    "41": "Sales", "43": "Office and administrative", "45": "Farming and forestry",
    "47": "Construction", "49": "Installation and repair", "51": "Production",
    "53": "Transportation",
}


def download():
    RAW.mkdir(parents=True, exist_ok=True)
    for name, url in SOURCES.items():
        path = RAW / name
        if not path.exists():
            print(f"Downloading {name}")
            urlretrieve(url, path)


def anthropic_top_occupations():
    df = pd.read_csv(RAW / "job_exposure.csv")
    top = df.nlargest(15, "observed_exposure")[["title", "observed_exposure"]]
    top.to_csv(OUT / "job_exposure_top15.csv", index=False)


def anthropic_all_occupations():
    df = pd.read_csv(RAW / "job_exposure.csv")
    df["group"] = df.occ_code.str[:2].map(SOC_GROUPS)
    df[["title", "group", "observed_exposure"]].to_csv(OUT / "job_exposure_all.csv", index=False)


def load_eurostat():
    df = pd.read_csv(RAW / "isoc_eb_ai.tsv.gz", sep="\t", compression="gzip")
    key = df.columns[0]
    dims = key.split("\\")[0].split(",")
    df[dims] = df[key].str.split(",", expand=True)
    df = df.drop(columns=key).melt(id_vars=dims, var_name="year", value_name="value")
    df["year"] = df["year"].str.strip().astype(int)
    # Values look like "12.34 " or ": " (missing), sometimes with a flag letter
    df["value"] = pd.to_numeric(df["value"].str.extract(r"([\d.]+)")[0], errors="coerce")
    # Share of enterprises (%), all indicators
    return df[df.unit == "PC_ENT"]


def eurostat_heatmap(df):
    # Enterprises using at least one AI technology
    df = df[df.indic_is == "E_AI_TANY"]
    heat = df[(df.size_emp == "GE10") & df.geo.isin(EU_NAMES)].copy()
    heat["country"] = heat.geo.map(EU_NAMES)
    heat = heat[["country", "year", "value"]].sort_values(["country", "year"])
    heat.to_csv(OUT / "eurostat_ai_adoption_by_year.csv", index=False)


def eurostat_by_size(df):
    df = df[df.indic_is == "E_AI_TANY"]
    latest = df.year.max()
    size = df[(df.year == latest) & df.geo.isin(SIZE_COUNTRIES) & df.size_emp.isin(SIZE_LABELS)].copy()
    size["country"] = size.geo.map(EU_NAMES)
    size["size"] = size.size_emp.map(SIZE_LABELS)
    size["year"] = latest
    size = size[["country", "size", "year", "value"]].dropna()
    size.to_csv(OUT / "eurostat_ai_adoption_by_size.csv", index=False)


def eurostat_technologies(df):
    # EU-27, all enterprises with 10 or more employees, latest year
    tech = df[(df.size_emp == "GE10") & (df.geo == "EU27_2020") & df.indic_is.isin(TECHNOLOGIES)]
    tech = tech[tech.year == tech.year.max()].copy()
    tech["technology"] = tech.indic_is.map(TECHNOLOGIES)
    tech = tech[["technology", "year", "value"]].dropna().sort_values("value", ascending=False)
    tech.round(2).to_csv(OUT / "eurostat_ai_technologies.csv", index=False)


def eurostat_breadth(df):
    # Among enterprises that use AI, the share using 1, 2 or 3+ technologies.
    # Eurostat gives each of "any", "2 or more" and "3 or more" as % of all enterprises.
    wide = (
        df[(df.size_emp == "GE10") & df.geo.isin(SIZE_COUNTRIES) & df.indic_is.isin(["E_AI_TANY", "E_AI_TGE2", "E_AI_TGE3"])]
        .pivot_table(index=["geo", "year"], columns="indic_is", values="value")
        .dropna()
        .reset_index()
    )
    wide = wide[wide.year == wide.year.max()]
    wide["country"] = wide.geo.map(EU_NAMES)
    wide["users"] = wide.E_AI_TANY
    shares = {
        "1 technology": wide.E_AI_TANY - wide.E_AI_TGE2,
        "2 technologies": wide.E_AI_TGE2 - wide.E_AI_TGE3,
        "3 or more": wide.E_AI_TGE3,
    }
    rows = [
        wide[["country", "year", "users"]].assign(breadth=label, share=value / wide.E_AI_TANY * 100)
        for label, value in shares.items()
    ]
    out = pd.concat(rows)
    out.round(2).to_csv(OUT / "eurostat_ai_breadth.csv", index=False)


def ilo_shares(df):
    # In some countries (e.g. Italy, Germany) the categories overlap and add up to more
    # than the total, so we keep only country-years where they add up to the total
    totals = df[df.classif1 == "GAI_GRADIENT_TOTAL"].set_index(["ref_area", "sex", "time"]).obs_value
    df = df[df.classif1.isin(EXPOSURE)].copy()
    sums = df.groupby(["ref_area", "sex", "time"]).obs_value.sum()
    consistent = ((sums / totals - 1).abs() < 0.005).groupby(level=["ref_area", "time"]).all()
    keep = consistent[consistent].index
    df = df[df.set_index(["ref_area", "time"]).index.isin(keep)]
    df["category"] = df.classif1.map(EXPOSURE)
    df["share"] = df.obs_value / df.groupby(["ref_area", "sex", "time"]).obs_value.transform("sum") * 100
    return df


def ilo_by_country(df):
    total = df[(df.sex == "SEX_T") & df.ref_area.isin(ILO_COUNTRIES)]
    latest = total.groupby("ref_area").time.transform("max")
    total = total[total.time == latest].copy()
    total["country"] = total.ref_area.map(ILO_COUNTRIES)
    total = total[["country", "time", "category", "share"]].rename(columns={"time": "year"})
    total.round(2).to_csv(OUT / "ilo_exposure_by_country.csv", index=False)


def ilo_by_sex(df):
    country = df[(df.ref_area == WAFFLE_COUNTRY) & df.sex.isin(["SEX_F", "SEX_M"])]
    country = country[country.time == country.time.max()].copy()
    country["country"] = ILO_COUNTRIES[WAFFLE_COUNTRY]
    country["sex"] = country.sex.map({"SEX_F": "Women", "SEX_M": "Men"})
    country = country[["country", "sex", "time", "category", "share"]].rename(columns={"time": "year"})
    country.round(2).to_csv(OUT / "ilo_exposure_by_sex.csv", index=False)


def main():
    download()
    anthropic_top_occupations()
    anthropic_all_occupations()
    eurostat = load_eurostat()
    eurostat_heatmap(eurostat)
    eurostat_by_size(eurostat)
    eurostat_technologies(eurostat)
    eurostat_breadth(eurostat)
    ilo = ilo_shares(pd.read_csv(RAW / "ilo_gai.csv"))
    ilo_by_country(ilo)
    ilo_by_sex(ilo)
    print("Done")


if __name__ == "__main__":
    main()
