# NagarPulse

**INCURSION 2027 · Glass Wall · GW-3 · Team Unsupervised Chaos**

A resident reports a broken streetlight at pole L-17. The crew replaces the lamp at L-18 and files a work order. Who catches the mistake?

NagarPulse compares the two site IDs, blocks confirmation of a mismatch and lets the resident return the case for another visit. The original delay and rejected work order remain visible in the appropriate histories. A public dashboard shows the hand-offs without the complaint text or evidence.

![Public department performance and case log](docs/public-pulse.png)

## Deploy a synthetic demo

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy)

The included [Render Blueprint](render.yaml) runs one Python web service on the free plan. Read [DEPLOY.md](DEPLOY.md) for setup, verification and data limits. Public mode disables photo uploads. The full complaint, hand-off, evidence, rejection and confirmation flow works with text work orders.

## Run the prototype locally

Use **Python 3.11–3.13**. The project was tested with Python 3.12. The first installation needs internet access. The app runs locally after that. Local use requires no cloud services, API keys or Node.js build step.

**Windows** — Extract the whole ZIP and double-click **Start-NagarPulse.cmd**. It creates a local virtual environment, installs the dependencies and opens the default browser. Keep the terminal open during the demo. Press Ctrl+C to stop.

**Manual setup** — From the folder containing this README, use the following commands.

Windows Command Prompt

```cmd
python -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements.txt
.venv\Scripts\python.exe start.py
```

macOS or Linux

```sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.txt
python start.py
```

If the browser does not open, use the loopback address printed in the terminal, normally [127.0.0.1 on port 8000](http://127.0.0.1:8000/). If the port is occupied, the launcher selects a free one. Open the same address with `/docs` for the interactive API.

**Use fictional information only.** Citizen and officer views simulate two users in the same browser. They share a private demo workspace cookie. The prototype has no real account authentication or independently enforced staff roles. Keep the local profile on localhost. Use the restricted hosted profile for a short synthetic demo.

## Try the wrong-streetlight case

1. Select **File a complaint**, choose Streetlight and Ward 3 and enter **L-17**. Describe a light outage at the school crossing. The intake form also works in Hindi.
2. Submit and open **Officer desk**. Assign the electrical crew. The 24-hour clock continues across the hand-off.
3. Select **Move past deadline**. This advances only the selected demo clock. Inspect the generated **Escalation notice**.
4. Try **Request verification** with empty fields. Then choose **Sample · wrong site** and request verification again.
5. In **Citizen desk**, compare L-17 with L-18. Choose **Reject & reopen** and type a reason. Inspect the reopened case in **Public pulse**.
6. Return to **Officer desk**. Assign the crew again, choose **Sample · correct site** and request verification.
7. In **Citizen desk**, confirm the repair after the fictional on-site check. Expand **Earlier requests** and compare both orders. Open the public record.
8. Select **Street lighting** on the dashboard. Filter missed deadlines or export the safe case fields to CSV. Open **Test results** for measured checks.

See [DEMO_SCRIPT.md](DEMO_SCRIPT.md) for a timed walkthrough and [DEMO.srt](DEMO.srt) for the video transcript.

## Engineering

| Component | Implementation |
|---|---|
| UI | Responsive HTML, CSS and JavaScript with bundled fonts and icons |
| API | FastAPI, with Pydantic input models |
| Storage | SQLite with a write transaction and revision check for each case transition |
| Monitoring | An in-process task scans every ten seconds. Reads and writes also check deadlines. |
| Evidence | Structured work order, site ID and repair note. An optional JPEG or PNG is checked and re-encoded with Pillow. |
| Public data | An explicit field list built from case state and generated events, with an aggregate department scorecard |
| Verification | The officer proposes a repair. Only the simulated citizen decision can mark the case verified. |

```mermaid
flowchart TD
    A[Resident files a complaint] --> B[Assign service and start clock]
    B --> C[Officer assigns crew]
    C --> D{Deadline reached?}
    D -->|Yes| E[Supervisor and notice]
    D -->|No| F[Work order]
    E --> F
    F --> G{Valid evidence?}
    G -->|No| F
    G -->|Yes| H[Citizen reviews]
    H -->|Reject| I[Retain history and reopen]
    I --> C
    H -->|Confirm matching site| J[Verified]
```

The service clock covers the time to submit a repair for review. It stops while the citizen reviews. A rejection starts another service window on the original case. Prior breaches stay in the history. SLA values are illustrative, with 12 hours for waste, 18 for water, 24 for streetlights and 72 for roads. A per-case simulation offset lets the demo exercise real breach rules without changing any other case's deadline.

The first launch seeds 32 fixed synthetic history snapshots across four departments. New cases use the running clock. The public dashboard refreshes on entry and periodically while visible. Each missed case counts once even if more than one service cycle breaches. The verified rate divides confirmed requests by **all** requests, including rejected and pending attempts. The chronic-delay rule requires at least five cases, three distinct cases with a breach and a miss rate of at least 40%. These thresholds are demonstration settings. All scores describe the synthetic dataset.

Repeated reports in the same workspace trigger a suggestion when category, ward and site ID match an existing unresolved case. The resident decides whether to open that case. This is an exact match rule.

## Reproduce the tests

Use the same environment as the app. On Windows, run `.venv\Scripts\activate.bat` in Command Prompt first.

```sh
python -m pip install -r requirements-dev.txt
python -m unittest discover -s tests -v
python evaluate.py
```

The regression suite and the evaluation use temporary databases. The evaluation writes [the aggregate report](app/static/evaluation.json) used by **Test results**. The report is a saved run, separate from live case statistics.

| Check | Passing scenarios | What the result means |
|---|---:|---|
| Deadline escalation | 20 / 20 | Four services tested one hour and one second before, exactly at, and one second and one hour after the deadline. A repeated scan checks duplicate prevention. |
| Closure evidence | 32 / 32 | Eight scenarios per service, including invalid images, valid submissions and wrong-site confirmation. |
| Privacy and isolation | 16 / 16 | Field allowlists, private content checks, cross-workspace reads and cross-workspace updates. |

The suite also has 19 regression tests, including four hosted-mode tests. These are controlled software checks. They do not measure citywide repair quality, production security or the authenticity of field evidence.

## Limits and data handling

- A valid work order is a claim by an officer. The software cannot prove a physical repair, authenticate a photo or contact an actual government service.
- Demo notices are printable in-app records. No email or SMS is sent. A stopped server cannot send alerts. Overdue live cases are checked on restart.
- The citizen and officer desks switch roles for a single demonstrator. A different browser gets a different workspace. People using the same profile can access that workspace. The cookie expires after 30 days locally or one day in hosted mode. Clearing cookies loses access to the private case list.
- The SQLite database stores demo descriptions, images, feedback and workspace identifiers locally. Keep it out of source control. The public log excludes those fields. A site code or note may still contain personal details in a private view. Use synthetic data throughout.
- The local database is `nagarpulse-v2.db`. Stop the server and rename that file to keep a backup before a fresh demonstration. You can also set `NAGARPULSE_DB` to a new file path. The original starter schema is untouched.
- Local file uploads are limited to 2 MB and 12 megapixels. A work order follows the pattern WO-1234 and a site ID resembles L-17. Site IDs and orders in the video are fictional.
- The prototype uses a small browser client and SQLite for local judging. A future move to PostgreSQL or React should follow evidence of a need. See [ROADMAP.md](ROADMAP.md).

## Troubleshooting

- If Windows cannot find Python, install Python with the launcher or add it to PATH. Then reopen Command Prompt.
- If the environment was moved or its interpreter changed, rename the local `.venv` folder and run the launcher again.
- If a second tab changed a case, refresh and review its new state before acting. Use the same browser profile and server address for both desks.
- The dashboard's sample history is read-only. File a new complaint to enable the officer actions.

## Source guide and credits

`app/main.py` handles requests, persistence, isolation and scheduling. `app/workflow.py` holds domain rules and redaction. `app/static/` contains the browser app and evaluation report. The tests and evaluation script sit outside the runtime.

Inter, Manrope and Noto Sans Devanagari are bundled under their accompanying font licenses. Lucide icons carry their own license under `app/static/assets/icons/`. No external requests are needed for these assets.
