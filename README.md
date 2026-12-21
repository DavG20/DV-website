# AI and the Future of Employment

A data-driven website about how AI is changing work, built for the Data Visualization course
(Università di Genova) by **Group Semicolon**.

- **Live site:** https://davg20.github.io/DV-website/
- **Repository:** https://github.com/DavG20/DV-website
- **Methodology page** (sources, cleaning, processing, limitations): [pages/methodology.html](pages/methodology.html)

The site answers one main question through four supporting questions, one page each.

| Page                                       | Question                                                                                          | Owner                     |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------- | ------------------------- |
| [pages/jobs.html](pages/jobs.html)         | 01 How does AI automation affect existing jobs and employment opportunities?                      | Sangeeth Navodya          |
| [pages/tasks.html](pages/tasks.html)       | 02 How is AI currently being used to automate or assist with workplace tasks?                     | Chamodhya Manawathilake   |
| [pages/adoption.html](pages/adoption.html) | 03 How has AI adoption changed across industries and businesses over time?                        | Dawit Teshager Kebede     |
| [pages/careers.html](pages/careers.html)   | 04 What new employment opportunities and career paths are emerging as a result of AI development? | Armin Shabanian Boroujeni |

## Team

| Name                      | Student ID | Role                                                           |
| ------------------------- | ---------- | -------------------------------------------------------------- |
| Chamodhya Manawathilake   | 10063263   | Question 02, workplace tasks                                   |
| Sangeeth Navodya          | 10064516   | Question 01, jobs and exposure                                 |
| Dawit Teshager Kebede     | 9866825    | Question 03, adoption; shared code, data pipeline, methodology |
| Armin Shabanian Boroujeni | 8326122    | Question 04, emerging careers                                  |

## Technology

- HTML5, CSS3 and JavaScript (ES6+), no build step
- [D3.js](https://d3js.org/) v7, loaded from a CDN (jsDelivr)
- Fonts: Fraunces (headings) and Sora (text), from Google Fonts
- Python 3 and pandas for data preparation
- GitHub Pages for hosting (static files only)

## Run the website locally

The pages load CSV and JSON files with `fetch`, so they must be served over HTTP. Opening
`index.html` directly from disk will not work.

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000/. Stop the server with Ctrl+C.

## Rebuild the data (optional)

The prepared files are already in `data/`, so you only need this to regenerate them.

```bash
python3 -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python scripts/prepare_data.py             # jobs and part of adoption
python scripts/prepare_adoption_data.py    # adoption: industries, firm sizes, map
python scripts/prepare_careers_data.py     # careers: IMF index, AI job postings
python scripts/prepare_tasks_data.py       # tasks: work activities, time saved, Human Agency Scale, exposure, Europe map
python scripts/prepare_jobs_pressure_data.py  # jobs: the three "Jobs under pressure" charts
```

Each script downloads its raw files into `data/raw/` (ignored by Git) and writes small CSV or
GeoJSON files into `data/`. Raw files are only downloaded if they are not already there; delete
`data/raw/` to fetch fresh copies. An internet connection is needed on the first run.

| Script                                  | Reads (download)                                                                                                                                                       | Writes to `data/`                                                                                                                                                                             |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `scripts/prepare_data.py`               | Anthropic Economic Index (job exposure), Eurostat `isoc_eb_ai`, ILOSTAT generative AI exposure                                                                         | `job_exposure_top15.csv`, `eurostat_ai_adoption_by_year.csv`, `eurostat_ai_adoption_by_size.csv`, `ilo_exposure_by_country.csv`, `ilo_exposure_by_sex.csv`                                    |
| `scripts/prepare_adoption_data.py`      | Eurostat `isoc_eb_ain2` and `isoc_eb_ai`, GISCO country borders                                                                                                        | `eurostat_ai_adoption_by_industry.csv`, `eurostat_ai_adoption_size_distribution.csv`, `europe_countries.geojson`                                                                              |
| `scripts/prepare_careers_data.py`       | IMF AI Preparedness Index (datamapper API), Our World in Data AI job postings                                                                                          | `imf_ai_preparedness.csv`, `owid_ai_job_postings.csv`                                                                                                                                         |
| `scripts/prepare_tasks_data.py`         | Anthropic Economic Index June 2026 release (chat and API, May 2026), WORKBank worker and expert ratings, GPTs are GPTs `occ_level.csv` (about 300 MB on the first run) | `tasks_work_activities.csv`, `tasks_by_occupation_group.csv`, `tasks_collaboration_patterns.csv`, `workbank_human_agency_scale.csv`, `occupation_gpt_exposure.csv`, `tasks_country_usage.csv` |
| `scripts/prepare_jobs_pressure_data.py` | Eurostat `isoc_eb_ai`, GPTs are GPTs `occ_level.csv`, Our World in Data AI job postings                                                                                | `eurostat_ai_adoption_by_year.csv`, `occupation_gpt_exposure.csv`, `owid_ai_job_postings.csv`                                                                                                 |

`prepare_data.py` also writes a few extra tables (`job_exposure_all.csv` and two Eurostat
technology tables) that no chart uses any more.

### Tasks page data (`scripts/prepare_tasks_data.py`)

The script rebuilds the six Tasks files in `data/`.

- `workbank_human_agency_scale.csv`: each task gets its most common Human Agency Scale rating
  (H1 to H5; a tie goes to the lower level), then tasks are counted per level. Expert ratings are
  limited to the 844 tasks that workers rated. H1–H2 are grouped as automation and H3–H5 as
  augmentation (our grouping).
- `tasks_work_activities.csv`: O\*NET Intermediate Work Activities in chat conversations, with
  their share of conversations and automation share, under their Generalized Work Activity.
  Activities under 0.1% of conversations are dropped; ties keep the order of the source file.
- `tasks_by_occupation_group.csv`: per SOC major group, automation and usage share in chat and
  API traffic, and the mean estimated task time without AI (hours) and with AI (minutes).
- `tasks_collaboration_patterns.csv`: share of each collaboration pattern (directive, feedback
  loop, task iteration, learning, validation, none) in chat and API traffic.
- `occupation_gpt_exposure.csv`: exposure E1 + ½ E2 per O\*NET occupation (human and GPT-4
  ratings), rounded to 3 decimals and tagged with its SOC major group. The jobs page uses this
  file too (see below).

### Jobs under pressure data (`scripts/prepare_jobs_pressure_data.py`)

The "Jobs under pressure" section of the jobs page has three charts. The script builds the file
each one loads, so the section can be rebuilt on its own:

- `eurostat_ai_adoption_by_year.csv` (line chart): share of enterprises with 10 or more employees
  that use at least one AI technology, for the EU-27, the member states and Norway. There was no
  survey in 2022, so that year is left out.
- `occupation_gpt_exposure.csv` (scatter plot): the same file as on the tasks page.
- `owid_ai_job_postings.csv` (ridgeline): share of job postings that ask for AI skills, per
  country and year, from 2018.

These three files are shared with other pages, so other scripts write them too
(`prepare_data.py`, `prepare_tasks_data.py` and `prepare_careers_data.py`) with the same columns.
A later run simply overwrites the earlier copy.

- `tasks_country_usage.csv`: one row per European country with published data (38) for the map:
  share of chat conversations that are automation and augmentation, share about work, and use per
  working-age person (the country's share of conversations divided by its share of the world's
  working-age population). Countries are matched to `europe_countries.geojson` by its ids (EL for
  Greece, UK for the United Kingdom).

## Data sources

| Source                                                                   | Link                                                                           | Used on           |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------ | ----------------- |
| Anthropic Economic Index                                                 | https://huggingface.co/datasets/Anthropic/EconomicIndex                        | Jobs, Tasks       |
| ILOSTAT, employment by sex and generative AI exposure                    | https://ilostat.ilo.org/data/                                                  | Jobs              |
| Eloundou et al., "GPTs are GPTs" (Science, 2024), MIT license            | https://github.com/openai/GPTs-are-GPTs                                        | Jobs, Tasks       |
| WORKBank, Shao et al. (Stanford, 2025)                                   | https://github.com/SALT-NLP/workbank                                           | Tasks             |
| O\*NET database (occupation and activity taxonomy)                       | https://www.onetcenter.org/database.html                                       | Jobs, Tasks       |
| Eurostat, AI in enterprises (`isoc_eb_ai`, `isoc_eb_ain2`)               | https://ec.europa.eu/eurostat/databrowser/view/isoc_eb_ai/default/table        | Jobs, Adoption    |
| Eurostat GISCO country borders (1:60 million)                            | https://ec.europa.eu/eurostat/web/gisco/geodata/administrative-units/countries | Adoption, Careers |
| IMF AI Preparedness Index                                                | https://www.imf.org/external/datamapper/AI_PI@AIPI/ADVEC/EME/LIC               | Careers           |
| Our World in Data, share of AI job postings (Lightcast, AI Index Report) | https://ourworldindata.org/grapher/share-artificial-intelligence-job-postings  | Jobs, Careers     |

## Folder structure

```
.
├── index.html            Home page (hero, story, links to the four pages)
├── pages/                One HTML page per question, plus methodology.html
├── css/
│   ├── style.css         Shared design tokens, layout, chart styles
│   └── home.css, jobs.css, tasks.css, adoption.css, careers.css, methodology.css
├── js/
│   ├── common.js         Shared helpers: tooltip, legends, scroll animations, data loading
│   └── jobs.js, tasks.js, adoption.js, careers.js    One script per page
├── data/                 Small prepared CSV and GeoJSON files that the charts load
│   └── raw/              Downloaded source files (created by the scripts, not in Git)
├── scripts/              Python data preparation (see above)
├── assets/
│   ├── img/              Photos used on the home page
│   └── design/           Home page design notes and mockups
├── requirements.txt      Python dependencies (pandas)
└── README.md
```

Script order on each page: D3, then `js/common.js`, then the page's own script. Each page reads
its data folder from the `data-data-root` attribute on `<body>`.

## Deployment

The site is deployed from the `main` branch with GitHub Pages (Settings, Pages, "Deploy from a
branch", root folder). There is nothing to build. GitHub Pages caches files for about ten
minutes, so after a change use a hard refresh (Cmd+Shift+R or Ctrl+Shift+R).
