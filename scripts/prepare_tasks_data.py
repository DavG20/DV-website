"""Download the raw data for the tasks page (pages/tasks.html) and build its CSV files.

Sources:
- Anthropic Economic Index, June 2026 release (Claude.ai chats and 1P API, May 2026), CC-BY
  https://huggingface.co/datasets/Anthropic/EconomicIndex/tree/main/release_2026_06_26
- WORKBank, Shao et al. (2025), "Future of Work with AI Agents", Stanford University
  https://huggingface.co/datasets/SALT-NLP/WORKBank
- Eloundou, Manning, Mishkin and Rock (2024), "GPTs are GPTs", Science (MIT license)
  https://github.com/openai/GPTs-are-GPTs

Outputs (in data/):
- tasks_collaboration_patterns.csv   pie charts: how people work with Claude, chat vs API
- workbank_human_agency_scale.csv    pie charts: Human Agency Scale, workers vs experts
- tasks_work_activities.csv          circle packing: O*NET work activities in Claude.ai chats
- tasks_by_occupation_group.csv      automation share, usage share and time saved per occupation group
- occupation_gpt_exposure.csv        beeswarm: exposure of each O*NET occupation to language models

Run from the repository root:
    python scripts/prepare_tasks_data.py

The two Economic Index files are large (about 75 MB and 210 MB). They are downloaded once into
data/raw/, which git ignores.
"""

import sys
from pathlib import Path
from urllib.request import urlretrieve

import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"
OUT = ROOT / "data"

AEI = "https://huggingface.co/datasets/Anthropic/EconomicIndex/resolve/main/release_2026_06_26/data/{}"
WORKBANK = "https://huggingface.co/datasets/SALT-NLP/WORKBank/resolve/main/{}"

SOURCES = {
    "aei_claude_ai_2026-06-26.csv": AEI.format("aei_claude_ai_2026-06-26.csv"),
    "aei_1p_api_2026-06-26.csv": AEI.format("aei_1p_api_2026-06-26.csv"),
    "workbank_domain_worker_metadata.csv": WORKBANK.format("worker_data/domain_worker_metadata.csv"),
    "workbank_domain_worker_desires.csv": WORKBANK.format("worker_data/domain_worker_desires.csv"),
    "workbank_expert_rated_technological_capability.csv": WORKBANK.format(
        "expert_ratings/expert_rated_technological_capability.csv"
    ),
    "gpts_occ_level.csv": "https://raw.githubusercontent.com/openai/GPTs-are-GPTs/main/data/occ_level.csv",
}

# The release has April and May 2026; the page shows May
MONTH = "2026-05-01"

# Work activities used in less than this share of chats are left out of the circle packing
MIN_ACTIVITY_SHARE = 0.1

# Collaboration patterns in the Economic Index and the mode each belongs to
PATTERNS = {
    "directive": ("Directive", "Automation"),
    "feedback_loop": ("Feedback loop", "Automation"),
    "task_iteration": ("Task iteration", "Augmentation"),
    "learning": ("Learning", "Augmentation"),
    "validation": ("Validation", "Augmentation"),
    "none": ("None", "None"),
}

# WORKBank Human Agency Scale. Grouping H1-H2 as automation is our own.
HAS_LEVELS = {
    1: ("AI works alone", "AI agent handles the task entirely on its own", "Automation"),
    2: ("AI with a little human input", "AI agent needs minimal human input to perform well", "Automation"),
    3: ("Equal partnership", "AI agent and human work together as equals", "Augmentation"),
    4: ("AI needs human input", "AI agent needs human input to complete the task", "Augmentation"),
    5: ("Human stays in charge", "AI agent cannot work without continuous human involvement", "Augmentation"),
}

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
            urlretrieve(url, path)


def read_aei(name):
    """Global rows of one Economic Index file for the chosen month, as a long table."""
    df = pd.read_csv(RAW / name, dtype={"node_external_id": str})
    return df[(df.geo_level == "global") & (df.date_start == MONTH)]


def metric(df, category, level, metric_id):
    """One metric for every node of a category level, indexed by node id."""
    rows = df[(df.category_name == category) & (df.hierarchy_level == level) & (df.metric_id == metric_id)]
    return rows.set_index("node_external_id")["value"]


# --- 1. Collaboration patterns: Claude.ai vs API -------------------------------------------------
def collaboration_patterns(chat, api):
    rows = []
    for platform, df in [("Claude.ai", chat), ("API", api)]:
        overall = df[df.category_name == "overall"].set_index("metric_id")["value"]
        for key, (pattern, mode) in PATTERNS.items():
            rows.append({"platform": platform, "pattern": pattern, "mode": mode,
                         "share": overall[f"collaboration_{key}_pct"]})
    pd.DataFrame(rows).to_csv(OUT / "tasks_collaboration_patterns.csv", index=False)


# --- 2. Human Agency Scale: workers vs AI experts ------------------------------------------------
def human_agency_scale():
    """Counts tasks by their dominant (most common) Human Agency Scale rating.

    Follows the authors' analysis/human_agency_scale.ipynb: a worker's rating only counts for tasks
    of their own occupation, and ties go to the lowest level.
    """
    meta = pd.read_csv(RAW / "workbank_domain_worker_metadata.csv")
    workers = pd.read_csv(RAW / "workbank_domain_worker_desires.csv")
    experts = pd.read_csv(RAW / "workbank_expert_rated_technological_capability.csv")
    occ = "Occupation (O*NET-SOC Title)"
    rating = "Human Agency Scale Rating"

    # Each task belongs to the occupation first listed for it
    task_occ = workers.drop_duplicates("Task").set_index("Task")[occ]
    user_occ = meta.set_index("User ID")[occ]
    workers = workers[workers["User ID"].map(user_occ) == workers.Task.map(task_occ)]

    def dominant(df):
        counts = df.groupby(["Task", rating]).size().unstack(fill_value=0)
        counts = counts.reindex(columns=range(1, 6), fill_value=0)
        return counts.idxmax(axis=1)  # first maximum = lowest level on ties

    tasks = task_occ.index
    levels = {
        "Workers": dominant(workers).reindex(tasks).dropna(),
        "Experts": dominant(experts).reindex(tasks).dropna(),
    }
    rows = []
    for rater, dom in levels.items():
        counts = dom.value_counts()
        for level, (label, description, mode) in HAS_LEVELS.items():
            n = int(counts.get(level, 0))
            rows.append({"rater": rater, "level": f"H{level}", "label": label, "description": description,
                         "mode": mode, "tasks": n, "share": round(100 * n / len(dom), 2)})
    pd.DataFrame(rows).to_csv(OUT / "workbank_human_agency_scale.csv", index=False)


# --- 3. Work activities in Claude.ai chats --------------------------------------------------------
def work_activities(chat):
    """O*NET intermediate work activities (IWA) with their generalized work activity (GWA) group."""
    share = metric(chat, "onet", 2, "pct")
    automation = metric(chat, "onet", 2, "collaboration_bucket_automation_pct")
    iwa_names = chat[(chat.category_name == "onet") & (chat.hierarchy_level == 2)].drop_duplicates(
        "node_external_id").set_index("node_external_id")["node_name"]
    gwa_names = chat[(chat.category_name == "onet") & (chat.hierarchy_level == 3)].drop_duplicates(
        "node_external_id").set_index("node_external_id")["node_name"]

    df = pd.DataFrame({"share": share, "automation_pct": automation})
    df = df[df.share >= MIN_ACTIVITY_SHARE].dropna()
    # An IWA id is its GWA id plus ".Ixx", e.g. 4.A.1.a.1.I04 -> 4.A.1.a.1
    df["activity_group"] = df.index.str.rsplit(".", n=1).str[0].map(gwa_names)
    df["activity"] = df.index.map(iwa_names)
    # Largest first; ties keep the order of the source file
    df = df.sort_values("share", ascending=False, kind="stable")
    df[["activity_group", "activity", "share", "automation_pct"]].to_csv(
        OUT / "tasks_work_activities.csv", index=False, float_format="%g")


# --- 4. Occupation groups: automation, usage share and time saved ---------------------------------
def by_occupation_group(chat, api):
    def get(df, metric_id):
        return metric(df, "soc_occupation", 1, metric_id)

    df = pd.DataFrame({
        "claude_ai_automation": get(chat, "collaboration_bucket_automation_pct"),
        "api_automation": get(api, "collaboration_bucket_automation_pct"),
        "claude_ai_share": get(chat, "pct"),
        "api_share": get(api, "pct"),
        "hours_without_ai": get(chat, "human_only_time_mean"),
        "minutes_with_ai": get(chat, "human_with_ai_time_mean"),
    })
    # Major groups are labelled "11" or "11-0000" depending on the file
    df.index = df.index.str[:2]
    df = df.reindex(list(SOC_GROUPS))
    df.insert(0, "soc_code", [f"{code}-0000" for code in df.index])
    df.insert(0, "occupation_group", df.index.map(SOC_GROUPS))
    df.to_csv(OUT / "tasks_by_occupation_group.csv", index=False, float_format="%g")


# --- 5. GPTs are GPTs: occupation exposure ---------------------------------------------------------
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
    cols = ["onet_soc_code", "occupation", "soc_major_code", "occupation_group", "exposure_human", "exposure_gpt4"]
    # Python's round() rounds the exact stored value (pandas .round(3) can differ in the last digit)
    for col in ["exposure_human", "exposure_gpt4"]:
        df[col] = df[col].map(lambda v: round(v, 3))
    df[cols].to_csv(OUT / "occupation_gpt_exposure.csv", index=False)


def main():
    global OUT
    # Optional: python scripts/prepare_tasks_data.py <output folder>, to compare without overwriting data/
    if len(sys.argv) > 1:
        OUT = Path(sys.argv[1])
        OUT.mkdir(parents=True, exist_ok=True)
    download()
    chat = read_aei("aei_claude_ai_2026-06-26.csv")
    api = read_aei("aei_1p_api_2026-06-26.csv")
    collaboration_patterns(chat, api)
    human_agency_scale()
    work_activities(chat)
    by_occupation_group(chat, api)
    gpt_exposure()
    print("Done")


if __name__ == "__main__":
    main()
