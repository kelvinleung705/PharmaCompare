from flask import Flask, render_template, request, jsonify
from pymongo import MongoClient
from urllib.parse import quote_plus
import base64
import os
import re
from dotenv import load_dotenv

load_dotenv()
app = Flask(__name__)

# Connect to MongoDB (fill in your cluster host, database name, and collection name from add_pharmacy_drug_receipt.py)
mongo_user = os.getenv("MongoDB_Username")
mongo_pass = os.getenv("MongoDB_Password")
client = MongoClient(f"mongodb+srv://{mongo_user}:{mongo_pass}@pharmacomparedata1.tu3p29k.mongodb.net/?retryWrites=true&w=majority")
pharmacy_collection = client["Drug_Price"]["pharmacy_drug_list"]
drug_catalog_collection = client["Drug_Price"]["drug_catalog"]

@app.route('/', methods=['POST', 'GET'])
def index():
    image_data = None
    google_geocoding_api_key = os.getenv("Google_Geocoding_API_KEY")
    if request.method == 'POST':
        file = request.files['image']
        if file:
            image_read_stream = file.read()
            image_encoded = base64.b64encode(image_read_stream).decode('utf-8')
            image_type = file.content_type
            image_data = f'data:{image_type};base64,{image_encoded}'

    pharmacies = []
    for doc in pharmacy_collection.find({}, {"pharmacy ident": 1, "pharmacy name": 1, "pharmacy address": 1, "location": 1, "fee": 1,"fee date": 1}):
        loc = doc.get("location")
        if not isinstance(loc, dict):
            continue

        # Handles either GeoJSON {"type": "Point", "coordinates": [lng, lat]} or {"lat": ..., "lng": ...}
        if "coordinates" in loc and len(loc["coordinates"]) == 2:
            lng, lat = loc["coordinates"]
        elif "lat" in loc and "lng" in loc:
            lat, lng = loc["lat"], loc["lng"]
        else:
            continue

        fee_date = doc.get("fee date")
        fee_date_str = fee_date.strftime("%Y-%m-%d") if fee_date else ""

        pharmacies.append({
            "ident": doc.get("pharmacy ident") or str(doc["_id"]),  # <-- ADD THIS LINE
            "name": doc.get("pharmacy name", "Pharmacy"),
            "address": doc.get("pharmacy address", ""),
            "fee": doc.get("fee"),
            "fee_date": fee_date_str,
            "lat": lat,
            "lng": lng,
        })

    return render_template(
        'uploadImageWebSocket.html',
        image_data=image_data,
        google_map_api=google_geocoding_api_key,
        pharmacies=pharmacies,
    )

@app.route('/api/search_drugs', methods=['GET'])
def search_drugs():
    query = request.args.get('q', '').strip()
    search_by = request.args.get('by', 'all')

    if not query:
        return jsonify([])

    # Escape special regex characters for safe searching
    safe_query = re.escape(query)
    regex_filter = {"$regex": safe_query, "$options": "i"}

    if search_by == 'din':
        mongo_filter = {"din": regex_filter}
    elif search_by == 'brand_name':
        mongo_filter = {"brand_name": regex_filter}
    elif search_by == 'drug_code':
        # drug_code is stored as a number (e.g., 9268) in your MongoDB
        if query.isdigit():
            mongo_filter = {"drug_code": int(query)}
        else:
            return jsonify([])
    elif search_by == 'ingredient':
        mongo_filter = {"ingredients_text": regex_filter}
    else:  # 'all'
        or_conditions = [
            {"din": regex_filter},
            {"brand_name": regex_filter},
            {"ingredients_text": regex_filter}
        ]
        if query.isdigit():
            or_conditions.append({"drug_code": int(query)})
        mongo_filter = {"$or": or_conditions}

    # Exclude _id (ObjectId cannot be directly converted to JSON) and limit to 20 results
    projection = {
        "_id": 0,
        "din": 1,
        "brand_name": 1,
        "company_name": 1,
        "drug_code": 1,
        "ingredients_text": 1
    }

    results = list(drug_catalog_collection.find(mongo_filter, projection).limit(20))
    for drug in results:
        print(drug)
    return jsonify(results)

@app.route('/api/drug_prices', methods=['GET'])
def get_drug_prices():
    din = request.args.get('din', '').strip()
    if not din:
        return jsonify({})

    cursor = pharmacy_collection.find(
        {"medication.din": din},
        {
            "_id": 1,
            "pharmacy ident": 1,
            "medication": {"$elemMatch": {"din": din}},  # <-- ONLY returns the 1 matching drug
        },
    )

    prices = {}
    for doc in cursor:
        meds = doc.get("medication") or []
        if not meds:
            continue
        ident = doc.get("pharmacy ident") or str(doc["_id"])
        prices[ident] = {
            "cost": meds[0].get("cost"),
            "pill_type": meds[0].get("pill type"),
        }

    return jsonify(prices)


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5000))
    app.run(host='0.0.0.0', port=port)