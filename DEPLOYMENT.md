# Deploying to Railway.app

## Step 1: Deploy Backend to Railway

1. Go to https://railway.app
2. Click "New Project" → "Deploy from GitHub"
3. Select your repository
4. Railway will auto-detect Python
5. Wait for deployment to complete
6. Copy the deployment URL (e.g., `https://safest-route-backend-prod.railway.app`)

## Step 2: Update Frontend Environment Variable

1. In Vercel project settings for the frontend
2. Go to "Environment Variables"
3. Add: `BACKEND_URL` = `https://your-railway-url` (without trailing slash)
4. Redeploy the Vercel frontend

Alternatively, edit `frontend/.env.production` and push:
```
BACKEND_URL=https://your-railway-url
```

## Step 3: Verify

After deployment, visit your Vercel frontend URL and check:
- Map loads
- Incidents overlay shows up
- All features work

## Notes

- Railway's free tier includes $5 monthly credit (enough for a small backend)
- Backend will auto-fetch incidents from ArcGIS API on first request
- Incidents data is cached in memory on the Railway instance
