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

### Test 1: Automated Unit Tests

From the `backend` directory, run:

```bash
.venv/bin/python -m unittest discover -s tests  # macOS/Linux
.venv/Scripts/python.exe -m unittest discover -s tests  # Windows
```

Expected output: **20 tests pass in ~0.045 seconds**. Tests verify that:
- Dijkstra and A* produce identical path costs for the same route
- Routes have correct length, risk, and node counts
- Both algorithms handle edge cases correctly

### Test 2: Example Map Animation (Home page)

```
1. Navigate to http://localhost:3000
2. Click "Replay" button
3. Watch animation of shortest and safest routes
```

Endpoints: `GET /api/route?algorithm=astar&objective=shortest`, `GET /api/route?algorithm=astar&objective=safest`

### Test 3: Windsor Map Interactive Comparison

```
1. Navigate to http://localhost:3000/map
2. Click map to select start point (A) and goal point (B)
3. Toggle "Compare Dijkstra vs A*" ON
4. Observe both algorithms run; review metrics
```

Endpoints: `GET /api/windsor/route?algorithm=dijkstra&objective=safest&risk_weight=1.0`, `GET /api/windsor/route?algorithm=astar&objective=safest&risk_weight=1.0`

## Reproducing the Experiments

From the `backend` directory, run a quick test with 2 repetitions:

```bash
.venv/bin/python scripts/run_experiments.py --repetitions 2  # macOS/Linux
.venv/Scripts/python.exe scripts/run_experiments.py --repetitions 2  # Windows
```

Expected output: **300 total searches** (15 routes × 2 algorithms × 5 risk weights × 2 repetitions) in ~20–30 seconds. Results show:
- **A* examines ~62% fewer nodes than Dijkstra** (median: 75 vs 199 nodes)
- **Both algorithms find identical path costs** (maximum difference: 0.0)
- **A* is ~28% faster** (median: 0.226 ms vs 0.313 ms)
- **Risk-aware routing reduces risk exposure by ~22%** at a cost of 0.4% longer distance

For the full reproducible experiment with 30 repetitions:

```bash
.venv/bin/python scripts/run_experiments.py --repetitions 30  # macOS/Linux
.venv/Scripts/python.exe scripts/run_experiments.py --repetitions 30  # Windows
```

This generates:
- `scripts/experimental_results.csv` - 4,500 search-result rows with algorithm, nodes examined, runtime, route length, mean risk, risk exposure, and path cost
- `scripts/experimental_routes.json` - 15 reproducible Windsor routes with start/goal node IDs
- `scripts/experimental_summary.json` - aggregated metrics and system information

**Example node IDs for manual comparison** (from `experimental_routes.json`):
```bash
.venv/bin/python scripts/compare_routes.py --start 256885149 --goal 4309985766 --risk-weight 1.0
```

This will run Dijkstra and A* on the same route and display side-by-side comparison of nodes examined, runtime, and path cost.

## Data and A* Limitations

The Windsor street network and incident data are committed in `backend/app/graph/data/` and do not require re-download. For updates, use:
- `backend/scripts/pull_street_data.py` — downloads from OpenStreetMap; requires `pip install osmnx`
- `backend/scripts/pull_incident_data.py` — downloads from Windsor Police ArcGIS service
- `backend/scripts/compute_risk.py` — assigns normalized street risks from nearby incidents

The incident locations are anonymized to a block and should be treated as historical approximations, not a guarantee of present safety.

A* uses Haversine straight-line distance from the current intersection to the goal. This is a lower bound for edge lengths in the Windsor graph, but geographic distance is not exact travel distance on the actual street network.

## Key Experiment: Algorithm Comparison

The experiment compares Dijkstra and A* across 15 reproducible Windsor routes with 5 risk weights (0.0, 0.5, 1.0, 2.0, 5.0):

**Research Question 1 — Search Efficiency:**
- A* examines significantly fewer nodes (~62% reduction compared to Dijkstra)
- Both algorithms produce identical path costs (maximum difference: 0.0)
- A* has lower median runtime (~28% faster)

**Research Question 2 — Route Quality:**
- Risk-aware objective reduces risk exposure by ~22% at a cost of only 0.4% longer distance
- Demonstrates the trade-off between safety and distance optimization

## Project Structure

- `backend/app/algorithms/` — Algorithm implementations
- `backend/app/graph/` — Map data and risk scoring
- `frontend/app/` — Pages
- `frontend/components/` — Map visualization

Data sources: OpenStreetMap (© ODbL), Windsor Police Service Incident Dashboard (Dec 2024–Dec 2026).
