# Deployment

## Backend on Render

1. Connect the GitHub repository and select the `copilot/code-review-saas-redesign` branch.
2. Create a Blueprint from the repository root, or create a Docker Web Service with `Dockerfile`.
3. Keep `LLM_PROVIDER=auto` and `ALLOW_RUNTIME_CONFIG=false`.
4. Set `CORS_ORIGINS` to the exact Vercel frontend origin after its first deploy.
5. Add `OPENAI_API_KEY` in Render's environment settings only if cloud AI is required. Never add it to the frontend or Git.
6. Deploy and verify `https://YOUR-SERVICE/health`.

The included `render.yaml` uses Render's free plan. Free service filesystems are ephemeral, so saved report history can be lost when the service restarts or redeploys. Render persistent disks require a paid service plan; enable one and mount it at `/app/backend/reports` if report persistence is required.

## Frontend on Vercel

1. Import the same GitHub repository and select `copilot/code-review-saas-redesign`.
2. Set the project root to `code-review-frontend`.
3. Set `REACT_APP_API_URL` to the Render service URL (no trailing slash).
4. Use `npm run build` and output directory `build`.
5. Deploy, then update the Render `CORS_ORIGINS` setting to the exact Vercel deployment origin and redeploy the backend.

## Local Development

```powershell
python -m pip install -r requirements.txt
python -m uvicorn backend.main:app --reload --port 8000

cd code-review-frontend
npm install
npm start
```
