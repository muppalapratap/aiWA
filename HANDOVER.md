# Project Handover

## Repository

- GitHub: `https://github.com/muppalapratap/aiWA`
- Branch: `main`
- Local project: `C:\Users\mprathap\OneDrive\SF Work\ai\ha`
- Latest pushed commit: `bc07768` (`Deploy Python app`)

## Application

- Python/FastAPI application entry point: `app.py`
- Python dependencies: `requirements.txt`
- Vercel configuration: `vercel.json`
- `vercel.json` deploys `app.py` with `@vercel/python` and routes requests to it.

## Vercel Deployment Status

- Vercel account/team: `jp` (Hobby)
- Repository selected in Vercel: `muppalapratap/aiWA`, branch `main`
- Recommended import settings:
  - Application Preset: **FastAPI**
  - Root Directory: `./`
  - Build Command: None
  - Output Directory: N/A
- Remaining action: click **Deploy** in Vercel, then save the production URL here or in the README.

## Future Updates

From the project directory:

```powershell
git add .
git commit -m "Describe the change"
git push
```

Vercel will redeploy changes pushed to `main` once the Git integration is active.

## Notes

- The local `venv/` directory and `.env` files should not be committed.
- Add required production secrets through the Vercel Project Settings > Environment Variables page; do not put them in Git.
