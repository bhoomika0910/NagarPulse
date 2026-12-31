NagarPulse
Citizen-verified civic grievance redressal · INCURSION 2027 · Glass Wall GW-3 · Team Unsupervised Chaos

A resident reports a broken streetlight at L-17. The crew replaces the lamp at L-18. The work order says the job is done, but the school crossing is still dark.

NagarPulse catches the mismatch and blocks confirmation. The resident can send the crew back under the same complaint number. Only the resident can confirm the repair. The public record keeps the missed deadline and the rejected attempt, even after the light is fixed.

Quick start · Try the case · Test results · [Deployment](DEPLOY.md) · [Roadmap](ROADMAP.md)

The demo starts with 32 fictional complaints. Street lighting missed 5 of its 8 deadlines. Select the department to inspect those cases or export the public records as CSV.
Quick start
Use Python 3.11–3.13. We tested the prototype on Python 3.12. The first install needs internet access. After setup, the app runs locally without API keys.

Windows — Extract the project and double-click [Start-NagarPulse.cmd](Start-NagarPulse.cmd). Keep the terminal open while you use the app.
<details>
<summary>Terminal setup for Windows, macOS and Linux</summary>
Run the commands from the folder containing <code>start.py</code>.

Windows Command Prompt
python -m venv .venv
.venv\Scripts\activate.bat
python -m pip install -r requirements.txt
python start.py
macOS or Linux
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.txt
python start.py
The launcher opens your browser. If it stays closed, use the address printed in the terminal, usually http://127.0.0.1:8000. Append /docs to explore the local API. Press Ctrl+C to stop the server.
</details>
Use fictional details only. Switch between Citizen desk and Officer desk in the same browser profile. One person can try both roles without signing in.
Try the case
1. File the complaint. In English or Hindi, choose Streetlight, Ward 3 and site L-17. Enter “The light at the school crossing is out.” Submit to start the 24-hour clock.
2. Trigger escalation. In Officer desk, assign the electrical crew. The original deadline stays in place. Select Move past deadline to advance this case’s clock and open the supervisor notice.
3. Catch the mistake. Select Sample · wrong site → Request verification. In Citizen desk, compare the two site IDs. Confirmation is disabled. Choose Reject & reopen, enter “L-18 was fixed. L-17 is still dark.” and reopen the case.
4. Verify the second visit. In Officer desk, assign the crew again and send Sample · correct site for verification. Switch to Citizen desk, confirm the simulated repair and expand Earlier requests to see both work orders.
5. Check the public record. Open the case in Public pulse. The timeline shows the escalation, rejection and final decision. It omits the location, complaint text, photos and rejection reason.
On a fresh database, the walkthrough adds one complaint, two verification requests and one confirmed repair. The street lighting team now has 6 missed deadlines across 9 cases.

[Timed demo walkthrough](DEMO_SCRIPT.md) · [Video transcript](DEMO.srt)
How closure works
```mermaid
flowchart TD
    A["Officer submits work order"] --> B{"Required evidence valid?"}
    B -->|No| C["Return to officer"]
    C --> A
    B -->|Yes| D{"Site IDs match?"}
    D -->|No| E["Block confirmation and show mismatch"]
    E -->|Resident rejects| F["Reopen the same case"]
    D -->|Yes| G{"Resident decision"}
    G -->|Reject| F
    F -->|New visit| A
    G -->|Confirm| H["Verified"]
```
A matching site ID still leaves the resident free to reject poor work. If the resident has not responded, the case stays Awaiting review.
How to read the dashboard
- Missed SLA counts each late complaint once. A rejection starts a new service window on the same case. Demo deadlines are 12 hours for waste, 18 for water, 24 for streetlights and 72 for roads.
- Citizen verified divides confirmed repairs by all verification requests, including rejected and pending attempts. The L-17 example contributes one confirmation out of two requests.
- Chronic delay requires at least five cases, three distinct late cases and a miss rate of 40% or more. The [scoring rules](app/workflow.py) use illustrative thresholds.
Engineering
Component	Implementation
[Browser interface](app/static/app.js)	HTML, CSS and JavaScript. The intake form flags an existing unresolved case when ward, category and site ID match in the same workspace.
[API and persistence](app/main.py)	FastAPI, Pydantic, Uvicorn and SQLite. A revision check prevents a stale browser tab from overwriting a newer decision. An asyncio task scans for overdue cases every ten seconds.
[Evidence and public records](app/workflow.py)	The service checks the work order, location code and repair note. Pillow validates optional local photos. The public API returns only explicitly selected fields.
Test results
19 regression tests passed, including four checks for the hosted configuration. A separate evaluation exercises 68 synthetic scenarios.
Evaluation	Passed	Coverage
Automatic escalation	20/20	Four services, five timings around each deadline and repeated scans
Closure evidence	32/32	Missing fields, invalid images, valid orders and wrong-site confirmation
Privacy and isolation	16/16	Public fields, private text and cross-browser reads and updates
To reproduce the results, activate the project environment and run the following commands.
python -m pip install -r requirements-dev.txt
python -m unittest discover -s tests -v
python evaluate.py
The checks use temporary databases. The Test results panel reads the [saved evaluation](app/static/evaluation.json). These results measure software behaviour. A physical repair still needs an on-site check.
Deployment and limits

The [deployment guide](DEPLOY.md) explains the [Render configuration](render.yaml) and the /healthz check. The hosted demo accepts text work orders only. Its temporary database can reset when the service sleeps, restarts or redeploys. Local runs store cases in nagarpulse-v2.db.

The app generates escalation notices inside the workspace. It sends no email or SMS. A real deployment would need authenticated roles, durable storage and an independent process for disputed repairs.
<details>
<summary>Local troubleshooting and asset credits</summary>- To start over, stop the server and rename the local database as a backup. The next launch creates a fresh dataset.
- The 32 sample cases are read-only. File a new complaint to try the officer actions. Use the same browser profile for both desks.
- If a tab shows an outdated case, refresh it before submitting another action.
- The bundled assets include Inter, Manrope, Noto Sans Devanagari and Lucide icons.
</details>
