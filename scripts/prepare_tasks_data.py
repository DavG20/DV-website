"""Builds the data for the tasks page.

- WORKBank (Stanford SALT): Human Agency Scale ratings from workers and AI experts.
- Anthropic Economic Index, June 2026 release: work activities, occupation groups,
  collaboration patterns and time estimates (May 2026).
- GPTs are GPTs (Eloundou et al., 2024): LLM exposure for each O*NET occupation.
- Country figures for the Europe map; borders come from data/europe_countries.geojson
  (built by scripts/prepare_adoption_data.py).

Run from the repo root: python scripts/prepare_tasks_data.py
The first run downloads about 300 MB of raw files into data/raw/ (not committed).

occupation_gpt_exposure.csv is shared with the jobs page; scripts/prepare_jobs_pressure_data.py
writes it too.
"""

from pathlib import Path
from urllib.request import urlretrieve

import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"
OUT = ROOT / "data"

AEI = "https://huggingface.co/datasets/Anthropic/EconomicIndex/resolve/main/release_2026_06_26/data/{}"
WORKBANK = "https://huggingface.co/datasets/SALT-NLP/WORKBank/resolve/main/{}"
SOURCES = {
    # Chat conversations (the release names this file after the chat product)
    "aei_chat_2026-06-26.csv": AEI.format("aei_claude_ai_2026-06-26.csv"),
    "aei_1p_api_2026-06-26.csv": AEI.format("aei_1p_api_2026-06-26.csv"),
    "workbank_worker_desires.csv": WORKBANK.format("worker_data/domain_worker_desires.csv"),
    "workbank_expert_ratings.csv": WORKBANK.format("expert_ratings/expert_rated_technological_capability.csv"),
    "gpts_occ_level.csv": "https://raw.githubusercontent.com/openai/GPTs-are-GPTs/main/data/occ_level.csv",
}

# The release has April and May 2026; the page shows May.
MONTH = "2026-05-01"

# Conversations under this share (%) are left out of the circle packing.
MIN_ACTIVITY_SHARE = 0.1

# Human Agency Scale levels. H1-H2 count as automation, H3-H5 as augmentation (our grouping).
HAS_LEVELS = {
    1: ("H1", "AI works alone", "AI agent handles the task entirely on its own", "Automation"),
    2: ("H2", "AI with a little human input", "AI agent needs minimal human input to perform well", "Automation"),
    3: ("H3", "Equal partnership", "AI agent and human work together as equals", "Augmentation"),
    4: ("H4", "AI needs human input", "AI agent needs human input to complete the task", "Augmentation"),
    5: ("H5", "Human stays in charge", "AI agent cannot work without continuous human involvement", "Augmentation"),
}

COLLABORATION_PATTERNS = {
    "directive": ("Directive", "Automation"),
    "feedback_loop": ("Feedback loop", "Automation"),
    "task_iteration": ("Task iteration", "Augmentation"),
    "learning": ("Learning", "Augmentation"),
    "validation": ("Validation", "Augmentation"),
    "none": ("None", "None"),
}

# European countries on the map: ISO 3166 alpha-3 code in the Economic Index -> id and name
# in data/europe_countries.geojson (Eurostat GISCO, which uses EL for Greece and UK for the United Kingdom).
EUROPE = {
    "ALB": ("AL", "Albania"), "AUT": ("AT", "Austria"), "BEL": ("BE", "Belgium"), "BGR": ("BG", "Bulgaria"),
    "BIH": ("BA", "Bosnia and Herzegovina"), "BLR": ("BY", "Belarus"), "CHE": ("CH", "Switzerland"),
    "CYP": ("CY", "Cyprus"), "CZE": ("CZ", "Czechia"), "DEU": ("DE", "Germany"), "DNK": ("DK", "Denmark"),
    "ESP": ("ES", "Spain"), "EST": ("EE", "Estonia"), "FIN": ("FI", "Finland"), "FRA": ("FR", "France"),
    "GBR": ("UK", "United Kingdom"), "GRC": ("EL", "Greece"), "HRV": ("HR", "Croatia"), "HUN": ("HU", "Hungary"),
    "IRL": ("IE", "Ireland"), "ISL": ("IS", "Iceland"), "ITA": ("IT", "Italy"), "LTU": ("LT", "Lithuania"),
    "LUX": ("LU", "Luxembourg"), "LVA": ("LV", "Latvia"), "MDA": ("MD", "Moldova"), "MKD": ("MK", "North Macedonia"),
    "MLT": ("MT", "Malta"), "MNE": ("ME", "Montenegro"), "NLD": ("NL", "Netherlands"), "NOR": ("NO", "Norway"),
    "POL": ("PL", "Poland"), "PRT": ("PT", "Portugal"), "ROU": ("RO", "Romania"), "RUS": ("RU", "Russia"),
    "SRB": ("RS", "Serbia"), "SVK": ("SK", "Slovakia"), "SVN": ("SI", "Slovenia"), "SWE": ("SE", "Sweden"),
    "TUR": ("TR", "Turkey"), "UKR": ("UA", "Ukraine"),
}

# BLS SOC 2018 major groups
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


def write(df, name, compact=False):
    # compact: %g writes 99 rather than 99.0
    df.to_csv(OUT / name, index=False, float_format="%g" if compact else None)


def download():
    RAW.mkdir(parents=True, exist_ok=True)
    for name, url in SOURCES.items():
        path = RAW / name
        if not path.exists():
            print(f"Downloading {name}")
            urlretrieve(url, path)


def read_aei(name):
    # All geographies for the chosen month, one row per metric value.
    df = pd.read_csv(RAW / name, usecols=["date_start", "geo_id", "geo_level", "category_name", "hierarchy_level",
                                          "metric_id", "value", "node_name", "node_external_id"])
    return df[df.date_start == MONTH]


def metrics(df, category, level):
    # One row per node, in the order nodes first appear in the raw file (keeps ties stable).
    df = df[(df.category_name == category) & (df.hierarchy_level == level)]
    order = df[df.metric_id == "pct"].node_external_id.drop_duplicates()
    wide = df.pivot_table(index=["node_external_id", "node_name"], columns="metric_id", values="value").reset_index()
    return wide.set_index("node_external_id").loc[order].reset_index()


def dominant_rating(df):
    # Most common Human Agency Scale rating per task; a tie goes to the lower level.
    counts = df.groupby(["Task ID", "Human Agency Scale Rating"]).size().unstack(fill_value=0)
    return counts.idxmax(axis=1)


def human_agency_scale():
    workers = pd.read_csv(RAW / "workbank_worker_desires.csv")
    experts = pd.read_csv(RAW / "workbank_expert_ratings.csv")
    # Compare on the same tasks: those that workers rated.
    experts = experts[experts["Task ID"].isin(workers["Task ID"])]

    rows = []
    for rater, df in [("Workers", workers), ("Experts", experts)]:
        ratings = dominant_rating(df)
        for level, (code, label, description, mode) in HAS_LEVELS.items():
            tasks = int((ratings == level).sum())
            rows.append({
                "rater": rater, "level": code, "label": label, "description": description, "mode": mode,
                "tasks": tasks, "share": round(tasks / len(ratings) * 100, 2),
            })
    write(pd.DataFrame(rows), "workbank_human_agency_scale.csv")


def work_activities(chat):
    # Intermediate Work Activities (level 2) inside their Generalized Work Activity (level 3).
    iwa = metrics(chat, "onet", 2)
    gwa = metrics(chat, "onet", 3)[["node_external_id", "node_name"]]
    gwa_names = dict(zip(gwa.node_external_id, gwa.node_name))

    # IWA ids look like 4.A.1.a.1.I04; the parent GWA is 4.A.1.a.1.
    iwa["activity_group"] = iwa.node_external_id.str.rsplit(".", n=1).str[0].map(gwa_names)
    df = iwa.rename(columns={"node_name": "activity", "pct": "share",
                             "collaboration_bucket_automation_pct": "automation_pct"})
    df = df[df.share >= MIN_ACTIVITY_SHARE].sort_values("share", ascending=False, kind="stable")
    write(df[["activity_group", "activity", "share", "automation_pct"]], "tasks_work_activities.csv", compact=True)


def occupation_groups(chat, api):
    # SOC major groups (level 1), chat next to the API.
    columns = {"pct": "share", "collaboration_bucket_automation_pct": "automation"}
    c = metrics(chat, "soc_occupation", 1)
    a = metrics(api, "soc_occupation", 1)

    df = c[["node_external_id", "node_name", "pct", "collaboration_bucket_automation_pct",
            "human_only_time_mean", "human_with_ai_time_mean"]].merge(
        a[["node_external_id", "pct", "collaboration_bucket_automation_pct"]],
        on="node_external_id", suffixes=("_chat", "_api"),
    )
    df = df.rename(columns={
        "node_name": "occupation_group",
        "node_external_id": "soc_code",
        "collaboration_bucket_automation_pct_chat": "chat_automation",
        "collaboration_bucket_automation_pct_api": "api_automation",
        "pct_chat": "chat_share",
        "pct_api": "api_share",
        "human_only_time_mean": "hours_without_ai",
        "human_with_ai_time_mean": "minutes_with_ai",
    })
    # Major groups come as "11"; write them as SOC codes ("11-0000").
    df = df[df.soc_code.isin(SOC_GROUPS)].sort_values("soc_code").copy()
    df["occupation_group"] = df.soc_code.map(SOC_GROUPS)
    df["soc_code"] = df.soc_code + "-0000"
    write(df[["occupation_group", "soc_code", "chat_automation", "api_automation", "chat_share",
              "api_share", "hours_without_ai", "minutes_with_ai"]], "tasks_by_occupation_group.csv", compact=True)


def collaboration_patterns(chat, api):
    rows = []
    for platform, df in [("Chat", chat), ("API", api)]:
        overall = df[df.category_name == "overall"].set_index("metric_id")["value"]
        for key, (pattern, mode) in COLLABORATION_PATTERNS.items():
            rows.append({"platform": platform, "pattern": pattern, "mode": mode,
                         "share": overall[f"collaboration_{key}_pct"]})
    write(pd.DataFrame(rows), "tasks_collaboration_patterns.csv")


def country_usage(chat):
    # One row per European country: how conversations split, and how much the country uses AI.
    # Countries below the release's sample floor are not published; the map shows them as "no data".
    df = chat[(chat.geo_level == "country") & (chat.category_name == "overall") & chat.geo_id.isin(EUROPE)]
    df = df.pivot_table(index="geo_id", columns="metric_id", values="value").reset_index()
    df["map_id"] = df.geo_id.map(lambda code: EUROPE[code][0])
    df["country"] = df.geo_id.map(lambda code: EUROPE[code][1])
    df = df.rename(columns={
        "collaboration_bucket_automation_pct": "automation_pct",
        "collaboration_bucket_augmentation_pct": "augmentation_pct",
        "use_case_work_pct": "work_pct",
        "usage_per_capita_index": "usage_index",
    })
    write(df.sort_values("country")[["country", "map_id", "automation_pct", "augmentation_pct", "work_pct", "usage_index"]],
          "tasks_country_usage.csv", compact=True)


def gpt_exposure():
    # Share of an occupation's tasks exposed to LLMs: E1 + 0.5 * E2 (the paper's "beta").
    # round_trip parses each number exactly as written, so Python's round() then gives the same
    # last digit as the published file (e.g. 0.5375 -> 0.537, 0.4875 -> 0.488).
    df = pd.read_csv(RAW / "gpts_occ_level.csv", float_precision="round_trip")
    df = df.rename(columns={"O*NET-SOC Code": "onet_soc_code", "Title": "occupation"})
    major = df.onet_soc_code.str[:2]
    df["soc_major_code"] = major + "-0000"
    df["occupation_group"] = major.map(SOC_GROUPS)
    df["exposure_human"] = df.human_rating_beta.map(lambda v: round(v, 3))
    df["exposure_gpt4"] = df.dv_rating_beta.map(lambda v: round(v, 3))
    write(df[["onet_soc_code", "occupation", "soc_major_code", "occupation_group", "exposure_human", "exposure_gpt4"]],
          "occupation_gpt_exposure.csv")


def main():
    download()
    human_agency_scale()
    chat_all = read_aei("aei_chat_2026-06-26.csv")
    chat = chat_all[chat_all.geo_id == "GLOBAL"]
    api = read_aei("aei_1p_api_2026-06-26.csv")
    api = api[api.geo_id == "GLOBAL"]
    work_activities(chat)
    occupation_groups(chat, api)
    collaboration_patterns(chat, api)
    country_usage(chat_all)
    gpt_exposure()
    print("Done")


if __name__ == "__main__":
    main()
