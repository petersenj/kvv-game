"""Pack Karlsruhe's LoD2 CityJSON into independent 192 m tiles.

    python build-city.py cityjson.zip karlsruhe.osm.pbf [--boundary ka.geojson]

Requires osmium, pyproj, orjson and Shapely >= 2.1 with GEOS >= 3.10.
City of Karlsruhe, Liegenschaftsamt, CC BY 4.0
https://transparenz.karlsruhe.de/dataset/3d-gebaudemodell-der-stadt-karlsruhe
OpenStreetMap contributors, ODbL (Geofabrik Karlsruhe extract).

The city model supplies the surveyed mass and roofs. OSM identifies the rail
corridor and adds architectural tags where footprints agree. The optional
boundary is a geometry in simulator metres for clipping the regional data.
The game's rail-data.json helps place canopy supports, open two passages
over the line and omit duplicate platform fixtures.
"""
import argparse
import base64
import math
import re
import struct
import zlib
from collections import Counter, defaultdict
from pathlib import Path
from zipfile import ZipFile

import orjson
import osmium as osm
import shapely as geo
from pyproj import Transformer

TILE = 192
EAST, NORTH = 456000, 5428000
SRC = Path(__file__).resolve().parents[1] / 'src/data'
project = Transformer.from_crs(4326, 25832, always_xy=True).transform
stats = Counter()

# Wire format, shared with city.js. Unknown finishes are chosen by the renderer.
PLAIN, GARAGE, HOUSE, PERIOD, FLATS, OFFICE, HALL, CHURCH, CIVIC, GLASS, STATION, TANK, CANOPY = range(13)
WALLS = {'sandstone': 1, 'stone': 1, 'brick': 2, 'metal': 3, 'wood': 4,
         'timber_framing': 4, 'concrete': 5, 'cladding': 5}
ROOFS = {'roof_tiles': 1, 'tiles': 1, 'slate': 2, 'metal': 3, 'copper': 3,
         'zinc': 3, 'concrete': 4, 'gravel': 4, 'tar_paper': 4,
         'grass': 5, 'green': 5, 'glass': 6, 'sandstone': 7}
COLOURS = {
    'white': 'efece6', 'black': '474849', 'grey': '999794', 'silver': 'b6bcc0',
    'lightgrey': 'cccac4', 'darkgrey': '626262', 'red': 'b15641', 'darkred': '874739',
    'brown': '90644d', 'beige': 'deceb4', 'cream': 'ede0c5', 'ivory': 'efe6d3',
    'yellow': 'e3bf7c', 'lightyellow': 'eddbad', 'orange': 'ce8659', 'pink': 'deb29e',
    'blue': '6886a0', 'lightblue': 'b3c8d6', 'green': '72886c', 'lightgreen': 'afc5a1',
    'terracotta': 'b86544', 'copper': '699383', 'sandstone': 'c89774',
}


def colour(value):
    value = value.lower().replace('gray', 'grey').replace('_', '')
    value = COLOURS.get(value, value.lstrip('#'))
    return bytes.fromhex(value) if re.fullmatch('[a-f0-9]{6}', value) else b''


def varint(number):
    """Unsigned LEB128. Most vertex references take one byte."""
    data = bytearray()
    while number >= 128:
        data.append(128 | (number & 127))
        number >>= 7
    data.append(number)
    return data


def points(way):
    ll = [(p.lon, p.lat) for p in way.nodes if p.location.valid()]
    if not ll:
        return []
    xs, ys = project(*zip(*ll))
    return [(round(x - EAST, 2), round(NORTH - y, 2)) for x, y in zip(xs, ys)]


def read_osm(source, boundary):
    members, edges = {}, defaultdict(list)
    if boundary:
        for r in osm.FileProcessor(source, osm.osm.RELATION).with_filter(osm.filter.IdFilter([62518])):
            members = {m.ref: m.role for m in r.members if m.type == 'w'}

    rails, polygons, tags, entries, shops = [], [], [], [], []
    # Keep only useful named features in the city, not the whole regional PBF.
    extras = {'building:material', 'building:colour', 'building:levels',
              'roof:material', 'roof:colour', 'historic', 'heritage',
              'building:architecture', 'start_date', 'shop', 'amenity', 'name'}
    keys = osm.filter.KeyFilter('railway', 'building', 'boundary', 'entrance', 'shop', 'amenity')
    features = osm.FileProcessor(source).with_locations().with_filter(keys)
    for obj in features:
        if obj.is_node():
            if not (8.25 < obj.lon < 8.57 and 48.91 < obj.lat < 49.11):
                continue
            entry = obj.tags.get('entrance') in {'yes', 'main', 'home', 'shop'}
            shop = 'shop' in obj.tags or obj.tags.get('amenity') in {'cafe', 'bank', 'restaurant', 'pharmacy'}
            if entry or shop:
                x, y = project(obj.lon, obj.lat)
                point = geo.Point(x - EAST, NORTH - y)
                if entry:
                    entries.append(point)
                if shop:
                    shops.append(point)
            continue
        if not obj.is_way() or not obj.nodes:
            continue
        if obj.id in members:
            edges[members[obj.id]].append(geo.LineString(points(obj)))
        if obj.tags.get('railway') in {'rail', 'tram', 'light_rail'}:
            coords = points(obj)
            if len(coords) >= 2:
                rails.append(geo.LineString(coords))
        if 'building' not in obj.tags or not obj.is_closed() or not obj.nodes[0].location.valid():
            continue
        p = obj.nodes[0]
        if not (8.25 < p.lon < 8.57 and 48.91 < p.lat < 49.11):
            continue
        tag = dict(obj.tags)
        if not (extras & tag.keys()) and tag['building'] not in {'roof', 'church', 'cathedral', 'castle', 'train_station', 'retail'}:
            continue
        coords = points(obj)
        if len(coords) >= 4:
            footprint = geo.Polygon(coords)
            if footprint.is_valid and footprint.area > 1:
                polygons.append(footprint)
                tags.append(tag)
    if boundary:
        outer, inner = (geo.unary_union(geo.polygonize(edges[role])) for role in ('outer', 'inner'))
        polygon = outer.difference(inner)
        if not polygon.is_valid or polygon.area < 1.7e8:
            raise ValueError('Incomplete Stadtkreis Karlsruhe boundary')
        boundary.write_text(geo.to_geojson(polygon))
    return geo.STRtree(rails), geo.STRtree(polygons), tags, geo.STRtree(entries), geo.STRtree(shops)


def match(footprint, tree, tags):
    """Skip parts, neighbouring addresses and larger enclosing complexes."""
    best, result = .48, {}
    for i in tree.query(footprint):
        other = tree.geometries[i]
        area = other.area + footprint.area
        if 2 * min(footprint.area, other.area) < best * area:
            continue
        overlap = 2 * footprint.intersection(other).area / area
        if overlap > best:
            best, result = overlap, tags[i]
    return result


def appearance(a, tag, wide, distance):
    code = a['function']
    kind, finish = tag.get('building'), tag.get('building:material')
    name = a.get('objektname', '') or tag.get('name', '')
    flat = a['hauptdachtyp_code'] == '1000'
    height = a['measuredHeight']
    historical = ('heritage' in tag or 'historic' in tag or
                  (tag.get('start_date', '')[:4].isdigit() and int(tag['start_date'][:4]) < 1935))
    wall, roof = WALLS.get(finish, 0), ROOFS.get(tag.get('roof:material'), 0)
    paint, covering = colour(tag.get('building:colour', '')), colour(tag.get('roof:colour', ''))
    if code in ('51009_1610', '80000_1483') or kind == 'roof' or (code == '80000_2000' and (not kind or distance < 3)):
        style = CANOPY
        if distance < 1 and 'BOGENDACH' in a['dachtypen_liste_bezeichnungen']:
            roof = 6  # Glazed train shed over the Hbf platforms.
    elif name == 'Pyramide' or tag.get('building:shape') == 'pyramid':
        style, wall, roof = PLAIN, 1, 7
    elif name == 'Hauptbahnhof':
        style, wall, paint = STATION, 1, colour('d4b992')
    elif code == '31001_3041' or kind in ('church', 'cathedral', 'chapel'):
        style = CHURCH
        if height > 25 and not finish:
            wall = 1
        if name in ('Bernharduskirche', 'Christuskirche', 'Lutherkirche'):
            paint = paint or colour('b87758' if name == 'Bernharduskirche' else 'ba9576')
            covering = covering or colour('55575c')
    elif ('Gottesaue' in name and 'Schloss' in name) or kind == 'castle':
        style, wall = CIVIC, 1
        paint, covering = paint or colour('d9ae89'), covering or colour('87513e')
    elif code == '51003_1205' or kind in ('tank', 'silo'):
        style, wall = TANK, 3
    elif code == '31001_2463' or kind in ('garage', 'garages'):
        style = GARAGE
    elif code in ('31001_2723', '31001_2523', '80000_1000') or height < 2.6:
        style = PLAIN
    elif finish == 'glass' or code == '31001_2740':
        style = GLASS
    elif code in ('31001_2112', '31001_2120', '31001_2140', '31001_3211') or kind in ('industrial', 'warehouse'):
        style = HALL
    elif historical or (not flat and code in ('31001_3012', '31001_3031', '31001_3034', '31001_3023')):
        style = CIVIC if code.startswith('31001_30') else PERIOD
    elif code in ('31001_2020', '31001_2050', '31001_3010') or kind in ('commercial', 'office'):
        style = OFFICE if flat or height > 26 else PERIOD
    elif flat or height > 27:
        style = FLATS if height < 22 or code == '31001_1010' else OFFICE
    elif height > 13 and wide:
        style = PERIOD
    else:
        style = HOUSE
    return style, wall, roof, paint, covering


def planar(ring, roof):
    # Project onto a non-degenerate coordinate plane. Area and orientation
    # change under this affine projection, polygon containment does not.
    if roof:
        return [(x, z) for x, y, z in ring]
    xs, _, zs = zip(*ring)
    axis = 0 if max(xs) - min(xs) > max(zs) - min(zs) else 2
    return [(p[axis], p[1]) for p in ring]


def triangulate(rings, roof):
    """Use a fan only if every triangle has the same winding and nonzero area."""
    outer = rings[0]
    if len(outer) < 3:
        return []
    ring = planar(outer, roof)
    x, y = ring[0]
    turns = [(u-x)*(b-y) - (v-y)*(a-x) for (u, v), (a, b) in zip(ring[1:], ring[2:])]
    if len(rings) == 1 and (min(turns) > 0 or max(turns) < 0):
        return None
    holes = [planar(r, roof) for r in rings[1:] if len(r) >= 3]
    poly = geo.Polygon(ring, holes)
    if not poly.is_valid:
        poly = geo.make_valid(poly)
    if poly.area < .5:
        return []
    flat = ring + [p for h in holes for p in h]
    lookup = {p: i for i, p in enumerate(flat)}
    indices = []
    for tri in geo.constrained_delaunay_triangles(poly).geoms:
        ids = []
        for u, v in list(tri.exterior.coords)[:3]:
            i = lookup.get((u, v))
            if i is None:  # Snapping two nearly coincident edges can split one.
                i = min(range(len(flat)), key=lambda j: (u-flat[j][0])**2 + (v-flat[j][1])**2)
            ids.append(i)
        if len(set(ids)) == 3:
            indices.extend(ids)
    return indices


def simplify_curves(faces):
    """Reduce only oversampled loops, notably the 744-sided storage tanks.

    Apply the same collapses to every adjacent wall. Keep changes in height
    and vertices shared by three or more edges, even on a smooth arc.
    """
    loops = [r for roof, rings in faces if roof for r in rings if len(r) >= 240]
    if not loops:
        return faces
    neighbours, heights = defaultdict(set), defaultdict(set)
    for _, rings in faces:
        for r in rings:
            for i, (x, y, z) in enumerate(r):
                q = r[i-1][::2]
                if q != (x, z):
                    neighbours[x, z].add(q)
                    neighbours[q].add((x, z))
                heights[x, z].add(y)
    remap = {}
    for loop in loops:
        outline = [p[::2] for p in loop]
        # 1.25 units at 2 cm each. No simplification for ordinary buildings.
        keep = set(geo.LineString(outline + [outline[0]]).simplify(1.25).coords)
        last = outline[0]
        for i, point in enumerate(outline):
            if (point in keep or len(neighbours[point]) != 2 or
                    heights[point] != heights[outline[i-1]] or
                    heights[point] != heights[outline[(i+1) % len(outline)]]):
                last = point
            else:
                remap[point] = last
    out = []
    for roof, rings in faces:
        result = []
        for ring in rings:
            reduced = []
            for x, y, z in ring:
                u, v = remap.get((x, z), (x, z))
                if not reduced or (u, y, v) != reduced[-1]:
                    reduced.append((u, y, v))
            if reduced and reduced[0] == reduced[-1]:
                reduced.pop()
            if len(reduced) >= 3:
                result.append(reduced)
        if result:
            out.append((roof, result))
    stats['redundant segments'] += len(faces) - len(out)
    return out


def upright(a, b, height):
    return False, [[(a[0], 0, a[1]), (b[0], 0, b[1]), (b[0], height, b[1]), (a[0], height, a[1])]]


def roof_triangles(faces):
    """Keep the rendered roof planes for locating posts under a pitched roof."""
    for roof, rings in faces:
        if not roof:
            continue
        corners = [p for ring in rings for p in ring]
        indices = triangulate(rings, True)
        if indices is None:
            indices = [p for i in range(1, len(corners)-1) for p in (0, i, i+1)]
        for i in range(0, len(indices), 3):
            yield [corners[k] for k in indices[i:i+3]]


def post_top(x, z, triangles):
    # Barycentric interpolation avoids floating posts at the edge of a vault.
    for (a, h, b), (c, j, d), (e, k, f) in triangles:
        area = (c-a)*(f-b) - (d-b)*(e-a)
        if not area:
            continue
        u = ((x-a)*(f-b) - (z-b)*(e-a)) / area
        v = ((c-a)*(z-b) - (d-b)*(x-a)) / area
        if min(u, v, 1-u-v) >= -1e-6:
            return round(h + u*(j-h) + v*(k-h))


def vault_ribs(faces):
    """Fit inferred steel ribs to the measured longitudinal roof strips."""
    strips = []
    neighbours = defaultdict(list)
    for roof, rings in faces:
        if not roof:
            continue
        ring = rings[0]
        edges = [tuple(sorted((p, ring[i-1]))) for i, p in enumerate(ring)
                 if math.dist(p[::2], ring[i-1][::2]) > 30*50]
        if len(edges) == 2:
            strips.append(edges)
            a, b = edges
            neighbours[a].append(b)
            neighbours[b].append(a)
    if not strips:
        return []
    span = math.dist(*strips[0][0]) / 50
    steps = round(span / (10 if span > 80 else 7))
    depth, half_width = (24, 6) if span > 80 else (14, 4)

    def point(edge, t):
        x, y, z = (round(a+(b-a)*t) for a, b in zip(*edge))
        # Taper the section at the low valleys between adjacent arches.
        return (x, y, z), (x, y-min(depth, max(5, y-206)), z)

    # Columns follow the valleys and outside edges of the arches. Offset
    # the outer posts just inside the measured eaves.
    supports = []
    for i in range(steps+1):
        middle = (.7 + (span-1.4)*i/steps) / span
        for edge, near in neighbours.items():
            u, _ = point(edge, middle)
            if len(near) == 1:
                w, _ = point(near[0], middle)
                step = min(1, (half_width+5) / max(1, math.dist(u[::2], w[::2])))
                supports.append(tuple(round(a+(b-a)*step) for a, b in zip(u[::2], w[::2])))
            elif all(u[1] < point(other, middle)[0][1] for other in near):
                supports.append(u[::2])
        for a, b in strips:
            underside = []
            for side in (-1, 1):
                t = middle + side*half_width/(50*span)
                u, v = point(a, t)
                w, q = point(b, t)
                faces.append((False, [[u, w, q, v]]))
                underside.extend([v, q] if side < 0 else [q, v])
            faces.append((True, [underside]))
    return supports


def canopy(faces, footprint, origin, tracks, alignment, vaulted):
    """Open the closed LoD2 volume below a roof, retaining its real outlines."""
    heights = {}
    for roof, rings in faces:
        if roof:
            for r in rings:
                for x, y, z in r:
                    heights[x, z] = max(y, heights.get((x, z), 0))
    if not heights:
        return set()
    eave = min(heights.values())
    planes = list(roof_triangles(faces)) if max(heights.values()) > eave else []
    for roof, rings in faces:
        if roof:
            continue
        for i, ring in enumerate(rings):
            start = next((j for j, p in enumerate(ring) if p[1] > 5 and ring[j-1][1] <= 5), None)
            if start is None:
                continue
            # The survey can include intermediate ground vertices with no
            # corresponding roof point. Follow the actual upper profile twice
            # so the fascia stays thin, even at the crest of a curved bay.
            profile = {}
            for x, y, z in ring[start:] + ring[:start]:
                if y > 5:
                    profile[x, z] = max(y, profile.get((x, z), 0))
            top = [(x, y, z) for (x, z), y in profile.items()]
            rings[i] = top + [(x, max(0, y-(5 if vaulted and y <= 218 else 12)), z)
                              for x, y, z in reversed(top)]
    # Infer slim posts *inside* the measured footprint. Neither platform
    # columns nor the underside of an open shelter are surveyed by LoD2.
    rect = list(footprint.minimum_rotated_rectangle.exterior.coords)
    corner = rect[0]
    side = [(rect[i][0]-corner[0], rect[i][1]-corner[1]) for i in (1, 3)]

    def fractions(vector):
        length = math.hypot(*vector)
        if length < 3.8:
            return [.5]
        inset = min(.13, 1.1/length)
        steps = min(20, math.ceil((length-2*inset*length)/(8 if length < 80 else 13)))
        return [inset+(1-2*inset)*i/steps for i in range(steps+1)]

    first = len(faces)
    supports = vault_ribs(faces) if vaulted else []
    radius = 4 if eave < 275 else 9

    def post(x, z, flat_only=False):
        point = geo.Point(x/50 + origin[0], z/50 + origin[1])
        if not footprint.contains(point):
            return
        if (len(tracks.query(point, predicate='dwithin', distance=2.2)) or
                len(alignment.query(point, predicate='dwithin', distance=4.1))):
            return
        height = post_top(x, z, planes) if planes else eave
        if not height or (flat_only and height > eave):
            return
        corners = [(x+dx*radius, z+dz*radius) for dx, dz in ((1, 1), (-1, 1), (-1, -1), (1, -1))]
        for i in range(4):
            faces.append(upright(corners[i-1], corners[i], height))

    for x, z in supports:
        post(x, z)
    for s in fractions(side[0]):
        for t in fractions(side[1]):
            x, z = (corner[i] + s*side[0][i] + t*side[1][i] for i in range(2))
            post(round(50*(x-origin[0])), round(50*(z-origin[1])), bool(supports))
    if len(faces) == first:
        # A rounded kiosk or a narrow platform between two lines can lack
        # space at all four corners. Try one row of interior posts instead.
        short, long = sorted(side, key=lambda a: math.hypot(*a))
        for s in (.5, .35, .65):
            for t in fractions(long):
                x, z = (corner[i] + s*short[i] + t*long[i] for i in range(2))
                post(round(50*(x-origin[0])), round(50*(z-origin[1])))
            if len(faces) > first:
                break
    return set(range(first, len(faces))) if vaulted else set()


# The surveyed outer shells of two over-track buildings close down to grade.
# OSM building parts 251508369 and 97892137 put the occupied rooms above
# the tramway. The latter gives a minimum level of three, so estimate 10.2 m.
PASSAGES = {'bldg_DEBWL51140001qdY': 7, 'bldg_DEBWL51140001zec': 10.2}


def passage(faces, footprint, origin, tracks, alignment, clearance):
    nearby = tracks.query(footprint, predicate='dwithin', distance=3.0)
    lines = alignment.query(footprint, predicate='intersects')
    # The game derives two rails from a common smoothed centreline. Retain
    # room for both cars on the approach as well as the actual covered ways.
    mapped = geo.unary_union(tracks.geometries[nearby]).buffer(2.6)
    simulated = geo.unary_union(alignment.geometries[lines]).buffer(4.95)
    gap = mapped.union(simulated).simplify(.015)
    ceiling = footprint.intersection(gap)
    level = round(clearance*50)
    extra = []

    def local(x, z):
        return round(50*(x-origin[0])), round(50*(z-origin[1]))

    def sides(lines):
        for part in geo.get_parts(lines):
            coords = [local(*xy) for xy in part.coords]
            for a, b in zip(coords, coords[1:]):
                if a != b:
                    extra.append(upright(a, b, level))

    for roof, rings in faces:
        if roof:
            continue
        ring = rings[0]
        edge = [(x/50+origin[0], z/50+origin[1]) for x, y, z in ring if y <= 5]
        if len(edge) < 2:
            continue
        wall = geo.LineString(edge)
        if wall.intersects(gap):
            # Only cut the two crossing walls, so the adjacent wings and
            # storefronts keep their original ground-level silhouettes.
            rings[0] = [(x, max(level, y), z) for x, y, z in ring]
            sides(wall.difference(gap))
    exposed = len(extra)
    sides(gap.boundary.intersection(footprint))
    for piece in geo.get_parts(ceiling):
        perimeter = [local(*xy) for xy in list(piece.exterior.coords)[:-1]]
        extra.append((True, [[(x, level, z) for x, z in perimeter]]))
    faces.extend(extra)
    return set(range(len(faces)-len(extra)+exposed, len(faces)))


def nearest_wall(faces, origin, entries, tracks, footprint):
    """Map real entrances to facade bays, or choose one plausible frontage."""
    portals = {}
    candidates = []
    for index, (roof, rings) in enumerate(faces):
        if roof:
            continue
        ring = rings[0]
        # Orient from left to right when viewed from the exterior, even
        # when the source ring starts partway along the ground edge.
        start = next((i for i, p in enumerate(ring) if p[1] < 5 and ring[i-1][1] >= 5), 0)
        bottom = [(x/50 + origin[0], z/50 + origin[1]) for x, y, z in ring[start:]+ring[:start] if y < 5]
        if len(bottom) < 2:
            continue
        a, b = bottom[0], bottom[-1]
        length = math.dist(a, b)
        if length >= 2.2:
            candidates.append((index, a, b, length))
    if not candidates:
        return portals
    locations = entries.query(footprint, predicate='dwithin', distance=1.5)
    for i in sorted(locations):
        point = entries.geometries[i]
        best = 1.5
        for index, a, b, length in candidates:
            line = geo.LineString((a, b))
            d = line.distance(point)
            if d < best:
                best, choice = d, (index, line.project(point) / length)
        if best < 1.5:
            portals[choice[0]] = choice[1]
    if portals:
        stats['mapped entrances'] += len(portals)
    else:
        # A long wall towards the tracks is a better entrance than a party
        # wall or one of the very short returns around an oriel window.
        index, _, _, _ = min(candidates, key=lambda row:
            tracks.distance(geo.Point((row[1][0]+row[2][0])/2, (row[1][1]+row[2][1])/2)) - min(13, row[3])*.6)
        portals[index] = .5
    return portals


def encode(key, obj, vertices, footprint, base, distance, track, tag, entries, shops, tracks, alignment):
    a = obj['attributes']
    centroid = footprint.centroid
    tile = (math.floor(centroid.x / TILE), math.floor(centroid.y / TILE))
    origin = tuple((n + .5) * TILE for n in tile)
    style, wall, roof_mat, paint, covering = appearance(a, tag, footprint.area > 80, distance)
    if style == CANOPY:
        # A detached roof slab has a GroundSurface on its underside. The
        # separate measuredHeight includes the full clearance to the street.
        # Treating that underside as pavement put the Gerwigstraße depot
        # roofs 30 cm above the rails instead of about eight metres up.
        peak = max(vertices[i][2] for face in obj['geometry']
                   for ring in face['boundaries'][0] for i in ring)
        if peak - base < 1 and a['measuredHeight'] > 2:
            base = peak - a['measuredHeight']
            stats['elevated canopy slabs'] += 1
    retail = (a['function'] in ('31001_2050', '31001_2055') or 'shop' in tag or
              tag.get('building') == 'retail' or len(shops.query(footprint, predicate='contains')) > 0)
    # Quantize once for each building. Shared edges retain identical endpoints.
    coords = {}
    faces = []
    eaves = Counter()
    for g in obj['geometry']:
        surface = g['semantics']['surfaces'][0]['type']
        if surface == 'GroundSurface':
            continue
        roof = surface == 'RoofSurface'
        rings = []
        for boundary in g['boundaries'][0]:
            ring = []
            for i in boundary:
                if i not in coords:
                    x, y, h = vertices[i]
                    coords[i] = (round(50*(x-EAST-origin[0])), round(50*(h-base)), round(50*(NORTH-y-origin[1])))
                if not ring or ring[-1] != coords[i]:
                    ring.append(coords[i])
            if ring and ring[0] == ring[-1]:
                ring.pop()
            if len(ring) >= 3:
                rings.append(ring)
        if not rings:
            continue
        faces.append((roof, rings))
        if not roof:
            heights = [y for _, y, _ in rings[0]]
            if min(heights) <= 5 and max(heights) > 95:
                eave = min(h for h in heights if h > 95)
                eaves[round(eave / 10)] += float(g['semantics']['surfaces'][0]['Flaeche']) / max(1, max(heights))
    eave = eaves.most_common(1)[0][0]/5 if eaves else a['measuredHeight']
    storey = 3.65 if style in (PERIOD, CIVIC, OFFICE, STATION) else 3.06
    levels = max(1, round(eave / storey))
    try:
        mapped = int(float(tag.get('building:levels', '0')))
    except ValueError:
        mapped = 0
    if mapped > 0 and 2.4 < eave / mapped < 4.9:
        levels = mapped
        stats['mapped storeys'] += 1
    storey = max(2.4, min(4.9, eave/levels))
    if len(faces) > 240:
        faces = simplify_curves(faces)
    plain = set()
    if style == CANOPY:
        vaulted = roof_mat == 6 and 'BOGENDACH' in a['dachtypen_liste_bezeichnungen']
        plain = canopy(faces, footprint, origin, tracks, alignment, vaulted)
        roof_mat = roof_mat or 3
    portals = {}
    if style not in (PLAIN, TANK, CANOPY):
        portals = nearest_wall(faces, origin, entries, track, footprint)
    if key in PASSAGES:
        plain = passage(faces, footprint, origin, tracks, alignment, PASSAGES[key])
    payload, points = bytearray(), {}
    size = [1, 0, 0]
    count = 0
    for index, (roof, rings) in enumerate(faces):
        triangles = triangulate(rings, roof)
        if triangles == []:
            stats['degenerate faces'] += 1
            continue
        refs = [points.setdefault(p, len(points)) for r in rings for p in r]
        flags = int(roof) | (2 if triangles else 0)
        if index in plain:
            flags |= 8
        elif index in portals:
            flags |= 4 | (8 if retail else 0)
        payload += varint((len(refs)-3)*16 + flags)
        if flags & 4:
            payload.append(round(portals[index] * 255))
        for ref in refs:
            payload += varint(ref)
        if triangles:
            payload += varint(len(triangles))
            for ref in triangles:
                payload += varint(ref)
        count += 1
        size[1] += len(refs)
        size[2] += len(triangles) if triangles else 3*(len(refs)-2)
    if not count:
        raise ValueError('Missing surfaces ' + key)
    flags = wall | (roof_mat << 3) | (64 if paint else 0) | (128 if covering else 0)
    seed = zlib.crc32(key.encode()) % 256
    header = bytearray([style, flags, round(storey*20), seed]) + paint + covering
    header += varint(len(points)) + varint(count)
    # The eaves often repeat the footprint. A separate height array gives
    # deflate longer identical runs and still allows constant-time lookup.
    for x, _, z in points:
        header += struct.pack('<hh', x, z)
    for _, y, _ in points:
        header += struct.pack('<h', y)
    stats['surfaces'] += count
    stats['buildings'] += 1
    stats['vertices'] += len(points)
    stats['triangles'] += size[2] // 3
    stats['matched OSM tags'] += bool(tag)
    stats['mapped colours'] += bool(colour(tag.get('building:colour', '')) or colour(tag.get('roof:colour', '')))
    stats['landmarks beyond 180 m'] += int(distance > 180)
    return tile, size, header + payload


def build(archive, osm_path, boundary, output, paths):
    tracks, polygons, tags, entries, shops = read_osm(str(osm_path), boundary)
    alignment = geo.STRtree([geo.LineString(path) for path in orjson.loads(paths.read_bytes()).values()])
    print('OSM rail ways', len(tracks), 'tagged outlines', len(polygons), flush=True)
    tiles = defaultdict(bytearray)
    sizes = defaultdict(lambda: [0, 0, 0])
    with ZipFile(archive) as source:
        for filename in sorted(source.namelist()):
            if not filename.endswith('.json'):
                continue
            data = orjson.loads(source.read(filename))
            assert data['metadata']['referenceSystem'] == 'EPSG:25832' and 'transform' not in data
            v = data['vertices']
            for key, obj in data['CityObjects'].items():
                ground = [g['boundaries'][0] for g in obj['geometry']
                          if g['semantics']['surfaces'][0]['type'] == 'GroundSurface']
                shapes = []
                for face in ground:
                    rings = [[(v[i][0]-EAST, NORTH-v[i][1]) for i in r] for r in face]
                    shapes.append(geo.Polygon(rings[0], rings[1:]))
                footprint = shapes[0] if len(shapes) == 1 else geo.unary_union(shapes)
                if not footprint.is_valid:
                    footprint = geo.make_valid(footprint)
                indices, distances = tracks.query_nearest(footprint, max_distance=350, return_distance=True, all_matches=False)
                if not len(indices):
                    continue
                d = distances[0]
                a = obj['attributes']
                tag = match(footprint, polygons, tags)
                if d > 180 and not (a.get('objektname') or a['measuredHeight'] >= 36 or footprint.area >= 2100
                                    or a['function'] in ('31001_3031', '31001_3041', '31001_3034', '31001_3036', '31001_3090')
                                    or 'heritage' in tag or 'historic' in tag or tag.get('building') == 'castle'):
                    continue
                # The station renderer supplies its own waiting shelters.
                # Keep the large station halls and all regular buildings,
                # including structures over the tramway. The margin covers
                # both track offsets and the smoothing near platform anchors.
                if (a['function'] in ('80000_1483', '80000_1503', '80000_2000', '51009_1610')
                        and (a['measuredHeight'] < 5.2 or a['function'] == '80000_1503')
                        and footprint.area < 90
                        and len(alignment.query(footprint, predicate='dwithin', distance=5.25))):
                    stats['platform fixtures omitted'] += 1
                    continue
                base = min(v[i][2] for face in ground for r in face for i in r)
                tile, size, data_bytes = encode(key, obj, v, footprint, base, d, tracks.geometries[indices[0]],
                                                tag, entries, shops, tracks, alignment)
                tiles[tile] += data_bytes
                for i, number in enumerate(size):
                    sizes[tile][i] += number
    packed = {}
    for tile, payload in sorted(tiles.items()):
        raw = struct.pack('<III', *sizes[tile]) + payload
        packed['%d,%d' % tile] = base64.b64encode(zlib.compress(raw, 9)).decode()
    result = orjson.dumps({'tiles': packed})
    output.write_bytes(result)
    print(dict(stats))
    print(len(tiles), 'tiles,', len(result), 'bytes written to', output)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('cityjson', type=Path)
    parser.add_argument('osm', type=Path)
    parser.add_argument('--boundary', type=Path)
    parser.add_argument('--paths', type=Path, default=SRC / 'rail-data.json')
    parser.add_argument('--output', type=Path, default=SRC / 'city-data.json')
    args = parser.parse_args()
    build(args.cityjson, args.osm, args.boundary, args.output, args.paths)
