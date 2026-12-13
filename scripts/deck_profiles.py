"""Height samples and common cross sections of bridges in the road model.

The terrain raster includes the ground below a bridge. For its actual deck
use the LGL DOM1, suppressing trees, vehicles and returns on bridge parapets.
Source: LGL, www.lgl-bw.de, dl-de/by-2-0, filtered and reprojected.
"""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np
import shapely as sh
import scipy.sparse as sparse


def archives(s,raster):
    """Optional download before fitting the roads. Missing cells use the fallback."""
    cells={(int((455000+x)//2000)*2+1,int((5428000-z)//2000)*2,'dom')
           for x,z in s.coords[s.elevated[s.edge]]}
    with ThreadPoolExecutor(3) as pool:
        files=list(pool.map(raster.download_exact,sorted(cells)))
    print('DOM1 at road bridges',sum(f is not None for f in files),'/',len(cells))


def profile_samples(s,raster):
    # Nine returns cover each knot and its immediate surroundings on the
    # carriageway. Avoid the edges of the bridge and kerbs. For paths the
    # sample width is narrowed down to the centre of the walkway.
    k=np.flatnonzero(s.elevated[s.edge])
    edge=s.edge[k]
    prev=np.maximum(s.start[edge],k-1)
    post=np.minimum(s.start[edge]+s.n[edge],k+1)
    u=s.coords[post]-s.coords[prev]
    u/=np.maximum(np.linalg.norm(u,axis=1,keepdims=True),.001)
    lateral=np.tile([-1,0,1],3)
    t=np.minimum(s.width[edge]*.21,2.1)[:,None]*lateral
    d=np.minimum(.18*s.length[edge],1.3)[:,None]*np.repeat([-1,0,1],3)
    x,z=s.coords[k].T
    q=raster.sample(x[:,None]+u[:,0,None]*d-u[:,1,None]*t,
                    z[:,None]+u[:,1,None]*d+u[:,0,None]*t,surface=True).reshape(len(k),9)-115.
    q.sort(axis=1)
    stable=np.isfinite(q[:,6])&(q[:,6]-q[:,1]<.81)
    obs=np.full(len(s.edge),np.nan)
    obs[k[stable]]=q[stable,3]
    accepted=np.zeros(len(s.edge),bool)
    # A span needs several returns that describe the same grade. Testing
    # neighbouring knots rejects e.g. a parked lorry over a single section.
    for i in np.flatnonzero(s.elevated):
        window=s.start[i]+np.arange(s.n[i]+1)
        v=obs[window]
        distance=np.abs(np.subtract.outer(s.offset[window],s.offset[window]))*s.length[i]
        near=(distance<21)
        agree=np.abs(np.subtract.outer(v,v))<.38+.10*distance
        valid=np.sum(near&agree,axis=1)>=np.maximum(2,np.ceil(near.sum(axis=1)*.52))
        accepted[window]=valid
    # Special central bridges have their own calibrated tramway datum.
    use=accepted&(np.linalg.norm(s.coords,axis=1)>2750)
    print('Bridge samples',sum(use),'of',len(k),'points on',len(np.unique(s.edge[use])),'fragments',flush=True)
    return obs,use


def paired(s,obs):
    """Match footways with the adjacent carriageway along the same span."""
    roads=np.flatnonzero(s.elevated&s.motor)
    tree=sh.STRtree(s.lines[roads])
    closest={}
    for i in np.flatnonzero(s.elevated&~s.motor):
        walk=s.lines[i]
        knots=s.start[i]+np.arange(1+s.n[i])
        xy=s.coords[knots]
        points=sh.points(xy)
        u=np.gradient(xy,axis=0)
        u/=np.maximum(.001,np.linalg.norm(u,axis=1,keepdims=True))
        for j in roads[tree.query(walk,predicate='dwithin',distance=9)]:
            road=s.lines[j]
            dist=sh.distance(road,points)
            p=sh.line_locate_point(road,points)
            tangent=sh.get_coordinates(sh.line_interpolate_point(road,np.minimum(s.length[j],p+.7)))
            tangent-=sh.get_coordinates(sh.line_interpolate_point(road,np.maximum(0,p-.7)))
            tangent/=np.maximum(.001,np.linalg.norm(tangent,axis=1,keepdims=True))
            delta=sh.get_coordinates(sh.line_interpolate_point(road,p))-xy
            along=np.abs((tangent*u).sum(axis=1))
            end=np.abs((delta*tangent).sum(axis=1))
            mask=(dist<.5*s.width[j]+3.22)&(along>.95)&(end<2.1)
            if sum(mask)<2:continue
            f=p[mask]/s.length[j]*s.n[j]
            a=np.minimum(s.n[j]-1,f.astype(int))
            t=f-a
            at=s.start[j]+a
            # Do not tie independent elevated paths at different heights.
            offset=(obs[knots[mask]]-(obs[at]+t*(obs[at+1]-obs[at])))
            valid=offset[np.isfinite(offset)]
            if len(valid)>=2 and abs(np.median(valid))>1.55:continue
            cost=dist[mask]+end[mask]+(1-along[mask])*24
            for k,q,w,d in zip(knots[mask],at,t,cost):
                if k not in closest or d<closest[k][0]:closest[k]=(d,q,w)
    n=len(closest)
    xy=np.array([(k,q,q+1) for k,(_,q,w)in closest.items()],int).reshape(-1,3)
    co=np.array([(1.,w-1.,-w)for _,_,w in closest.values()])
    return sparse.csr_matrix((co.ravel(),(np.repeat(np.arange(n),3),s.node[xy].ravel())),shape=(n,s.size))


def deck_observations(s,raster,h,weight):
    samples,usable=profile_samples(s,raster)
    # Pull a footpath and roadway on a common deck towards one profile,
    # including fragments that have no independently mapped connections.
    common=paired(s,samples)
    # A scan of a roof above a path is not a deck measurement. Prefer
    # the carriageway wherever the two share a cross section.
    ids=s.node[usable]
    path=~s.motor[s.edge[usable]]
    plausible=(samples[usable]-h[ids]<np.where(path,12,39))&(samples[usable]>h[ids]-5)
    anchors=ids[plausible]
    h[anchors]=samples[usable][plausible]
    weight[anchors]=np.where(path[plausible],1.3,9.)
    return common


if __name__=='__main__':
    import sys
    from height_raster import Raster
    from street_profiles import Streets
    archives(Streets(),Raster(Path(sys.argv[1]),*sys.argv[2:3]))

