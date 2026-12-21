# RAPID: Risk-Aware Pedestrian Routing Integrating Distance
## A Search-Based Approach to Distance and Safety Optimization

| Item | Details |
|------|---------|
| Course | COMP 8700: Introduction to Artificial Intelligence |
| Semester | Fall 2026 |
| Institution | University of Windsor |
| Instructor | Dr. Dan Wu |
| Team | T02 |
| Members | Ali Zgheib, Clara Verani, Faria Islam, Kap Thang, Priyanka Kumari |

## Overview

The shortest route is not always the safest. This project finds routes on a street map where each street has a length and a risk score based on police-reported incidents. It compares two search algorithms from *Artificial Intelligence: A Modern Approach* (Chapter 3):

- **Dijkstra** (uniform-cost search): Explores all paths equally, finds optimal solution
- **A\*** (informed search): Uses straight-line distance heuristic, finds same optimal solution more efficiently

The system demonstrates how heuristic-guided search can achieve better performance on the same problem. Applications include route planning in high-crime areas, disaster response, and resource allocation.

## Dependencies

- Node.js 20+ (frontend)
- Python 3.10+ (backend)
- Git
- OSMnx only for re-downloading the street network: `pip install osmnx`

## Setup

```bash
git clone https://github.com/AliZgheib/safest-route-planner.git
cd safest-route-planner
```

## Run Commands

**Terminal 1 — Backend (port 8000)**

```bash
cd backend
py -m venv .venv                              # Windows
python3 -m venv .venv                         # macOS/Linux
# Then use appropriate command:
.venv/Scripts/python.exe -m pip install -r requirements.txt    # Windows
.venv/bin/python -m pip install -r requirements.txt             # macOS/Linux
# Start server:
.venv/Scripts/python.exe -m uvicorn app.main:app --reload --port 8000  # Windows
.venv/bin/python -m uvicorn app.main:app --reload --port 8000           # macOS/Linux
```

**Terminal 2 — Frontend (port 3000)**

```bash
cd frontend
npm ci
npm run dev
```

Open http://localhost:3000

## Representative Test Cases

### Test 1: Example Map Animation (Home page)

```
1. Navigate to http://localhost:3000
2. Click "Replay" button
3. Watch animation of shortest and safest routes
```

Endpoints: `GET /api/route?algorithm=astar&objective=shortest`, `GET /api/route?algorithm=astar&objective=safest`

### Test 2: Windsor Map Interactive Comparison

```
1. Navigate to http://localhost:3000/map
2. Click map to select start point (A) and goal point (B)
3. Toggle "Compare Dijkstra vs A*" ON
4. Observe both algorithms run; review metrics
```

Endpoints: `GET /api/windsor/route?algorithm=dijkstra&objective=safest&risk_weight=1.0`, `GET /api/windsor/route?algorithm=astar&objective=safest&risk_weight=1.0`

## Reproducing the Experiments

From the `backend` directory, run:

```bash
python scripts/run_experiments.py --repetitions 30
```

This uses seed `8700`, 15 reproducible Windsor routes, Dijkstra and A*, and risk weights `0`, `0.5`, `1`, `2`, and `5`. It generates:

- `scripts/experimental_results.csv` - 4,500 search-result rows
- `scripts/experimental_routes.json` - route IDs and start/goal intersection IDs
- `scripts/experimental_summary.json` - summary metrics and system information

The CSV columns include the algorithm, trial, nodes examined, runtime, route length, mean risk, risk exposure, and path cost. Compare Dijkstra and A* at the same route and risk weight; differences in objective cost should be investigated rather than excluded.

## Data and A* Limitations

- The Windsor street network is downloaded from OpenStreetMap using `backend/scripts/pull_street_data.py`.
- Police-reported incident points are downloaded from the Windsor Police ArcGIS service using `backend/scripts/pull_incident_data.py`.
- `backend/scripts/compute_risk.py` assigns normalized street risks from nearby incidents.
- The incident locations are anonymized to a block and should be treated as approximate historical data, not a guarantee of present safety.
- A* uses Haversine straight-line distance from the current intersection to the goal. This is a lower bound for the stored edge lengths used in the Windsor graph, but geographic distance should not be interpreted as exact travel distance.

## Key Experiment: Algorithm Comparison

The experiment compares Dijkstra and A* across nodes examined, runtime, route length, risk, risk exposure, and objective cost. A* should be compared with Dijkstra per route and risk weight, rather than assumed to produce an identical path in every implementation or dataset.

## Project Structure

- `backend/app/algorithms/` — Algorithm implementations
- `backend/app/graph/` — Map data and risk scoring
- `frontend/app/` — Pages
- `frontend/components/` — Map visualization

Data sources: OpenStreetMap (© ODbL), Windsor Police Service Incident Dashboard (Dec 2024–Dec 2026).


