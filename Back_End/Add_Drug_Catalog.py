import os
import requests
from dotenv import load_dotenv
from pymongo import MongoClient, UpdateOne

load_dotenv()

mongo_user = os.getenv("MongoDB_Username")
mongo_pass = os.getenv("MongoDB_Password")
client = MongoClient(
    f"mongodb+srv://{mongo_user}:{mongo_pass}@pharmacomparedata1.tu3p29k.mongodb.net/?retryWrites=true&w=majority"
)
drug_catalog = client["Drug_Price"]["drug_catalog"]

BASE_URL = "https://health-products.canada.ca/api/drug"

def fetch_json(endpoint):
    print(f"Downloading {endpoint}...")
    resp = requests.get(f"{BASE_URL}/{endpoint}/?lang=en&type=json", timeout=120)
    resp.raise_for_status()
    return resp.json()

def sync_drugs_to_mongodb():
    # 1. 下載三張表
    products = fetch_json("drugproduct")
    ingredients = fetch_json("activeingredient")
    statuses = fetch_json("status")

    print(f"Downloaded: {len(products)} products, {len(ingredients)} ingredients, {len(statuses)} statuses")
    if products:
        print("Sample product:", products[0])
    if ingredients:
        print("Sample ingredient:", ingredients[0])
    if statuses:
        print("Sample status:", statuses[0])

    # 2. 找出目前狀態為 MARKETED 的 drug_code（不分大小寫，並相容欄位有無）
    marketed_codes = set()
    for s in statuses:
        status_val = str(s.get("status") or "").strip().upper()
        flag = s.get("current_status_flag")
        is_current = (flag is None) or (str(flag).strip().upper() == "Y")
        if status_val == "MARKETED" and is_current:
            marketed_codes.add(str(s.get("drug_code")))

    print(f"Matched MARKETED drug_codes: {len(marketed_codes)}")

    # 3. 依 drug_code 整理所有成分與劑量
    ing_map = {}
    for ing in ingredients:
        code = str(ing.get("drug_code"))
        name = (ing.get("ingredient_name") or "").strip()
        strength = str(ing.get("strength") or "").strip()
        unit = (ing.get("strength_unit") or "").strip()
        dosage_val = str(ing.get("dosage_value") or "").strip()
        dosage_unit = (ing.get("dosage_unit") or "").strip()
        if not name:
            continue

        # 例如 "METFORMIN HYDROCHLORIDE 500MG" 或 "BENZYDAMINE HYDROCHLORIDE 0.15% W/V"
        dose_part = f"{strength}{unit}"
        if dosage_val or dosage_unit:
            extra = f"{dosage_val}{dosage_unit}"
            dose_part = f"{dose_part} {extra}".strip() if not dosage_val else f"{dose_part}/{extra}"

        label = f"{name} {dose_part}".strip()
        ing_map.setdefault(code, []).append(label)

    # 4. 合併並準備寫入 MongoDB
    operations = []
    count_written = 0
    for p in products:
        code = str(p.get("drug_code"))
        din = str(p.get("drug_identification_number") or "").strip()

        if not din or code not in marketed_codes:
            continue

        ing_list = ing_map.get(code, [])
        doc = {
            "din": din,
            "drug_code": p.get("drug_code"),
            "brand_name": (p.get("brand_name") or "").strip(),
            "ingredients": ing_list,
            "ingredients_text": ", ".join(ing_list),
            "company_name": (p.get("company_name") or "").strip(),
        }

        operations.append(
            UpdateOne({"din": din}, {"$set": doc}, upsert=True)
        )
        count_written += 1

        if len(operations) >= 1000:
            drug_catalog.bulk_write(operations, ordered=False)
            operations.clear()

    if operations:
        drug_catalog.bulk_write(operations, ordered=False)

    print(f"Prepared/upserted operations: {count_written}")

    # 5. 建立索引
    drug_catalog.create_index("din", unique=True)
    drug_catalog.create_index([("brand_name", "text"), ("ingredients_text", "text")])
    client["Drug_Price"]["pharmacy_drug_list"].create_index("medication.din")

    print("Sync complete! Total drugs in catalog:", drug_catalog.count_documents({}))

if __name__ == "__main__":
    sync_drugs_to_mongodb()