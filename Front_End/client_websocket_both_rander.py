from flask import Flask, render_template, request
from pymongo import MongoClient
from urllib.parse import quote_plus
import base64
import os
from dotenv import load_dotenv

load_dotenv()
app = Flask(__name__)

# Connect to MongoDB (fill in your cluster host, database name, and collection name from add_pharmacy_drug_receipt.py)
mongo_user = os.getenv("MongoDB_Username")
mongo_pass = os.getenv("MongoDB_Password")
client = MongoClient(f"mongodb+srv://{mongo_user}:{mongo_pass}@pharmacomparedata1.tu3p29k.mongodb.net/?retryWrites=true&w=majority")
collection = client["Drug_Price"]["pharmacy_drug_list"]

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
    for doc in collection.find({}, {"pharmacy name": 1, "pharmacy address": 1, "location": 1, "fee": 1,"fee date": 1}):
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
            "name": doc.get("pharmacy name", "Pharmacy"),
            "address": doc.get("pharmacy address", ""),
            "fee": doc.get("fee"),  # ← 加上這裡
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


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5000))
    app.run(host='0.0.0.0', port=port)