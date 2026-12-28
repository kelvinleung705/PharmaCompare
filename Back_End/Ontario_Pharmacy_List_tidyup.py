import time
import pandas as pd
import requests
import os
from dotenv import load_dotenv

# --- CONFIGURATION ---

# --- CONFIGURATION ---
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
ENV_PATH = os.path.join(BASE_DIR, '..', '.env')
load_dotenv(ENV_PATH, override=True)
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
INPUT_CSV = os.path.join(BASE_DIR, '..', 'Data', 'OCPSearch_retail.csv')
OUTPUT_CSV = os.path.join(BASE_DIR, '..', 'Data', 'ontario_pharmacies_geocoded.csv')
API_KEY = os.getenv("Google_Geocoding_API_KEY")
if not API_KEY:
    raise ValueError("Google_Geocoding_API_KEY was not found (got None).")
# Adjust these if your CSV column headers use different capitalization/names
COL_ADDR1 = "Address_1"
COL_ADDR2 = "Address_2"
COL_CITY = "City"
COL_ZIP = "Zip"

GEOCODE_URL = "https://maps.googleapis.com/maps/api/geocode/json"


def build_address(row):
    """Combine non-empty address fields cleanly with commas."""
    parts = [
        row.get(COL_ADDR1, ""),
        row.get(COL_ADDR2, ""),
        row.get(COL_CITY, ""),
        row.get(COL_ZIP, ""),
    ]
    articulated_address = ", ".join(str(p).strip() for p in parts if str(p).strip())
    print(articulated_address)
    return articulated_address


def get_street_and_route(address, session):
    """Query Google Geocoding API and return (street_number, route)."""
    if not address:
        return "", ""

    params = {
        "address": address,
        "region": "ca",  # Bias results toward Canada
        "key": API_KEY,
    }

    try:
        resp = session.get(GEOCODE_URL, params=params, timeout=10)
        resp.raise_for_status()
        data = resp.json()

        if data.get("status") != "OK" or not data.get("results"):
            err = data.get("error_message", "No error message provided")
            print(
                f"Geocode failed ({data.get('status')}): {address}\n  -> Reason: {err}"
            )
            if data.get("status") == "REQUEST_DENIED":
                raise SystemExit("Stopping: fix API key/project configuration first.")
            return "", "", "", ""

        components = data["results"][0].get("address_components", [])
        location = data["results"][0].get("location", {})
        lat = location.get("latitude", "")
        lng = location.get("longitude", "")
        street_number = ""
        route = ""
        postal_code = ""

        for comp in components:
            types = comp.get("types", [])
            if "street_number" in types:
                street_number = comp.get("long_name", "")
            elif "route" in types:
                route = comp.get("long_name", "")  # Change to "short_name" for e.g. "St" instead of "Street"

        return street_number, route, lat, lng

    except requests.RequestException as e:
        print(f"Request error for '{address}': {e}")
        return "", "", "", ""


def main():
    # Read all columns as strings so postal codes, IDs, and phone numbers don't get reformatted
    df = pd.read_csv(INPUT_CSV, dtype=str).fillna("")

    # TIP: Uncomment the line below to test on just the first 5 rows before running the full file
    # df = df.head(5).copy()

    street_numbers = []
    routes = []
    lats = []
    lngs = []

    with requests.Session() as session:
        total = len(df)
        for i, (_, row) in enumerate(df.iterrows(), start=1):
            full_address = build_address(row)
            st_num, route, lat, lng = get_street_and_route(full_address, session)
            street_numbers.append(st_num)
            routes.append(route)
            lats.append(lat)
            lngs.append(lng)


            if i % 50 == 0 or i == total:
                print(f"Processed {i}/{total}")

            # Small delay to stay comfortably under API rate limits
            time.sleep(0.05)

    # Add the two new columns at the end
    df["street_number"] = street_numbers
    df["route"] = routes
    df["latitude"] = lats
    df["longitude"] = lngs

    df.to_csv(OUTPUT_CSV, index=False)
    print(f"Done! Saved output to {OUTPUT_CSV}")


if __name__ == "__main__":
    main()