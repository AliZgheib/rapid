# Safest Route Planning Using Search Algorithms

COMP 8700 Introduction to Artificial Intelligence, Fall 2026, University of Windsor

Instructor: Dr. Dan Wu

Team T02: Ali Zgheib, Clara Verani, Faria Islam, Kap Thang, Priyanka Kumari

## About

The shortest route is not always the safest. This project finds routes on a street map where each street has a length and a risk score based on nearby incidents. It compares search algorithms from *Artificial Intelligence: A Modern Approach* (Chapter 3) on how much extra distance buys how much safety.

Algorithms: Dijkstra (uniform-cost search) and A*. If time allows, the team will also explore breadth-first, greedy best-first and bidirectional search.

The project has two parts:

- `backend/`: a Python API (FastAPI) that will hold the street map, the risk scores and the algorithms.
- `frontend/`: a Next.js app that will show the map and the traversal of each algorithm.

## What you need installed

- Git
- Node.js 20 or newer (npm comes with it)
- Python 3.10 or newer

## Get the code

```
git clone https://github.com/AliZgheib/safest-route-planner.git
cd safest-route-planner
```

The repository is private, so you need to be added as a collaborator first.

## Run it (two terminals)

**Terminal 1, back-end (port 8000)**

First time only, create the virtual environment:

```
cd backend
py -m venv .venv                # Windows (Git Bash, PowerShell or cmd)
python3 -m venv .venv           # macOS / Linux
```

Then install the packages (first time only) and start the server. Use the lines that match your terminal:

```
# Git Bash
.venv/Scripts/python.exe -m pip install -r requirements.txt
.venv/Scripts/python.exe -m uvicorn app.main:app --reload --port 8000

# Windows PowerShell or cmd
.venv\Scripts\python.exe -m pip install -r requirements.txt
.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000

# macOS / Linux
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python -m uvicorn app.main:app --reload --port 8000
```

Wait for `Application startup complete`.

**Terminal 2, front-end (port 3000)**

```
cd frontend
npm ci                          # first time only (installs the exact locked versions)
npm run dev
```

Open http://localhost:3000. In development, the front end proxies `/api/*` requests to the back end, so this also works when opening the front end through a forwarded development URL. By default, the development proxy targets `http://127.0.0.1:8000`; set `BACKEND_URL` before starting Next.js if the backend is listening elsewhere.

For a production deployment, configure `BACKEND_URL` to the reachable backend origin in the hosting provider (for example, Vercel). The local default is never used in production. If no backend URL is configured, the frontend can still build, but its API proxy is disabled and route data will not load. You can check a local backend directly at http://localhost:8000/api/health, which should return `{"status":"ok"}` (the API root `/` is not a page and returns 404).

## API

| Method | Path | What it does |
|---|---|---|
| GET | `/api/health` | Says whether the back end is running |
| GET | `/api/graph` | The street map: intersections and streets with a length and a risk |
| GET | `/api/route?algorithm=dijkstra&objective=safest` | What an algorithm visited, the route it found and the metrics |

`algorithm` is `dijkstra` or `astar`. `objective` is `shortest` or `safest`. Both algorithms are
computed on the mock graph.

Open http://localhost:8000/docs for the live list.

## Mock data

The street map is **mock data** so the whole project works end to end before a real map and risk
scores exist. The page shows a "Mock data" badge. Dijkstra and A* both compute real searches over
the mock graph and return `"mock": false`; the graph response returns `"mock": true`.

- The mock map is in `backend/app/graph/mock_graph.py`.
- Shared search logic is in `backend/app/algorithms/search.py`.
- Dijkstra and A* are implemented in `backend/app/algorithms/dijkstra.py` and `backend/app/algorithms/astar.py`.

The API and front end support both `dijkstra` and `astar`. Keep the response shapes in
`backend/app/api/routes.py` consistent so the front end can use either algorithm.

## Where to add your work

- Algorithms: `backend/app/algorithms/`, one file per algorithm.
- Street map and risk scores: `backend/app/graph/`.
- Endpoints: `backend/app/api/`.
- Pages: `frontend/app/` (`page.tsx` is the home page with the map, `about/`, `team/`).
- Team members: `frontend/lib/team.ts`. The team page shows each person's initials, like the presentation.
- Components, including the map and the interactive view: `frontend/components/`.
- Calls from the front end to the back end: `frontend/lib/api.ts`.

More detail for the back end is in `backend/README.md`.

## Reproducing the results

To be added.
