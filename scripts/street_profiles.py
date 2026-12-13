"""Fit continuous profiles for the rendered road network, including bridges.

Segment endpoints snapped to 1/16 m belong to one intersection. A projected
crossing of two ways is not a shared point. Use the actual OSM railway layer
to distinguish underpasses from level crossings. Sample heights in metres
relative to central Karlsruhe. Unmeasured grades are visual approximations.
"""
from pathlib import Path
import base64, zlib, subprocess, time, sys
import numpy as np
import orjson
import shapely as sh
import scipy.sparse as sparse
from scipy.sparse.linalg import spsolve
from scipy.spatial import cKDTree
from formation import Tracks,smooth,SRC,ROOT,BRIDGE,BORE,WIRE
from height_raster import Raster
from deck_profiles import deck_observations

STEP=6.0

class Streets:
    def __init__(self):
        raw=orjson.loads(subprocess.check_output(['node','scripts/street-axes.mjs'],cwd=ROOT))
        self.tiles=[(a,b)for a,b,*_ in raw]
        self.kind=np.array([v[2] for v in raw])
        self.width=.1*np.array([v[3] for v in raw])
        self.flank=np.array([(1.95 if v[4]&24 else .07) for v in raw])
        self.lines=np.array([sh.LineString(v[-1])for v in raw])
        self.length=sh.length(self.lines)
        self.elevated=self.kind>=48
        self.motor=self.kind%16<=2
        n=self.n=np.maximum(1,np.ceil(self.length/STEP).astype(int))
        self.start=np.cumsum(n+1)-n-1
        e=self.edge=np.repeat(np.arange(len(n)),n+1)
        self.offset=(np.arange(len(e))-self.start[e])/n[e]
        xy=self.coords=sh.get_coordinates(sh.line_interpolate_point(self.lines[e],self.offset,normalized=True))
        # Unify fragment ends across the two tile axes, including T junctions.
        ends=(self.offset==0)|(self.offset==1)
        ids=np.arange(len(e))
        a,b=np.rint(xy[ends].T*16).astype('int64')
        _,j=np.unique(a*16777216+b,return_inverse=True)
        ids[ends]=j+len(e)
        _,self.node=np.unique(ids,return_inverse=True)
        self.size=int(self.node.max())+1
        self.xy=np.empty((self.size,2))
        self.xy[self.node]=xy
        active=self.offset<1
        self.u=self.node[active]
        self.v=self.node[1:][active[:-1]]
        self.distance=np.repeat(self.length/self.n,self.n)
        self.fragments=np.repeat(np.arange(len(n)),n)
        print('Street sections',len(self.lines),'knots',self.size,'length',round(self.length.sum()),flush=True)

    def geometry(self):
        # Sparse differences of neighbouring heights and a second derivative
        # along each road. At a three-way junction there is no straight-ahead
        # assumption. Penalise a break only on a continuous line.
        u,v=self.u,self.v
        d=np.maximum(.12,self.distance)
        k=np.arange(len(u))
        row=np.concatenate([k,k])
        coeff=np.concatenate([-1/d,1/d])
        A=sparse.csr_matrix((coeff,(row,np.concatenate([u,v]))),shape=(len(k),self.size))
        nbr=np.bincount(np.concatenate([u,v]),minlength=self.size)
        incidence=sparse.csr_matrix((np.sign(coeff),(np.concatenate([u,v]),row)),shape=(self.size,len(k)))
        L=incidence[nbr==2]@A
        return A,L

    def connections(self,tracks):
        # Lateral clearance of the rendered track is considered, even when
        # the road deck and the track intersect just outside a clipped way.
        road,rail=tracks.index.query(self.lines,predicate='intersects')
        intersections=sh.intersection(self.lines[road],tracks.lines[rail])
        hits=sh.centroid(intersections)
        dist=sh.line_locate_point(self.lines[road],hits)
        at=sh.line_locate_point(tracks.lines[rail],hits,normalized=True)
        h=tracks.evaluate(rail,at)
        flags=tracks.flags[rail]
        # A5 (OSM layer 2) crosses a rail bridge which itself passes
        # above a second railway. The other rail/deck intersections in
        # this extract are service ways running underneath or alongside.
        xy=sh.get_coordinates(hits)
        viaduct=(self.kind[road]==48)&(np.hypot(xy[:,0]-3440,xy[:,1]-440)<70)
        over=self.elevated[road]&((flags&BRIDGE==0)|viaduct)
        under=~self.elevated[road]&(flags&BRIDGE!=0)
        same=~self.elevated[road]&(flags&(BRIDGE|BORE)==0)
        # Multiple parallel rails can have different vertical references
        # at a crossing. Keep the more restrictive upper and lower bounds.
        self.lower=np.full(self.size,-np.inf)
        self.upper=np.full(self.size,np.inf)
        self.cross=np.zeros(self.size)
        self.ties=np.zeros(self.size)
        span=self.n[road]*dist/self.length[road]
        lo=np.minimum(self.n[road]-1,span.astype(int))
        for delta in [-1,0,1,2]:
            index=np.clip(lo+delta,0,self.n[road])
            node=self.node[self.start[road]+index]
            ds=np.abs(span-index)*self.length[road]/self.n[road]
            # Start the vertical relief before the wheel path below the
            # bridge. The clearance includes a small allowance for the slab.
            free=np.where(flags&WIRE!=0,7.26,6.21)
            upper=h+free-.045*np.maximum(ds-4,0)
            lower=h-np.where(self.motor[road],5.78,3.54)+.067*np.maximum(ds-3,0)
            np.maximum.at(self.lower,node[over],upper[over])
            np.minimum.at(self.upper,node[under],lower[under])
            mask=same&(ds<4.2)
            np.add.at(self.ties,node[mask],1)
            np.add.at(self.cross,node[mask],h[mask])
        # A separate tunnel or subway can pass under the street between
        # rail crossings. The bounds include the deck and kerbs. Freeze
        # the reference values so a refit cannot drift on repeated builds.
        limits=orjson.loads(Path(__file__).with_name('underpass-clearances.json').read_bytes())
        for r in limits:
            i=r['index']
            if (self.kind[i]!=r['kind'] or self.n[i]!=r['n'] or
                not np.allclose(self.coords[self.start[i]],r['first'],rtol=0,atol=.001)):
                raise ValueError(f'Changed road {i}. Rebuild underpass-clearances.json using the street axes.')
            nodes=self.node[self.start[i]+np.arange(r['start'],r['end']+1)]
            np.maximum.at(self.lower,nodes,r['minY']-11.30+.12)
        conflict=self.lower>self.upper
        print('Rail crossings',len(over),sum(same),'road over',sum(over),'road under',sum(under),'conflict',sum(conflict),flush=True)
        return road,rail,dist,h,over,under

    def initial(self,raster,cache):
        h=raster.sample(*self.xy.T)-115.
        good=np.isfinite(h)
        if not good.all():
            _,i=cKDTree(self.xy[good]).query(self.xy[~good])
            h[~good]=h[good][i]
        h*=smooth(2220,4800,np.linalg.norm(self.xy,axis=1))
        weight=np.where(good,.96,.04)
        on_bridge=np.bincount(self.node,self.elevated[self.edge],minlength=self.size)>0
        # A DGM measures grade below bridges. At such positions favour the
        # continuous approaches and rail clearance over a bare-earth sample.
        weight[on_bridge]=.003
        # In a short street bore the road has two surveyed portal heights.
        # Preserve these as boundary values where the surface way resumes.
        tunnels=np.load(cache/'road-heights.npz')['tunnel']
        dist,near=cKDTree(tunnels[:,:2]).query(self.xy,distance_upper_bound=.23)
        joins=np.isfinite(dist)
        h[joins]=tunnels[near[joins],2]
        weight[joins]=3000
        same=self.ties>0
        h[same]=self.cross[same]/self.ties[same]
        weight[same]=500
        # The nearest crossing of the mapped rail remains on that rail's
        # level. A deck takes priority over an uncertain ground tie.
        weight[np.isfinite(self.lower)|np.isfinite(self.upper)]=.008
        self.shared=deck_observations(self,raster,h,weight)
        # Both A5 carriageways and the Wasserwerkbrücke have an unbroken
        # surface scan along their axes. The bare-earth model describes
        # the rail level *below* and misses the end of one short siding.
        x,z=self.xy.T
        samples=on_bridge&((np.hypot(x-3380,z-490)<170)|(np.hypot(x-1128,z-956)<61))
        idx=np.flatnonzero(samples)
        surface=raster.sample(x[idx],z[idx],surface=True)-115.
        valid=np.isfinite(surface)&(surface>np.where(x[idx]>2000,12,4))&(surface<15.2)
        h[idx[valid]]=surface[valid]
        weight[idx[valid]]=100
        # Footbridges whose DGM follows water or a cutting. Each profile is
        # anchored to unobstructed sections of the LGL DOM1. Bright tree crowns
        # between the end points are excluded. The long crossing is split at
        # two tile boundaries. Its eastern half follows the mapped 2.8% grade.
        for i,first,y0,y1 in [
                (44421,(55026.19,-33182.62),43.37,45.18),
                (44519,(55104.,-33208.38),45.18,45.76),
                (44514,(55127.06,-33216.),45.76,48.05),
                (32915,(10968.38,-9241.25),11.85,11.91),
                (32919,(10977.06,-9219.38),11.71,11.70),
                (8840,(-4569.50,-504.),7.34,7.35),
                (8841,(-4549.19,-529.62),7.35,7.36),
                (29968,(5653.875,-10852.6875),7.22,7.18)]:
            if self.kind[i]!=52 or np.linalg.norm(self.coords[self.start[i]]-first)>.02:
                raise ValueError(f'Survey anchor for bridge {i} does not match the map.')
            knots=self.start[i]+np.arange(self.n[i]+1)
            ids=self.node[knots]
            h[ids]=y0+(y1-y0)*self.offset[knots]-11.30
            weight[ids]=200
        return h,weight

    def slope_limit(self,h,limit):
        # The shortest path in the road graph is the maximum permitted
        # vertical change. Apply the envelope in both directions. This
        # extends a deck height over adjoining fragments and intersections.
        n=self.size
        drop=self.distance*limit
        mask=self.u!=self.v
        u,v=self.u[mask],self.v[mask]
        use=np.flatnonzero(np.isfinite(h))
        graph=sparse.csr_matrix((np.r_[drop[mask],drop[mask],h[use]+1024],
                    (np.r_[u,v,np.full_like(use,n)], np.r_[v,u,use])),shape=(n+1,n+1))
        return sparse.csgraph.dijkstra(graph,directed=True,indices=n)[:n]-1024

    def solve(self,raster,tracks,cache):
        links=self.connections(tracks)
        target,weight=self.initial(raster,cache)
        # A soft penalty permits local slopes in the Schwarzwald. A hard
        # envelope finally prevents abrupt drops at tile and bridge seams.
        cap=np.where(self.motor[self.fragments],.124,.197)
        low=-self.slope_limit(-self.lower,cap)
        high=self.slope_limit(self.upper,cap)
        print('Incompatible road constraints',sum(low>high+.01),flush=True)
        for k in np.flatnonzero(low>high+.1)[:4]:
            print('Disputed',self.xy[k],low[k],high[k])
        # If topology does not allow both, keep the construction visible
        # without turning the neighbouring grade into a vertical step.
        conflict=low>high
        low[conflict]=high[conflict]=(low[conflict]+high[conflict])*.5
        a,b=self.geometry()
        regular=15.0*(a.T@a)+1320.0*(b.T@b)
        # A painted walkway has no extra level. The raised curb on a
        # separate mapped footpath is part of the 3D cross-section.
        regular+=520.*(self.shared.T@self.shared)
        x=target.copy()
        for iteration in range(4):
            w=weight/np.maximum(1.,np.abs(x-target)*.37)
            g=np.abs(a@x)
            penalty=14000*np.clip((g-cap*.74)/cap,0,1)**2 if iteration else 0
            bounds=np.clip(x,low,high)
            fix=np.where(np.abs(bounds-x)>.001,320,0.)
            m=regular+sparse.diags(w+fix)
            if iteration:
                m=m+a.T@sparse.diags(penalty)@a
            x=spsolve(m.tocsc(),w*target+fix*bounds,permc_spec='MMD_AT_PLUS_A')
            print('Fit',iteration,'abs(H-DGM)',np.round(np.percentile(abs(x-target),[50,95,99]),3),flush=True)
        a0=self.slope_limit(x,cap)
        b0=-self.slope_limit(-x,cap)
        h=np.clip((a0+b0)*.5,low,high)
        assert np.isfinite(h).all()
        errors=np.abs(self.shared@h)
        if errors.size:
            print('Adjacent decks',errors.size,'deviation (m)',np.round(np.percentile(errors,[50,95,99,100]),3),flush=True)
        dh=np.abs(a@h)
        print('Grade (%)',np.round(np.percentile(dh,[50,90,99,100])*100,3),flush=True)
        road,rail,distance,rh,over,under=links
        p=distance/self.length[road]*self.n[road]
        k=np.minimum(self.n[road]-1,p.astype(int))
        j=self.start[road]+k
        height=h[self.node[j]]+(h[self.node[j+1]]-h[self.node[j]])*(p-k)
        for name,keep,sign in [('over',over,1),('under',under,-1)]:
            gap=sign*(height-rh)
            if keep.any():
                print(name,'clearance',np.round(np.percentile(gap[keep],[0,5,50,95,100]),3))
                for i in np.flatnonzero(keep&(gap<3.25))[:4]:
                    print('Short',self.lines[road[i]].interpolate(distance[i]).wkt,round(gap[i],2))
        return h[self.node]

    def pack(self,h,dest):
        # A cooked record follows the identical geometry in roads-data. An
        # indexed read avoids expensive GIS queries on the render thread.
        from collections import defaultdict
        from struct import pack
        data=defaultdict(bytearray)
        values=np.rint(h*100).astype(int)
        for i,(ix,iz) in enumerate(self.tiles):
            n=int(self.n[i])+1
            j=self.start[i]
            hs=values[j:j+n]
            if not hs.any():continue
            chunk=data[f'{ix},{iz}']
            points=np.rint((self.coords[[j,j+n-1]]-[ix*192,iz*192])*16).astype(int)
            assert points.min()>=0 and points.max()<4096
            a,b=(points[:,0]+4096*points[:,1]).tolist()
            # Record actual path length too. Loops can share an end point.
            l=round(self.length[i]*10)
            chunk+=a.to_bytes(3,'little')+b.to_bytes(3,'little')
            chunk+=pack('<BHHi',self.kind[i],l,n,hs[0])
            delta=np.diff(hs)
            # Decimetre-scale differences fit in a byte at six-metre knots.
            assert np.max(np.abs(delta))<128
            chunk+=delta.astype('i1').tobytes()
        tiles={k:base64.b64encode(zlib.compress(v,8)).decode() for k,v in data.items()}
        record={'credit':'LGL www.lgl-bw.de, GeoBasis-DE/LVermGeoRP 2026 dl-de/by-2-0. OSM contributors ODbL.',
                'sample':'cm','tiles':tiles}
        buf=orjson.dumps(record)
        dest.write_bytes(buf)
        print('Saved',dest,len(tiles),len(buf),'bytes')

    def raster_edges(self,h,cache):
        # Densify on the original shape, keeping construction widths, so
        # near embankments follow the same road as the rendered carriageway.
        n=np.maximum(1,np.ceil(self.length/1.82).astype(int))
        rows=np.repeat(np.arange(len(n)),n+1)
        p=(np.arange(len(rows))-(np.cumsum(n+1)-n-1)[rows])/n[rows]
        xy=sh.get_coordinates(sh.line_interpolate_point(self.lines[rows],p,normalized=True))
        h=np.round(h,2)
        r=p*self.n[rows]
        j=np.minimum(r.astype(int),self.n[rows]-1)
        at=self.start[rows]+j
        z=h[at]+(h[at+1]-h[at])*(r-j)
        hw=.5*self.width[rows]+self.flank[rows]
        on=self.elevated[rows]
        pts=np.column_stack([xy,z,hw])
        np.savez(cache/'street-geometry.npz',street=pts[~on],deck=pts[on])

if __name__=='__main__':
    cache=Path(sys.argv[1])
    start=time.monotonic()
    tracks=Tracks(cache)
    streets=Streets()
    height=streets.solve(Raster(cache,sys.argv[2]),tracks,cache)
    np.save(cache/'street-knots.npy',height)
    streets.pack(height,SRC/'street-grades.json')
    streets.raster_edges(height,cache)
    print('Elapsed',round(time.monotonic()-start,1),flush=True)

