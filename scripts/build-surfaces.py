"""Sample public georeferenced land colours for the station approaches.

    python scripts/build-surfaces.py .cache/surfaces
Requires requests, numpy, scipy, pyproj and rasterio with WebP support.
The small rasters are a colour reference for the 3D terrain. The game
never requests imagery or player positions from an external service.
"""
import argparse
import base64
import hashlib
import json
import math
from pathlib import Path
import time
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from pyproj import Transformer
import rasterio
from rasterio.io import MemoryFile
from rasterio.errors import NotGeoreferencedWarning
import requests
from scipy import ndimage
import warnings

warnings.filterwarnings('ignore', category=NotGeoreferencedWarning)
SRC = Path(__file__).resolve().parents[1] / 'src/data'
OUT = SRC / 'surface-data.json'
BW = ('https://owsproxy.lgl-bw.de/owsproxy/ows/WMS_LGL-BW_ATKIS_DOP_20_C?', 'IMAGES_DOP_20_RGB')
RP = ('https://geo4.service24.rlp.de/wms/rp_dop20.fcgi?', 'rp_dop20')
EDGE = 184
COLS = 22
SOURCE = 512
CREDITS = [
    'Datenquelle: LGL, www.lgl-bw.de, dl-de/by-2-0',
    '©GeoBasis-DE / LVermGeoRP 2026, dl-de/by-2-0, http://www.lvermgeo.rlp.de [Daten bearbeitet]',
    'https://www.govdata.de/dl-de/by-2-0',
    'DOP20. EPSG:25832. Ausschnitte, Filterung und Farbausgleich für das Bodenmaterial.',
]


def locations():
    data = json.loads((SRC / 'network-data.json').read_text())
    survey = json.loads((SRC / 'regional-platforms-data.json').read_text())['stops']
    transform = Transformer.from_crs(4326, 25832, always_xy=True)
    for key, (name, lat, lon, *_) in sorted(data['stops'].items()):
        # Retain the ground imagery around Durlacher Stachus even though
        # its Pfinztalstraße operating point has no passenger platform.
        if key in data['technical'] and key != 'k798':
            continue
        x, y = transform.transform(lon, lat)
        if key in survey:
            x, z = survey[key]['origin']
            x, y = 456000 + x, 5428000 - z
        elif key == 'mu':
            x, y = 454925, 5428834
        elif key == 'k89':
            x, y = 456085, 5427005
        half = 244 if key in ('k90','k801','08215:1551','08216:1844') else 160
        rp = key.removeprefix('de:').startswith('07')
        yield key, round(x), round(y), half, rp


def source_url(loc):
    key, x, y, h, rp = loc
    root, layer = RP if rp else BW
    return (root + 'SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=' + layer +
        f'&STYLES=default&CRS=EPSG:25832&FORMAT=image/jpeg&WIDTH={SOURCE}&HEIGHT={SOURCE}' +
        f'&BBOX={x-h},{y-h},{x+h},{y+h}')


def acquire(loc, cache):
    url = source_url(loc)
    dest = cache / (loc[0].replace(':','_') + '-' + hashlib.sha256(url.encode()).hexdigest()[:10] + '.jpg')
    if not dest.exists():
        for attempt in range(4):
            try:
                res = requests.get(url, timeout=30)
                res.raise_for_status()
                if not res.content.startswith(b'\xff\xd8'):
                    raise ValueError(f'{loc[0]} {res.text[:240]}')
                dest.write_bytes(res.content)
                time.sleep(.17)
                break
            except (requests.RequestException, ValueError):
                if attempt == 3:
                    raise
                time.sleep(2**attempt)
    return dest


def sample(path):
    with rasterio.open(path) as src:
        grid = src.read().astype('float32') / 255
    assert grid.shape == (3, SOURCE, SOURCE)
    valid = (grid.min(axis=0) < .969) & (grid.max(axis=0) > .035)
    if np.mean(valid) < .6:
        raise ValueError(f'{path} incomplete source extent')
    if not np.all(valid):
        mapping = ndimage.distance_transform_edt(~valid, return_distances=False, return_indices=True)
        grid = grid[:, mapping[0], mapping[1]]
    # Reduce the influence of photographed shadows. Only broad reflectance
    # and ground cover are retained. Shadows in the scene come from geometry.
    mid = grid.mean(axis=0)
    sky = ndimage.gaussian_filter(mid, sigma=10)
    lift = np.clip(.46 - sky, -.12, .24) * .46
    grid += lift
    grid = ndimage.gaussian_filter(grid, sigma=(0, 1.65, 1.65))
    grid = ndimage.zoom(grid, (1, EDGE/SOURCE, EDGE/SOURCE), order=1)
    return (np.clip(grid, .14, .83) * 255).astype('uint8')


def build(cache):
    cache.mkdir(exist_ok=True, parents=True)
    places = list(locations())
    rows = math.ceil(len(places)/COLS)
    atlas = np.zeros((3, rows*EDGE, COLS*EDGE), dtype='uint8')
    index = {}
    with ThreadPoolExecutor(max_workers=2) as pool:
        for i, (loc, p) in enumerate(zip(places, pool.map(lambda x:acquire(x,cache),places))):
            key, x, y, radius, rp = loc
            start, left = i//COLS * EDGE, i%COLS * EDGE
            atlas[:,start:start+EDGE,left:left+EDGE] = sample(p)
            index[key] = [x-456000,5428000-y,radius,i%COLS,i//COLS]
            if (i+1)%25 == 0:
                print(i+1, len(places), key, flush=True)
    with MemoryFile() as output:
        with output.open(driver='WEBP',width=atlas.shape[2],height=atlas.shape[1],count=3,dtype='uint8',quality=78) as dataset:
            dataset.write(atlas)
        payload = base64.b64encode(output.read()).decode('ascii')
    data = dict(credits=CREDITS, sources=[BW,RP], cols=COLS, rows=rows, edge=EDGE, index=index, webp=payload)
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(',',':'))+'\n')
    print(len(index), 'areas', rows, 'by', COLS, OUT.stat().st_size, 'bytes')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('cache',type=Path)
    args = parser.parse_args()
    build(args.cache)
