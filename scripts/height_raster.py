"""LGL DGM1 and DOM1, GeoBasis-DE DGM1. All local coordinates in metres.

Build with python scripts/height_raster.py /path/to/terrain-cache. Fetch
only map squares along the track network. All inputs are reusable offline.
The high precision option reads laser profiles at stacked railway crossings.
©GeoBasis-DE / LVermGeoRP 2026, dl-de/by-2-0, http://www.lvermgeo.rlp.de
Datenquelle: LGL, www.lgl-bw.de, dl-de/by-2-0. Reprojected and resampled.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from functools import lru_cache
import time
import zipfile
import orjson
import rasterio
import requests
import numpy as np
from scipy import ndimage as nd
import shapely as sh
from bridge_elevations import SERVICE

ROOT = Path(__file__).resolve().parents[1]
TILE = 2048
BOUND = 32


def railways():
    records = orjson.loads((ROOT/'src/data/sidetracks-data.json').read_bytes())
    rails = [np.cumsum(np.reshape(p[1:],(-1,2)),0)/records['scale'] for p in records['paths']]
    return np.array([sh.LineString(x) for x in rails]), np.array([p[0] for p in records['paths']]), records


def requests_for_network():
    lines, flags, _ = railways()
    main = orjson.loads((ROOT/'src/data/rail-data.json').read_bytes())
    service = [sh.LineString(x) for x in main.values()]
    all_lines = np.concatenate((lines,service))
    indices = set()
    for x,z in sh.get_coordinates(sh.segmentize(all_lines,125)):
        for i in [int((x-255)//TILE),int((x+255)//TILE)]:
            for j in [int((z-255)//TILE),int((z+255)//TILE)]:
                indices.add((i,j))
    # Order the rail/rail crossings before long stretches of open line.
    l,r = sh.STRtree(lines).query(lines,predicate='crosses')
    use = (flags[l] & (32|32768)) != 0
    crossings=sh.get_coordinates(sh.intersection(lines[l[use]],lines[r[use]]))
    precise=set()
    for x,z in crossings:
        if np.hypot(x,z)<2000:
            continue
        for east in (x-60,x+60):
            for north in (z-60,z+60):
                precise.add((int((455000+east)//2000)*2+1,int((5428000-north)//2000)*2))
    hot={(int(x//TILE),int(z//TILE)) for x,z in crossings}
    return sorted(indices,key=lambda k:(k not in hot,(k[0]-10)**2+(k[1]+2)**2)),sorted(precise)


def retrieve(dest,url,check):
    if dest.exists():
        return dest
    for attempt in range(3):
        time.sleep(.28 + attempt**2)
        try:
            r = requests.get(url,timeout=70)
            if r.status_code==404:
                return None
            r.raise_for_status()
            check(r.content)
            temp=dest.with_suffix(dest.suffix+'.part')
            temp.write_bytes(r.content)
            temp.replace(dest)
            return dest
        except (ValueError,requests.RequestException,rasterio.errors.RasterioIOError) as ex:
            if attempt==2:
                print('Unavailable',dest.name,str(ex)[:116],flush=True)
    return None


def raster_verify(buf):
    if buf[:2] not in [b'MM',b'II']:
        raise ValueError(buf[:86])
    with rasterio.io.MemoryFile(buf) as mem, mem.open() as dataset:
        if dataset.width<100:
            raise ValueError('Coverage too small')
        dataset.read(1)


def archive_verify(buf):
    if buf[:2]!=b'PK':
        raise ValueError(buf[:85])


class Raster:
    def __init__(self,cache,reuse=None):
        self.cache=Path(cache)
        self.reuse=Path(reuse) if reuse else None
        self.cache.mkdir(exist_ok=True,parents=True)

    def locate(self,name):
        f=self.cache/name
        if not f.exists() and self.reuse and (self.reuse/name).exists():
            return self.reuse/name
        return f

    def bw_archive(self,x,y,kind):
        return self.locate(f'{kind}1_32_{(x-1)//2*2+1}_{y//2*2}_2_bw.zip')

    def rp_tif(self,x,y,kind='dgm'):
        return self.locate(f'{kind}1_32_{x}_{y}_1_rp_2026.tif')

    def coarse(self,i,j):
        return self.cache/f'dgm_{i}_{j}.tif'

    def fetch(self,key):
        i,j=key
        w,e=456000+i*TILE-BOUND,456000+(i+1)*TILE+BOUND
        s,n=5428000-(j+1)*TILE-BOUND,5428000-j*TILE+BOUND
        url=SERVICE.replace('EE1',str(w)).replace('EE2',str(e)).replace('NN1',str(s)).replace('NN2',str(n))
        return retrieve(self.coarse(i,j),url+'&scalefactor=0.25',raster_verify)

    def download_exact(self,args):
        x,y,kind=args
        file=self.bw_archive(x,y,kind)
        product='dom1' if kind=='dom' else 'dgm'
        return retrieve(file,f'https://opengeodata.lgl-bw.de/data/{product}/{file.name}',archive_verify)

    def download_rp(self,key):
        f=self.rp_tif(*key)
        return retrieve(f,'https://geobasis-rlp.de/data/dgm1/current/tif/'+f.name,raster_verify)

    @lru_cache(maxsize=30)
    def exact(self,x,y,kind='dgm'):
        file=self.bw_archive(x,y,kind)
        rp=self.rp_tif(x,y,kind)
        out=None
        if file.exists():
            with zipfile.ZipFile(file) as z:
                m=next((m for m in z.namelist() if f'_{x}_{y}_1_' in m and m.endswith(('.tif','.xyz'))),None)
                if m and m.endswith('.tif'):
                    with rasterio.io.MemoryFile(z.read(m)) as f,f.open() as ds:
                        out=ds.read(1).astype('f')
                elif m:
                    text=z.read(m)
                    if len(text)==29000000:
                        out=np.frombuffer(text,dtype='S29').view('S1').reshape(-1,29)[:,21:27].copy().view('S6').reshape(1000,1000).astype('f')
                    else:
                        p=np.fromstring(text,sep=' ').reshape(-1,3)
                        out=np.full((1000,1000),np.nan,dtype='f')
                        out[999-(p[:,1].astype(int)%1000),p[:,0].astype(int)%1000]=p[:,2]
        if rp.exists():
            with rasterio.open(rp) as ds:
                a=ds.read(1).astype('f')
            out=a if out is None else np.where((a>65)&(a<1100),a,out)
        if out is not None:
            out[(out<65)|(out>1100)]=np.nan
        return out

    @lru_cache(maxsize=40)
    def base(self,i,j):
        f=self.coarse(i,j)
        if not f.exists():
            return None
        with rasterio.open(f) as ds:
            original=ds.read(1).astype('f')
            x,z=ds.bounds.left-456000,5428000-ds.bounds.top
            step=ds.res[0]
        bad=(original<65)|(original>1100)
        if bad.all():
            return None
        if bad.any():
            fill=nd.distance_transform_edt(bad,return_distances=False,return_indices=True)
            original=original[tuple(fill)]
        # Smooth the steps of the one-metre vertical quantisation in WCS.
        return nd.gaussian_filter(original,.74),x,z,step

    def sample(self,x,z,surface=False,coarse_only=False):
        """Bilinear sampling in local world metres, preserving NoData."""
        x,z=np.broadcast_arrays(np.asarray(x),np.asarray(z))
        result=np.full(x.size,np.nan,dtype='f')
        x=x.ravel()
        z=z.ravel()
        # Stable grouping makes scanning an entire network linear in the
        # number of points rather than points times raster count.
        def groups(u,v):
            key=u.astype('i')*65536+v.astype('i')+32768
            order=np.argsort(key,kind='stable')
            for k in np.split(order,np.where(np.diff(key[order]))[0]+1):
                if len(k):
                    yield int(u[k[0]]),int(v[k[0]]),k
        if not surface:
            for i,j,k in groups(x//TILE,z//TILE):
                record=self.base(i,j)
                if record is None:
                    continue
                a,u,v,d=record
                result[k]=nd.map_coordinates(a,[(z[k]-v)/d-.5,(x[k]-u)/d-.5],order=1,mode='nearest')
        if not coarse_only:
            kind='dom' if surface else 'dgm'
            for i,j,k in groups((456000+x)//1000,(5428000-z)//1000):
                a=self.exact(i,j,kind)
                if a is None:
                    continue
                h=nd.map_coordinates(a,[(j+1)*1000-5428000+z[k]-.5,456000+x[k]-i*1000-.5],order=1,mode='nearest')
                good=np.isfinite(h)
                result[k[good]]=h[good]
        return result


def rp_network():
    from scipy.spatial import cKDTree
    stations=orjson.loads((ROOT/'src/data/surface-data.json').read_bytes())['index']
    pts=np.array([v[:2]for v in stations.values()])
    selected=np.array([k.removeprefix('de:').startswith('07') for k in stations])
    lines,_,_=railways()
    p=sh.get_coordinates(sh.segmentize(lines,75))
    q=p[selected[cKDTree(pts).query(p)[1]]]
    cells=set()
    for x,z in q:
        for i in [int((456000+x-243)//1000),int((456000+x+243)//1000)]:
            for j in [int((5428000-z-243)//1000),int((5428000-z+243)//1000)]:
                cells.add((i,j))
    return sorted(cells)


def exact_sites(detail):
    # Bretten to Dürrenbüchig, Karlsruhe Hbf and the three tram portals.
    return sorted(set(detail).union({(473,5430),(477,5430),(479,5430),(475,5432),
                (455,5426),(455,5428),(453,5428)}))


def options():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('cache',type=Path)
    p.add_argument('--reuse',type=Path)
    p.add_argument('--exact',action='store_true')
    return p.parse_args()


if __name__=='__main__':
    args=options()
    r=Raster(args.cache,args.reuse)
    main,detail=requests_for_network()
    print(len(main),'local elevation grids,',len(detail),'high precision sites',flush=True)
    with ThreadPoolExecutor(3) as pool:
        items=list(pool.map(r.fetch,main))
        print(len(items)-items.count(None),'available',flush=True)
        rp=rp_network()
        items=list(pool.map(r.download_rp,rp))
        print(len(items)-items.count(None),'of',len(rp),'Rheinland-Pfalz',flush=True)
        if args.exact:
            items=list(pool.map(r.download_exact,[(a,b,k) for a,b in exact_sites(detail) for k in ('dom','dgm')]))
            print(len(items)-items.count(None),'high precision archives',flush=True)

