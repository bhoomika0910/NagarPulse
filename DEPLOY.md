# Publish the NagarPulse demo on Render

## 1. Connect the repository

Open [Render](https://dashboard.render.com/) and select **New → Blueprint**. Connect the GitHub account that owns the NagarPulse repository. Select the repository and branch **main**. Keep the root directory empty. The file **render.yaml** belongs at the top level beside **README.md** and **requirements.txt**.

Review the proposed service. It should contain one free Python web service, with no paid disk or database. Choose a unique service name if the default is already in use. Apply the Blueprint and wait for the service to show **Live**. Use the actual HTTPS URL from the service page.

## 2. Verify the judge experience

1. Open the deployed address in a private browser window. Check the public performance data loads. Opening the same address with `/healthz` appended should return `{"status":"ok"}`.
2. File a fictional Streetlight case at L-17. Switch to Officer desk, dispatch it and move the demo clock past the deadline.
3. Submit the wrong-site sample. Reject it from Citizen desk. Dispatch again, submit the corrected sample and confirm the repair. Check the public case log.
4. Open the application and repository links without signing in. Share the service home address with judges. Keep the Render administration address private.

## Manual web service setup

If the Blueprint is unavailable, choose **New → Web Service**. The configuration below matches the supplied Blueprint.

| Setting | Value |
|---|---|
| Branch | main |
| Root directory | Leave blank |
| Runtime | Python |
| Instance | Free |
| Build command | `python -m pip install -r requirements.txt` |
| Start command | `python -m uvicorn app.main:app --host 0.0.0.0 --port $PORT --workers 1` |
| Health check | `/healthz` |
| Environment variable | `PYTHON_VERSION=3.12.12` |
| Environment variable | `NAGARPULSE_HOSTED=1` |
| Environment variable | `NAGARPULSE_DB=/tmp/nagarpulse-demo.db` |

## Demo limits

- Use only synthetic data. The browser switches between citizen and officer views. There are no authenticated accounts or real government integrations.
- The hosted profile uses HTTPS cookies, text-only work orders and limited submission sizes. It allows 12 cases per browser workspace, 500 cases per running database and 8 repair attempts per case. The local profile allows optional photos. Use a single worker for SQLite.
- Render's free service may sleep after 15 idle minutes and take about a minute to restart. Its temporary filesystem is cleared on spin-down, restart or redeploy. The 32 synthetic history snapshots are regenerated. Newly entered cases and running timers disappear. Show a new case during each judging session.
- This profile is for a short demonstration. Before any real use, implement identity checks, role permissions, durable storage, a durable escalation worker, access logging and abuse controls.

See Render's guides to [Blueprints](https://render.com/docs/infrastructure-as-code), [FastAPI](https://render.com/docs/deploy-fastapi) and [free service limits](https://render.com/docs/free).
