"""Reproject and pack EU-DEM and ESA WorldCover for the offline scene.

    python -m pip install numpy scipy pillow pyproj rasterio 'shapely>=2.1' osmium orjson
    python scripts/build-terrain.py .cache/terrain/data
    python scripts/build-terrain.py --buildings raw-data
    python scripts/build-terrain.py --check

Download once to the cache (about 215 MB). Use the same five Geofabrik extracts
as build-region.py for the second command. Only the two JSON files ship.
Heights are the visible surface, not a survey of track grades or tunnels.
Sources and modification notices are included in the exported data.
"""
import argparse
from base64 import b64decode, b64encode
from concurrent.futures import ThreadPoolExecutor
from itertools import product
import json
from pathlib import Path
import shutil
import struct
import subprocess
import time
from urllib.request import urlopen
import zlib

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / 'src/data/terrain-data.json'
ROOFS = ROOT / 'src/data/terrain-roofs.json'
ORIGIN = (-61440, -73728)
WIDTH, HEIGHT = 180224, 172032
STEP, BLOCK = 64, 16  # 1,024 m blocks of 16 by 16 samples
RADIUS = 2600
TERRARIUM = 'https://elevation-tiles-prod.s3.amazonaws.com/terrarium'
WORLDCOVER = 'https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map'
SOURCES = [
    'Mapzen Terrain Tiles. Produced using Copernicus data and information funded by '
    'the European Union - EU-DEM layers. https://registry.opendata.aws/terrain-tiles/',
    '© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) '
    'processed by ESA WorldCover consortium. Zanaga et al. (2022), ESA WorldCover 10 m 2021 v200. '
    'https://doi.org/10.5281/zenodo.7254221 CC BY 4.0 https://creativecommons.org/licenses/by/4.0/',
    'Both layers reprojected to EPSG:25832, filtered, resampled and quantised.'
]


def fetch(url, target):
    if target.exists():
        return target
    temp = target.with_suffix('.part')
    for attempt in range(4):
        try:
            with urlopen(url, timeout=60) as response, temp.open('wb') as out:
                if url.startswith(TERRARIUM):
                    sources = response.headers.get('x-amz-meta-x-imagery-sources', '')
                    if not all(name.startswith('eudem/') for name in sources.split(', ')):
                        raise ValueError(f'Check DEM attribution: {sources} at {url}')
                shutil.copyfileobj(response, out)
                if out.tell() != int(response.headers['Content-Length']):
                    raise OSError('Incomplete download')
            temp.replace(target)
            return target
        except OSError:
            if attempt == 3:
                raise
            time.sleep(2 ** attempt)


def elevations(cache):
    # The 224 zoom-11 tiles cover all edges of the projected grid, including
    # a margin of at least 35 km beyond the furthest points of the network.
    def tile(pair):
        x, y = pair
        path = fetch(f'{TERRARIUM}/11/{x}/{y}.png', cache / f'11-{x}-{y}.png')
        with Image.open(path) as image:
            rgb = np.asarray(image.convert('RGB'), dtype='float32')
        return (rgb[:, :, 0] - 128) * 256 + rgb[:, :, 1] + rgb[:, :, 2] / 256

    with ThreadPoolExecutor(max_workers=6) as pool:
        tiles = list(pool.map(tile, product(range(1066, 1082), range(697, 711))))
    raster = np.block([tiles[j::14] for j in range(14)])
    del tiles
    # Web Mercator coordinates refer to tile edges. Subtract half a pixel
    # before interpolating the georeferenced Terrarium sample centres.
    project = Transformer.from_crs(25832, 3857, always_xy=True)
    pixels = 256 * 2**11
    scale = pixels / (2 * np.pi * 6378137)
    dem = np.empty((HEIGHT // STEP + 1, WIDTH // STEP + 1), dtype='float32')
    col = ORIGIN[0] + np.arange(dem.shape[1]) * STEP
    for start in range(0, dem.shape[0], 128):
        chunk = dem[start:start + 128]
        row = ORIGIN[1] + (start + np.arange(len(chunk))) * STEP
        east, north = project.transform(*np.meshgrid(456000 + col, 5428000 - row))
        x = east * scale + pixels / 2 - 1066 * 256 - .5
        z = -north * scale + pixels / 2 - 697 * 256 - .5
        chunk[:] = ndimage.map_coordinates(raster, [z, x], order=1, cval=np.nan)
    if not (0 < dem.min() and dem.max() < 2000):
        raise ValueError('Invalid DEM values or incomplete tile coverage')
    # Soften single-pixel roofs and treetops while retaining valley profiles.
    return ndimage.gaussian_filter(dem, .55)


def land_cover(cache, shape):
    # Geographic tiles meet exactly at 9° E = UTM easting 500000 m.
    # Average the masks, never the numerical WorldCover class identifiers.
    transform = rasterio.transform.from_origin(456000 + ORIGIN[0] - STEP / 2,
                                               5428000 - ORIGIN[1] + STEP / 2, STEP, STEP)
    layers = np.zeros((4, *shape), dtype='uint8')
    for west in (6, 9):
        name = f'ESA_WorldCover_10m_2021_v200_N48E{west:03d}_Map.tif'
        with rasterio.open(fetch(f'{WORLDCOVER}/{name}', cache / name)) as src:
            # Start at the 2x overview (about 12 by 19 m here). Read just the
            # overlap to keep memory bounded when processing 36k x 36k tiles.
            bounds = rasterio.transform.array_bounds(*shape, transform)
            left, bottom, right, top = warp.transform_bounds(25832, 4326, *bounds)
            window = src.window(max(west, left - .005), bottom - .005,
                                min(west + 3, right + .005), top + .005).round_offsets().round_lengths()
            mask = src.read(1, window=window, out_shape=(int(window.height / 2), int(window.width / 2)))
            affine = src.window_transform(window) * rasterio.Affine.scale(
                window.width / mask.shape[1], window.height / mask.shape[0])
            for layer, kind in zip(layers, (10, 40, 50, 80)):
                warp.reproject((mask == kind).astype('uint8') * 100, layer,
                               src_transform=affine, src_crs=src.crs, dst_transform=transform,
                               dst_crs=25832, resampling=warp.Resampling.average, init_dest_nodata=False)
    return layers


def classify(layers):
    tree, crop, town, water = layers
    # Five canopy densities. Remaining land is meadow, cropland, town or water.
    types = np.select([water > 38, town > 26, crop > 30], [3, 2, 1], 0)
    return (np.rint(tree / 25) * 4 + types).astype('uint8')


def blocks():
    # Keep the 64 m layer in a corridor around all mapped rail segments.
    lines = json.loads((ROOT / 'src/data/rail-data.json').read_bytes())
    rails = shapely.STRtree([shapely.LineString(line) for line in lines.values()])
    size = STEP * BLOCK
    x, z = np.meshgrid(np.arange(WIDTH // size) * size + ORIGIN[0],
                       np.arange(HEIGHT // size) * size + ORIGIN[1])
    boxes = shapely.box(x.ravel(), z.ravel(), x.ravel() + size, z.ravel() + size)
    hits, _ = rails.query(boxes, predicate='dwithin', distance=RADIUS)
    return np.unique(hits)


def pack(height, cover):
    # Split the two byte planes of the signed elevation deltas. Adjacent
    # heights are similar, so most high bytes are either 0 or 255.
    h = np.rint(height).astype('int16').ravel()
    delta = np.diff(h, prepend=np.int16(0))
    raw = delta.astype('uint8').tobytes() + (delta >> 8).astype('uint8').tobytes() + cover.tobytes()
    return b64encode(zlib.compress(raw, 9)).decode('ascii')


def build(cache):
    cache.mkdir(parents=True, exist_ok=True)
    print('Reading the EU-DEM tiles ...', flush=True)
    dem = elevations(cache)
    print('Resampling WorldCover forest, crops, settlements and water ...', flush=True)
    cover = land_cover(cache, dem.shape)
    ids = blocks()

    def detail(grid):
        x = (ids % (WIDTH // (BLOCK * STEP))) * BLOCK
        z = (ids // (WIDTH // (BLOCK * STEP))) * BLOCK
        offset = np.arange(BLOCK)
        return grid[z[:, None, None] + offset[None, :, None], x[:, None, None] + offset]

    def horizon(grid):
        return ndimage.gaussian_filter(grid.astype('float32'), 1.6)[::4, ::4]

    # Tie the simulated zero to the median surface in central Karlsruhe.
    x = ORIGIN[0] + np.arange(dem.shape[1]) * STEP
    z = ORIGIN[1] + np.arange(dem.shape[0]) * STEP
    datum = round(float(np.median(dem[(x ** 2 + z[:, None] ** 2) <= 1800 ** 2])), 1)
    data = dict(sources=SOURCES, origin=ORIGIN, width=WIDTH, height=HEIGHT, step=STEP,
                block=BLOCK, datum=datum, radius=RADIUS, blocks=ids.tolist(),
                horizon=pack(horizon(dem), classify(map(horizon, cover))),
                detail=pack(detail(dem), classify(map(detail, cover))))
    payload = json.dumps(data, ensure_ascii=False, separators=(',', ':'))
    OUTPUT.write_text(payload, encoding='utf8')
    print(f'{len(ids):,} blocks, reference {datum} m, heights {dem.min():.1f}–{dem.max():.1f} m.')
    print(f"Horizon {len(data['horizon']):,}, detail {len(data['detail']):,}, "
          f"total {OUTPUT.stat().st_size:,} bytes.")


def buildings(directory):
    """Keep the views of hillside towns behind the detailed foreground.

    The centre and oriented bounds come from each mapped structure. At these
    distances a box and a ridge replace the footprint and detailed roof.
    """
    import importlib.util
    from scipy.spatial import cKDTree
    spec = importlib.util.spec_from_file_location('region', Path(__file__).with_name('build-region.py'))
    region = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(region)
    region.RADIUS = 1550
    rails, digest = region.tracks(ROOT / 'src/data/rail-data.json')
    samples = shapely.get_coordinates(shapely.segmentize(rails.geometries, 32))
    tree = cKDTree(samples)
    data = json.loads(OUTPUT.read_bytes())
    raw = np.frombuffer(zlib.decompress(b64decode(data['detail'])), 'uint8').reshape((3, -1))
    heights = np.cumsum(raw[0] + 256 * raw[1].astype('int32')) & 65535
    dem = np.full((HEIGHT // STEP + 1, WIDTH // STEP + 1), np.nan, 'float32')
    ids = np.asarray(data['blocks'])
    columns = WIDTH // (STEP * BLOCK)
    x, z = (ids % columns) * BLOCK, (ids // columns) * BLOCK
    offset = np.arange(BLOCK)
    dem[z[:, None, None] + offset[None, :, None], x[:, None, None] + offset] = heights.reshape(-1, BLOCK, BLOCK)

    def at(points):
        return ndimage.map_coordinates(dem, ((points - ORIGIN) / STEP).T[::-1], order=1)

    base = at(samples)
    buildings = set()
    files = [directory / (name + '.osm.pbf') for name in region.DISTRICTS]
    dates = {region.osm.FileProcessor(f).header.get('osmosis_replication_timestamp') for f in files}
    if len(dates) != 1:
        raise ValueError('Use PBF extracts from the same OSM snapshot')
    for path in files:
        print(f'Reading hillside buildings from {path.name} ...', flush=True)
        shapes, _ = region.extract(path, rails)
        if not shapes:
            continue
        polygons, tags = zip(*shapes)
        areas = shapely.area(polygons)
        centres = shapely.get_coordinates(shapely.centroid(polygons))
        distance, nearest = tree.query(centres)
        # A low building on the Rhine plain is hidden by the foreground.
        relief = at(centres) - base[nearest]
        keep = (areas > 52) & (distance > 210) & (distance < 1350) & (relief > 7 + distance * .014)
        bounds = shapely.oriented_envelope(np.asarray(polygons)[keep])
        for i, box in zip(np.flatnonzero(keep), bounds):
            if box.geom_type != 'Polygon':
                continue
            a, b, c = np.array(box.exterior.coords)[:3]
            lengths = [np.linalg.norm(b - a), np.linalg.norm(c - b)]
            short, long = sorted(lengths)
            dm, _ = region.height(*tags[i], areas[i])
            if short < 4 or dm < 40:
                continue
            vx, vz = b - a if lengths[0] >= lengths[1] else c - b
            direction = round(np.arctan2(vz, vx) * 256 / np.pi) % 256
            flat = short > 19 or dm > 180 or tags[i][0] in ('commercial', 'industrial', 'retail', 'warehouse')
            x, z = np.rint((a + c) * .5).astype(int)
            buildings.add((x // 256, z // 256, x % 256, z % 256, min(255, round(long)),
                           min(255, round(short)), direction, min(127, round(dm / 10)) + 128 * flat))
        del shapes, polygons, tags
    # Six one-byte planes plus a sparse tile index. A fixed-size runtime
    # buffer can cover the densest 13 x 13 tiles around any moving eye.
    rows = np.array(sorted(buildings))
    tiles, counts = np.unique(rows[:, :2], axis=0, return_counts=True)
    grid = np.zeros(np.ptp(tiles, axis=0) + 1, 'int32')
    grid[tuple((tiles - tiles.min(axis=0)).T)] = counts
    capacity = ndimage.convolve(grid, np.ones((13, 13), 'int32'), mode='constant').max()
    header = np.column_stack((tiles, counts)).astype('<i2').tobytes()
    raw = struct.pack('<H', len(tiles)) + header + rows[:, 2:].T.astype('uint8').tobytes()
    result = dict(source='© OpenStreetMap contributors, ODbL 1.0, https://www.openstreetmap.org/copyright',
                  snapshot=dates.pop(), pathsSHA256=digest, count=len(rows), capacity=int(capacity),
                  records=b64encode(zlib.compress(raw, 9)).decode('ascii'))
    ROOFS.write_text(json.dumps(result, ensure_ascii=False, separators=(',', ':')), encoding='utf8')
    print(f'{len(rows):,} hillside buildings, local capacity {capacity}, {ROOFS.stat().st_size:,} bytes.')


def check():
    """Verify the exact source version as well as the current geometry."""
    from hashlib import sha256
    digest = sha256((ROOT / 'src/data/rail-data.json').read_bytes()).hexdigest()
    roofs = json.loads(ROOFS.read_bytes())
    if roofs['pathsSHA256'] != digest:
        raise ValueError('Regenerate hillside buildings after a track change')
    subprocess.run(['node', 'scripts/check-terrain.mjs'], cwd=ROOT, check=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('cache', nargs='?', type=Path, default=Path('.cache/terrain/data'))
    parser.add_argument('--buildings', type=Path, help='Pack hillside roofs from Geofabrik extracts')
    parser.add_argument('--check', action='store_true', help='Check the game data without downloading sources')
    args = parser.parse_args()
    if args.check:
        check()
    else:
        import numpy as np
        from PIL import Image
        from pyproj import Transformer
        import rasterio
        from rasterio import warp
        from scipy import ndimage
        import shapely
        if args.buildings:
            buildings(args.buildings)
        else:
            build(args.cache)
