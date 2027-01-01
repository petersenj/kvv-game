import {test} from 'node:test'
import assert from 'node:assert/strict'
import {scheduledDepartures,timetableClock,timetableDate} from '../src/simulation/timetable.js'

const db=(id,options={})=>scheduledDepartures(id,{limit:Infinity,legs:true,...options})
  .filter(row=>row.regional)

test('S3 38322 keeps its identity without inventing a leg across the gap',()=>{
  const [first]=db('k90',{ref:'6',next:'k801'})
  assert.deepEqual([first.line,first.target,first.minute,first.start,first.end],
    ['S3','Germersheim, Bahnhof',501,540,780])
  assert.match(first.run,/^DB\//)
  assert.deepEqual(db('k801',{next:'08215:1854'}),[])
  const [later]=db('08215:1854',{ref:'1b',next:'08215:1855'})
  assert.equal(later.run,first.run)
  assert.equal(later.prev,undefined)
  assert.equal(timetableClock(later.start),'08:33')
  assert.deepEqual(db('08215:1854',{ref:'1a'}),[])
  const [board]=db('08215:1855',{ref:'2a',legs:false})
  assert.deepEqual([board.line,board.target,board.wait,board.next],['S3','Karlsruhe Hauptbahnhof',6,'08215:1854'])
})

test('Only the surveyed pair of tracks gets a departure and an arrival',()=>{
  const [west]=db('07334:1723',{next:'07334:1731'})
  assert.deepEqual([west.line,west.ref,timetableClock(west.start),timetableClock(west.end)],
    ['RB51','2','08:49','08:51'])
  assert.deepEqual(db('07334:1731',{ref:'4'}),[])
  assert.equal(db('07334:1731',{ref:'5'})[0].line,'RB51')
  // RE2 reaches Achern on 3, while the simulator's southbound leg ends on 2.
  assert.deepEqual(db('08216:32227',{next:'08317:33013'}),[])
  const north=db('08317:33013',{next:'08216:32227',horizon:340})
  assert.equal(north[0].line,'RE2')
  assert.equal(north.at(-1).line,'RE7')
  const [murg]=db('08216:32825',{next:'08216:34762'})
  assert.deepEqual([murg.line,murg.ref,murg.start,murg.end],['RB41','1',240,300])
})

test('RB44 has a scheduled minute of dwell between consecutive legs',()=>{
  const time=(22*60+27-492)*60
  const [a]=db('08216:35112',{time,next:'08211:35113'})
  const [b]=db('08211:35113',{time,next:'08216:32227'})
  assert.equal(a.line,'RB44')
  assert.equal(a.run,b.run)
  assert.equal(b.prev,'08216:35112')
  assert.equal(a.end,time+120)
  assert.equal(b.start,time+180)
})

test('NVBW calendar starts on 25 October and keeps GTFS times past midnight',()=>{
  const time=-47*86400
  assert.equal(timetableDate(time),'2026-10-25')
  assert.deepEqual(db('08215:1855',{time:time-86400,horizon:600}),[])
  assert.ok(db('08215:1855',{time,horizon:600}).length)
  const midnight=(1440-492)*60
  const [late]=db('08215:1855',{time:midnight-60,horizon:0})
  assert.equal(late.end,midnight+120)
  const [night]=db('08215:1855',{time:midnight+75*60,horizon:0})
  assert.equal(night.line,'S3')
  assert.equal(night.minute,1515)
  assert.equal(night.start,midnight+75*60)
})
