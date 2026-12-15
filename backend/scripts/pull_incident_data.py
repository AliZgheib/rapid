"""Download the Windsor Police incident points and save them as CSV.

Source: the public ArcGIS layer behind the Windsor Police Incident Dashboard
(https://windsorpolice.ca/services/open-data/crime-reports). It holds the last
two years of police-reported incidents. Locations are anonymized to a block,
so treat every point as approximate.

Run (standard library only):

    python scripts/pull_incident_data.py

Output: app/graph/data/windsor_incidents.csv
Columns: occ_num, datetime_utc, category, location_block, lat, lon
"""

import csv
import json
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

LAYER = (
    "https://services5.arcgis.com/QFS1kYToUwENLBg0/arcgis/rest/services/"
    "Incident_Reporting/FeatureServer/0/query"
)
PAGE = 2000  # the layer's maxRecordCount

OUT = Path(__file__).resolve().parent.parent / "app" / "graph" / "data" / "windsor_incidents.csv"


def fetch(offset: int) -> dict:
    params = {
        "where": "1=1",
        "outFields": "OBJECTID,occ_num,incident_datetime,category,location_block",
        "outSR": 4326,
        "orderByFields": "OBJECTID ASC",
        "resultOffset": offset,
        "resultRecordCount": PAGE,
        "f": "json",
    }
    url = LAYER + "?" + urllib.parse.urlencode(params)
    with urllib.request.urlopen(url, timeout=60) as response:
        return json.load(response)


def main() -> None:
    rows, offset = [], 0
    while True:
        data = fetch(offset)
        features = data.get("features", [])
        for f in features:
            a, g = f["attributes"], f.get("geometry")
            if not g:
                continue
            when = datetime.fromtimestamp(a["incident_datetime"] / 1000, tz=timezone.utc)
            rows.append(
                [a["occ_num"], when.isoformat(), a["category"], a["location_block"],
                 round(g["y"], 6), round(g["x"], 6)]
            )
        offset += len(features)
        if not data.get("exceededTransferLimit") or not features:
            break

    OUT.parent.mkdir(parents=True, exist_ok=True)
    with OUT.open("w", newline="", encoding="utf-8") as fh:
        writer = csv.writer(fh)
        writer.writerow(["occ_num", "datetime_utc", "category", "location_block", "lat", "lon"])
        writer.writerows(rows)
    print(f"{len(rows)} incidents -> {OUT}")


if __name__ == "__main__":
    main()
