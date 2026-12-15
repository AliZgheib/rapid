"""Entry point of the back end. Start it with: uvicorn app.main:app --reload --port 8000"""

import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import health, routes, windsor

app = FastAPI(title="Safest Route Planning API")

# Websites that may call this API from a browser:
# - the front end on port 3000 while developing,
# - any address ending in .vercel.app (the deployed front end),
# - anything else listed in the CORS_ORIGINS environment variable, separated by commas.
extra_origins = [o.strip() for o in os.environ.get("CORS_ORIGINS", "").split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", *extra_origins],
    allow_origin_regex=r"https://.*\.vercel\.app",
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router, prefix="/api")
app.include_router(routes.router, prefix="/api")
app.include_router(windsor.router, prefix="/api")
