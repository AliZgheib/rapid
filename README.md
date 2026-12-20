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

## Key Experiment: Algorithm Comparison

**Objective**: Compare Dijkstra and A* on nodes examined, runtime, and solution quality.

**Procedure**:
1. Select start/goal pairs on Windsor map
2. Run algorithms individually; record metrics
3. Toggle comparison mode; run both simultaneously
4. Vary risk weight (0–5) and repeat

**Expected Results**:
- Both find same optimal path
- A* examines fewer nodes (heuristic guidance)
- A* runtime comparable or faster than Dijkstra
- Higher risk weights increase search difficulty

## Project Structure

- `backend/app/algorithms/` — Algorithm implementations
- `backend/app/graph/` — Map data and risk scoring
- `frontend/app/` — Pages
- `frontend/components/` — Map visualization

Data sources: OpenStreetMap (© ODbL), Windsor Police Service Incident Dashboard (Dec 2024–Dec 2026).


