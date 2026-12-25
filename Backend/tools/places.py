"""Builds Backend/data/places.json, the list behind the search suggestions.

curl -A "your-app/1.0" --data-urlencode "data@places.overpassql" -o raw.json https://overpass-api.de/api/interpreter
python places.py raw.json ../data/places.json
Data: OpenStreetMap contributors, ODbL.
"""
import json, math, re, sys, unicodedata

RANK = {'city': 9, 'town': 8, 'railway': 9, 'aeroway': 9, 'mall': 7, 'bus_station': 8, 'suburb': 7, 'hospital': 6, 'university': 6,
        'college': 5, 'neighbourhood': 5, 'quarter': 5, 'attraction': 6, 'museum': 5, 'cinema': 5, 'marketplace': 6, 'stadium': 5,
        'junction': 5, 'station': 8, 'military': 5, 'locality': 4, 'village': 4, 'park': 4, 'tower': 6, 'bus_stop': 3, 'hamlet': 2}
KEYS = ['railway', 'aeroway', 'amenity', 'shop', 'tourism', 'leisure', 'historic', 'man_made', 'office', 'junction', 'public_transport', 'landuse', 'place', 'highway']

def plain(text):
    text = ''.join(c for c in unicodedata.normalize('NFD', text) if not unicodedata.combining(c))
    return re.sub(r'\s+', ' ', text).strip()

def km(a, b):
    return math.hypot(a[0] - b[0], (a[1] - b[1]) * math.cos(math.radians(30.3))) * 111.2

raw = json.load(open(sys.argv[1], encoding='utf8'))['elements']
items, areas, cities = [], [], []
for e in raw:
    t = e['tags']
    name = plain(t.get('name:en') or t['name'])
    spot = e.get('center') or e
    if not re.search('[A-Za-z]{2}', name) or 'lat' not in spot: continue
    at = (round(spot['lat'], 5), round(spot['lon'], 5))
    key = next(k for k in KEYS if k in t)
    kind = t[key] if key not in ('railway', 'aeroway', 'junction') else key
    if key == 'place' and kind in ('city', 'town'): cities.append((name, at, 14 if kind == 'city' else 5))
    if key == 'place' and kind in ('suburb', 'neighbourhood', 'quarter', 'village', 'locality'): areas.append((name, at))
    other = ' '.join(plain(t[k]) for k in ('alt_name', 'short_name', 'old_name', 'loc_name') if k in t and re.search('[A-Za-z]', t[k]))
    items.append((RANK.get(kind, 3), name, at, other))

out, seen = [], {}
for rank, name, at, other in sorted(items, key=lambda i: (-i[0], i[1])):
    if any(km(at, old) < 1.2 for old in seen.get(name.lower(), [])): continue
    seen.setdefault(name.lower(), []).append(at)
    near = [(km(at, spot), area) for area, spot in areas if area != name]
    area = min(near) if near else (9, '')
    town = min((km(at, spot) / reach, city) for city, spot, reach in cities)
    # `other` is searched but not shown
    parts = [name, area[1] if area[0] < 1.5 and rank < 8 else '', town[1] if town[0] < 1.6 else '']
    out.append([', '.join(dict.fromkeys(p for p in parts if p)), at[0], at[1], rank, other])
with open(sys.argv[2], 'w', encoding='utf8', newline='\n') as f:
    f.write('[\n' + ',\n'.join(json.dumps(p, ensure_ascii=False) for p in out) + '\n]\n')
print(len(out), 'places')
