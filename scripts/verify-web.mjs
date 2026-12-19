// Compare the release against the custom domain with one HTTP/2 session per pass.
import {connect} from 'node:http2'
import {resolve4} from 'node:dns/promises'
import {readFile,readdir} from 'node:fs/promises'
import {setTimeout as delay} from 'node:timers/promises'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {gunzipSync,brotliDecompressSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {starts} from '../web/starts.js'
import {verifyFiles} from './verify-files.mjs'
const dir=process.argv[2]
if(!dir)throw Error('Ausgabeverzeichnis angeben')
const host='kvv.tin.codes'
const queued=[...starts.map(s=>(s.path||'index')+'.html'),'info.html','icon.svg',...(await readdir(join(dir,'assets'))).map(f=>'assets/'+f)]
const count=queued.length
const hostIP=(await resolve4(host))[0]
const openSession=()=>connect('https://'+host,{servername:host,lookup:(_,opts,done)=>{
  if(opts.all)return done(null,[{address:hostIP,family:4}])
  done(null,hostIP,4)
}})
const hash=data=>createHash('sha256').update(data).digest('hex')
let total=0,transferred=0,checked=0
let client=openSession()
async function verify(file){
  const expected=await readFile(join(dir,file))
  const path=file==='index.html'?'/':'/'+file.replace(/\.html$/,'')
  const stream=client.request({':path':path,'accept-encoding':'br,gzip'})
  stream.setTimeout(30000,()=>stream.destroy(Error('Timeout')))
  let headers
  stream.on('response',h=>headers=h)
  const chunks=[]
  for await(const part of stream)chunks.push(part)
  assert.equal(headers[':status'],200)
  const raw=Buffer.concat(chunks)
  const type=headers['content-encoding']
  const data=type==='gzip'?gunzipSync(raw):type==='br'?brotliDecompressSync(raw):raw
  const actualHash=hash(data),expectedHash=hash(expected)
  if(actualHash!==expectedHash){
    let offset=0
    while(offset<Math.min(data.length,expected.length)&&data[offset]===expected[offset])offset++
    throw Error(`Ab Byte ${offset} abweichend · ${data.length}/${expected.length} Byte · SHA-256 ${actualHash.slice(0,16)}/${expectedHash.slice(0,16)}`)
  }
  if(file.endsWith('.html')){
    assert.match(headers['cache-control'],/\bno-cache\b/)
    assert.match(headers['cache-control'],/\bno-transform\b/)
  }
  if(path.startsWith('/assets/'))assert.match(headers['cache-control'],/immutable/)
  if(file.endsWith('.json'))assert.match(headers['content-type'],/application\/json/)
  if(file.endsWith('.js'))assert.match(headers['content-type'],/javascript/)
  total+=data.length
  transferred+=raw.length
  if(++checked%100===0)console.log(checked,'/',count)
}
async function retry(seconds,remaining){
  console.log(remaining,'Dateien nach',seconds,'Sekunden erneut prüfen')
  client.close()
  await delay(seconds*1000)
  client=openSession()
}
try{
  const errors=await verifyFiles(queued,verify,process.argv.includes('--retry')?retry:undefined)
  console.log({checked,count,total,transferred,failed:errors.length})
  assert.equal(checked+errors.length,count)
  if(errors.length){console.error(errors.slice(0,4));process.exitCode=1}
}finally{
  client.close()
}
