import codes from '../data/platform-codes.json' with {type:'json'}

const parent=id=>id?.replace(/^(k\d+)[wens]$/,'$1')

// A custom journey can start or terminate right at the junction. The
// service then determines whether the missing arm is Grashofstraße.
export function grashofPlatform(prev,next,key){
  if(prev==='k7003'||next==='k7003')return true
  if(prev&&next||!['eu','k37w','k38'].includes(prev||next))return false
  return ['3','4'].includes(platformCode('mu',prev,next,key))
}

// The source feed gives an operating pattern, not a live dispatch order.
// Use a line-specific majority when a location has more than one code.
// An explicit choice in the simulator always takes precedence.
export function platformCode(id,prev,next,key){
  // The GTFS fallback puts both lines on 5 in both directions. Use
  // the usual Rheintalbahn tracks on this approach (DB Rastatt, 13.12.26).
  // https://www.bahnhof.de/downloads/schedule/Regeltafel_5125.pdf
  if(id==='08216:1844'){
    if(next==='08211:35110')return '3'
    if(prev==='08211:35110')return '4'
  }
  if(id==='08125:31502')return prev==='08121:31501'||next==='08125:620'?'1':'2'
  if(key==='S7 Baden-Baden'&&id==='08211:1847')return '1'
  // The KVV Wörth (Rhein) station plan assigns 5 towards Karlsruhe
  // and 3 towards Badepark. The feed uses the same quay for both.
  // Maximiliansau West is also served by the separate Germersheim arm.
  if(id==='07334:1731'){
    if(prev==='07334:1714')return '5'
    if(next==='07334:1714')return '3'
    // KVV station plan 12/25. The two Germersheim services have
    // different eastbound platforms, even on the same pair of legs.
    if(/^S51(?: |$)/.test(key))
      return prev==='07334:1741'||!prev&&next==='07334:1723'?'4':'2'
    if(/^S52(?: |$)/.test(key))return '2'
    if(/^S5(?:3)?(?: |$)/.test(key)){
      if(!prev&&next==='07334:1723')return '5'
      if(!next&&prev==='07334:1723')return '3'
    }
  }
  if(id==='k603'){
    if(prev==='k507'&&next==='k505')return '1'
    if(prev==='k505'&&next==='k507')return '2'
    if(prev==='k507'&&next==='k604')return '9'
    if(prev==='k604'&&next==='k507')return '10'
    if(!next&&prev==='k602')return '1'
    if(!prev&&next==='k602')return '2'
  }
  if(id==='k84'&&(!prev||!next)&&(prev||next)==='k98')return '3'
  if(id==='k605'){
    if((!prev||!next)&&(prev||next)==='k604')return '3'
    return next==='k606'||prev==='k604'?'1':'2'
  }
  // The GTFS stop area groups several arms of these junctions. Resolve
  // the actual platform first, including on short and depot services.
  if(id==='k51')return prev==='k45'||!prev&&next!=='k45'?'1':'2'
  if(id==='k51w')return next==='k58'||!next&&prev!=='k58'?'3':'4'
  if(id==='k51s')return next==='k51w'||prev==='k503'?'5':'6'
  if(id==='k37')return next==='k37w'||!next&&prev!=='k37w'?'3':'4'
  if(id==='k37w')return ['mu','k38'].includes(next)||!next&&!['mu','k38'].includes(prev)?'5':'6'
  // Karlstor and Mathystraße have separate north-south and east-west
  // platforms. In GTFS the fallback names the other arm for some depot
  // and diverted trips, particularly when the journey ends on Karlstraße.
  if(id==='k61')return ['k37','k61e'].includes(next)||!next&&!['k37','k61e'].includes(prev)?'3':'4'
  if(id==='k61e')return prev==='k71'||!prev&&next!=='k71'?'1':'2'
  if(id==='k62')return prev==='k63'||!prev&&next!=='k63'?'3':'4'
  if(id==='k62w')return next==='k508'||!next&&prev!=='k508'?'1':'2'
  // Line 3 connects both parts of Hauptfriedhof. A trip that starts or ends
  // there has no other stop for the GTFS lookup, and the surveyed platform
  // numbers in the south are the reverse of the timetable's.
  if(id==='k402')return next==='k401'||!next&&prev!=='k401'?'1':'2'
  if(id==='k402s'){
    const north=k=>k==='k402'||k==='k403'
    return north(next)||!next&&!north(prev)?'4':'3'
  }
  if(id==='08215:1153')return prev==='08215:1154'||next==='08215:1152'?'12':'11'
  if(id==='08215:212'&&prev==='special:hallenbad-turn')return '2'
  if(id==='k7n'){
    const south=k=>['k7','go','k624'].includes(k)
    return south(next)||!next&&!south(prev)?'3':'4'
  }
  if(id==='k7'){
    const west=k=>['go','k624','k7n'].includes(k)
    const track=west(next)||!next&&!west(prev)?'1':'2'
    return track+(key.startsWith('S')?'b':'a')
  }
  if(id==='mu'&&(next==='k7003'||prev==='k7003'))return next==='k7003'?'3':'4'
  if(id==='k58'){
    const west=k=>k==='k501'||k==='k101'
    if(!west(next)&&(next||west(prev)))return '2'
    return next==='k101'||(!next&&/^S5(?:1)?(?: |$)/.test(key))?'3':'1'
  }
  if(id==='k501'){
    const yard=k=>k==='k990'||k==='k991'
    if(yard(next)||prev&&next&&!yard(prev))return '1'
    if(yard(prev)||/^17(?: |$)/.test(key))return '2'
    return '4'
  }
  if(id==='08121:1114'){
    if(next!=='08121:137'&&(next||prev==='08121:137'))return '1'
    return /^S4[12](?: |$)/.test(key)?'3':'2'
  }
  if(id==='k611')return prev?'1':'2'
  if(id==='k107')return !prev&&next==='k106'?'3':prev==='k106'||next==='k1700'?'1':'2'
  // A low-floor tram may be redirected to Rheinhafen after leaving
  // Starckstraße. Its stopping mark stays on the low half of the platform.
  if(id==='k101'&&prev==='k103'&&key.split(' ')[0]==='S2')return '2a'
  if(id==='k18')return /^(?:8|18)(?: |$)/.test(key)?'2':'1'
  if(id==='k802')return next==='k10'||(!next&&prev!=='k10')?'12':'11'
  if(id==='k85'&&prev==='k71')return '2'
  if(id==='k85'&&next==='k71')return '1'
  const k=parent(id),row=codes[k]
  if(!row)return ''
  function read(side,other){
    if(!other||parent(other)===k)return ''
    const v=row[side+parent(other)]
    return !v?'':typeof v==='string'?v:(v[key.split(' ')[0]]??v[''])
  }
  return read('>',next)||read('<',prev)
}
