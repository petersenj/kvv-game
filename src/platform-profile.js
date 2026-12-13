// Heights in metres above rail, sampled in the station's local x/z plane.
// The physical evidence and the years of the survey tiles are recorded in
// platform-profile-sources.js. Avoid indexing outline points. Travelling on
// another track may add or move vertices at a platform lip.
//
// A cut [nx,nz,d] means nx*x + nz*z = d. Split the deck at the cuts before
// lifting its vertices. A flat plateau continues to the end of the slab.
const profiles = new Map()
const noCuts = []

function section(key,nx,nz,...points) {
  const scale = Math.hypot(nx,nz)
  nx /= scale
  nz /= scale
  profiles.set(key,{
    cuts:points.length>1 ? points.map(([d])=>[nx,nz,d]) : noCuts,
    height(x,z) {
      const s = x*nx + z*nz
      if (s<=points[0][0]) return points[0][1]
      for (let i=1;i<points.length;i++) {
        const [end,h] = points[i]
        if (s>end) continue
        const [start,y] = points[i-1]
        return y + (h-y)*(s-start)/(end-start)
      }
      return points[points.length-1][1]
    }
  })
}

// Each short ramp below is its own OSM footprint. Its two end joints are
// slightly skew, particularly at Untergrombach. The ratio of the distances
// to both joints meets adjoining surfaces along their whole shared border.
function ramp(key,high,low) {
  function joint([x,z,u,v],[a,b]) {
    let nx=z-v,nz=u-x
    const scale=Math.hypot(nx,nz)*Math.sign(nx*(a-x)+nz*(b-z))
    nx/=scale
    nz/=scale
    return [nx,nz,nx*x+nz*z]
  }
  const h=joint(high,low),l=joint(low,high)
  profiles.set(key,{
    cuts:noCuts, // Joints already belong to the ring.
    height(x,z) {
      const a=h[0]*x+h[1]*z-h[2],b=l[0]*x+l[1]*z-l[2]
      return a<=0 ? .76 : b<=0 ? .55 : .76-.21*a/(a+b)
    }
  })
}

// Karlsruhe Hbf. At the two western service crossings the platforms descend
// to rail level. A height of 0 is an intentional value.
section('r3210509.0',.927710,-.373303,[-125.5,.38],[-120,0],[-115.5,0],[-105.5,.76])
section('r3210510.0',.926766,-.375639,[-122,.38],[-116.5,0],[-112,0],[-101.5,.76])
section('r3210507.0',.933470,-.358655,[-106.5,0],[-96.5,.76],[245.5,.76],[251.5,.38])

// Bretten 1, Gernsbach 1/2 and Baden-Baden 1.
section('w35935123',.992605,-.121386,[-58,.38],[-54,.55],[68,.55],[80,.20])
section('w192922858',-.339610,.940566,[-108,.38],[-104,.55])
section('r3144246.0',-.587117,.809502,[-74,.38],[-65,.55],[56,.55],[65,.38])

// Bruchsal 1a/1b and 2a/3a to 2b/3b. The high sections face opposite ends.
section('r4294349.0',-.360928,.932594,[31.5,.76],[42,.55])
section('r4294350.0',-.404875,.914372,[24,.55],[30,.76])
section('w184740597',-.610802,.791784,[59.75,.55],[67,.76])
section('w184740598',-.609090,.793101,[58,.55],[66,.76])

// Durlach 1, 2/5 and 6/9.
section('w131484495',.856913,-.515462,[-112,.38],[-100,.55])
ramp('r19400180.0',[-30.15,31.83,-35.04,23.10],[-20.26,25.93,-25.18,17.26])
section('r4292306.0',.860051,-.510208,[-44.87,.76],[-31.10,.55])

// Rastatt and Untergrombach.
ramp('w1413810850',[37.46,-60.58,30.28,-65.16],[31.22,-51.84,24.39,-56.69])
ramp('w1413810853',[66.32,-85.66,71.83,-81.16],[68.44,-76.82,62.94,-81.32])
ramp('w1429255957',[77.97,-104.18,80.8,-102.03],[75.97,-95.47,73.02,-97.72])
ramp('w1429268380',[74.11,-115.89,76.68,-114.43],[66.96,-106.58,69.30,-104.90])

// Sinsheim Museum/Arena. The mapped 1a polygon covers only the high section.
section('w194448555',.773537,.633752,[0,.76])
section('w194448557',.773530,.633759,[-3,.76],[4,.55])

// Germersheim. Interpolate between the two surveyed boarding heights.
// The simulator has one common rail datum for neighbouring tracks, unlike
// the physical site. The transverse slope thus includes their difference.
section('w197518270',-.769970,.638080,[6.79,.55],[13.91,.76])
section('w197518271',-.769402,.638765,[-7.67,.76],[-.85,.55])

// These isolated surfaces retain the height of their OSM platform itself.
section('w1429255958',1,0,[0,.76])
section('w1429268381',1,0,[0,.76])
section('w520515222',1,0,[0,.55])

export function hasProfile(p) {
  return profiles.has(p.osm)
}

export function profileCuts(p) {
  return profiles.get(p.osm)?.cuts ?? noCuts
}

export function profileHeight(p,x,z) {
  return profiles.get(p.osm)?.height(x,z) ?? p.height
}
