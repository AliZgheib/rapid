# Back-end guide

The back end is a Python API (FastAPI). It will hold the street map, the risk scores and the search algorithms, and the front end calls it.

## The map

```
backend/
  requirements.txt     Python packages
  app/
    main.py            starts the API and allows the front end to call it
    api/               HTTP endpoints, one file per group
    algorithms/        search algorithms, one file per algorithm
    graph/             street map and risk scores
```

## How a request flows

The front end calls an endpoint in `api/`. The endpoint asks `graph/` for the map and runs an algorithm from `algorithms/`. The result goes back to the front end as JSON.

## Rules

- One algorithm per file in `algorithms/`, so each person can work in their own file.
- Keep endpoints thin. The search logic belongs in `algorithms/`, not in `api/`.
- Every algorithm reports the same things (route, route length, route risk, nodes examined, run time) so the results can be compared.

## How to add things

### An endpoint

Create a file in `app/api/` with a `router = APIRouter()`, then add it in `app/main.py` with `app.include_router(...)`. Use `app/api/health.py` as the example.

### An algorithm

Create a file in `app/algorithms/`. Put the search in one function and keep the file readable on its own.

### Route costs and search

Both algorithms use `length` as the shortest-objective edge cost and
`length * (1 + lambda * risk)` as the safest-objective edge cost. The risk weight
defaults to `1.0`, must be non-negative, and is configurable through search functions
and the Windsor `/api/windsor/route` endpoint. Street risk is normalized to `[0, 1]`.
Average route risk is reported as a metric and is not the quantity being minimized. Dijkstra
uses accumulated cost as its priority; A* adds Haversine straight-line distance as an
admissible heuristic on the Windsor graph. Windsor routes support `algorithm=astar` or
`algorithm=dijkstra`, `objective=shortest` or `objective=safest`, and `risk_weight >= 0`.

## Try your change

From the `backend` folder, the server reloads by itself when you save a file:

```bash
.venv/Scripts/python.exe -m uvicorn app.main:app --reload --port 8000    # Git Bash
.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000    # Windows PowerShell or cmd
.venv/bin/python -m uvicorn app.main:app --reload --port 8000            # macOS / Linux
```

Open http://localhost:8000/docs to try the endpoints in the browser.

Compare A* and Dijkstra on selected Windsor intersections from the `backend` folder with:

```bash
.venv/Scripts/python.exe scripts/compare_routes.py --start 256885149 --goal 4309985766 --risk-weight 1.0    # Windows
.venv/bin/python scripts/compare_routes.py --start 256885149 --goal 4309985766 --risk-weight 1.0             # macOS / Linux
```

(Node IDs are found in `scripts/experimental_routes.json`; example above uses route short-01)

Run the backend unit tests from the `backend` folder with:

```bash
.venv/Scripts/python.exe -m unittest discover -s tests    # Windows
.venv/bin/python -m unittest discover -s tests             # macOS / Linux
```

Expected: **20 tests pass in ~0.045 seconds**
