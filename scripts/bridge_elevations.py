"""Fetch public 1 m LGL elevation windows along the mapped bridge axes (UTM 32N)."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import math
import time
import json
import requests
import rasterio

SERVICE = 'https://owsproxy.lgl-bw.de/owsproxy/wcs/WCS_INSP_BW_Hoehe_Coverage_DGM1?request=GetCoverage&service=WCS&version=2.0.1&coverageId=EL.ElevationGridCoverage&subset=N,http://www.opengis.net/def/crs/EPSG/0/25832(NN1,NN2)&subset=E,http://www.opengis.net/def/crs/EPSG/0/25832(EE1,EE2)&FORMAT=image/tiff'
SOURCE = Path(__file__).resolve().parents[1] / 'src/data/river-bridges-data.json'


def extent(bridge):
    x, z = zip(*bridge['axis'])
    pad = min(280, max(100, 1.1 * bridge['length']))
    return (math.floor(456000 + min(x) - pad), math.ceil(456000 + max(x) + pad),
            math.floor(5428000 - max(z) - pad), math.ceil(5428000 - min(z) + pad))


def fetch(bridge, cache):
    w, e, s, n = extent(bridge)
    out = cache / f'{w}_{e}_{s}_{n}.tif'
    if out.exists():
        return out
    url = SERVICE.replace('EE1', str(w)).replace('EE2', str(e)).replace('NN1', str(s)).replace('NN2', str(n))
    if not cache.is_dir():
        cache.mkdir(parents=True, exist_ok=True)
    for trial in range(3):
        try:
            r = requests.get(url, timeout=70)
            r.raise_for_status()
            if r.content[:2] not in [b'MM', b'II']:
                raise ValueError(f'No GeoTIFF at {w} {s}: {r.text[:90]}')
            with rasterio.io.MemoryFile(r.content) as mem, mem.open() as dataset:
                assert abs(dataset.bounds.left - w) < 2 and abs(dataset.bounds.top - n) < 2
                dataset.read(1)
            out.write_bytes(r.content)
            return out
        except (ValueError, requests.RequestException, rasterio.errors.RasterioIOError) as err:
            if trial == 2:
                print(err, flush=True)
                return None
            time.sleep(2 * (trial + 1))


def download(cache):
    bridges = json.loads(SOURCE.read_text())['bridges']
    with ThreadPoolExecutor(max_workers=3) as pool:
        return list(pool.map(lambda b: fetch(b, cache), bridges))


if __name__ == '__main__':
    import sys
    result = download(Path(sys.argv[1]))
    print(len(result), 'bridge sites,', sum(p is not None for p in result), 'DGM1 windows')
