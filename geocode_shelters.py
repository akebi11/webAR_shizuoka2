# -*- coding: utf-8 -*-
"""
国土地理院ジオコーディングAPIを使って避難所の座標を取得し
web/shelters.json を生成するスクリプト
（完全無料・登録不要）
"""
import sys
import time
import json
import urllib.request
import urllib.parse

sys.stdout.reconfigure(encoding='utf-8')

SHELTERS_RAW = [
    # ページ1（No.1〜12）
    {"name": "清水小学校",             "address": "静岡市清水区清水7-9",          "type": "school"},
    {"name": "清水南小学校",           "address": "静岡市清水区庵原1-107",        "type": "school"},
    {"name": "庵原小学校",             "address": "静岡市清水区庵原1-86",         "type": "school"},
    {"name": "庵原北小学校",           "address": "静岡市清水区庵原1-94",         "type": "school"},
    {"name": "清水ふれあいセンター",   "address": "静岡市清水区東横田3-18",       "type": "center"},
    {"name": "新興小学校",             "address": "静岡市清水区新興2-4-47",       "type": "school"},
    {"name": "清水障害者支援センター", "address": "静岡市清水区駒越北町1-17-1",   "type": "center"},
    {"name": "辻村小学校",             "address": "静岡市清水区辻村2-1-1",        "type": "school"},
    {"name": "清水中央中学校",         "address": "静岡市清水区辻2-11-1",         "type": "school"},
    {"name": "袖師小学校",             "address": "静岡市清水区新東海橋1-23-1",   "type": "school"},
    {"name": "清水総合福祉センター",   "address": "静岡市清水区袖師50",           "type": "center"},
    {"name": "辻堂ふれあいセンター",   "address": "静岡市清水区辻1-79",           "type": "center"},
    # ページ2（No.13〜22）
    {"name": "辻堂小学校",             "address": "静岡市清水区辻5-70",           "type": "school"},
    {"name": "高橋小学校",             "address": "静岡市清水区高橋1-96-3",       "type": "school"},
    {"name": "大内小学校",             "address": "静岡市清水区大内41",           "type": "school"},
    {"name": "長崎中部小学校",         "address": "静岡市清水区長崎14-2",         "type": "school"},
    {"name": "和田小学校",             "address": "静岡市清水区平和1-7-1",        "type": "school"},
    {"name": "上原中学校",             "address": "静岡市清水区平和2-2-1",        "type": "school"},
    # ページ3（No.23〜30）
    {"name": "和田北小学校",           "address": "静岡市清水区横砂2-1",          "type": "school"},
    {"name": "北ふれあいセンター",     "address": "静岡市清水区下宿2-14-1",       "type": "center"},
    {"name": "飯田東小学校",           "address": "静岡市清水区下江3-1-46",       "type": "school"},
    {"name": "飯田小学校",             "address": "静岡市清水区下1353-1",         "type": "school"},
    {"name": "飯田南小学校",           "address": "静岡市清水区飯田2095-2",       "type": "school"},
    {"name": "飯田北小学校",           "address": "静岡市清水区南矢部234-1",      "type": "school"},
]

def geocode_gsi(query):
    """国土地理院ジオコーディングAPI（無料・登録不要）"""
    q = urllib.parse.quote(query)
    url = f"https://msearch.gsi.go.jp/address-search/AddressSearch?q={q}"
    req = urllib.request.Request(url, headers={"User-Agent": "EvacuationMapApp/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=10) as res:
            data = json.loads(res.read())
            if data and len(data) > 0:
                coords = data[0]["geometry"]["coordinates"]
                return float(coords[1]), float(coords[0])  # [lng, lat] → (lat, lng)
    except Exception as e:
        print(f"  エラー: {e}")
    return None, None

results = []
print(f"合計 {len(SHELTERS_RAW)} 件をジオコーディング中（国土地理院API）...\n")

for s in SHELTERS_RAW:
    lat, lng = None, None

    # 1. 住所で検索
    lat, lng = geocode_gsi(s["address"])
    time.sleep(0.3)

    # 2. 失敗したら施設名 + 市区 で検索
    if not lat:
        lat, lng = geocode_gsi(f"{s['name']} 静岡市清水区")
        time.sleep(0.3)

    if lat and lng:
        results.append({
            "name":    s["name"],
            "address": s["address"],
            "lat":     round(lat, 6),
            "lng":     round(lng, 6),
            "type":    s["type"],
        })
        print(f"OK  {s['name']}: {lat:.5f}, {lng:.5f}")
    else:
        print(f"NG  {s['name']} ({s['address']}): 座標取得失敗")

print(f"\n結果: {len(results)}/{len(SHELTERS_RAW)} 件取得成功")

out_path = r"C:\Users\towaa\ar-evacuation-demo\web\shelters.json"
with open(out_path, "w", encoding="utf-8") as f:
    json.dump(results, f, ensure_ascii=False, indent=2)
print(f"保存: {out_path}")
