import {EventEmitter} from 'node:events';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {profiles} from './profiles.mjs';
import {full} from './full.mjs';
import {run} from './run.mjs';

const assets = new Map([
  ['/', ['studio.html','text/html']],
  ['/studio.css', ['studio.css','text/css']],
  ['/mobile-cases.mjs', ['mobile-cases.mjs','text/javascript']],
  ['/profiles.mjs', ['profiles.mjs','text/javascript']],
  ['/studio.js', ['studio.js','text/javascript']]
]);
const runs = [];
const frames = new EventEmitter();
let batch;
async function journey(suite,profile) {
  const state = {id:randomUUID(),suite,profile,status:'running',steps:[]};
  runs.unshift(state);
  if (runs.length > 12) runs.pop();
  try { await run(suite,state,shot=>frames.emit(state.id,shot)); }
  finally { frames.emit(state.id,null); }
  return state;
}
const host = '127.0.0.1:4177';
createServer(async (req,res) => {
  res.setHeader('Cache-Control','no-store');
  if (req.headers.host !== host) return res.writeHead(403).end();
  if (req.method === 'GET' && assets.has(req.url)) {
    const [file,type] = assets.get(req.url);
    try {
      const body = await readFile(new URL(file,import.meta.url));
      return res.writeHead(200,{'Content-Type':type}).end(body);
    } catch { return res.writeHead(500).end(); }
  }
  if (req.method === 'GET' && req.url === '/state') {
    const history = runs.map(({frame,checkpoints,...result}) => result);
    return res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(batch?[batch,...history]:history));
  }
  if (req.method === 'GET' && req.url.startsWith('/frame/')) {
    const url = new URL(req.url, 'http://'+host);
    const run = runs.find(r => r.id === url.pathname.slice(7));
    const shot = url.searchParams.has('case') ? run?.checkpoints?.[url.searchParams.get('case')] : run?.frame;
    if (!Buffer.isBuffer(shot)) return res.writeHead(404).end();
    return res.writeHead(200,{'Content-Type':'image/jpeg'}).end(shot);
  }
  if (req.method === 'GET' && req.url.startsWith('/live/')) {
    const run = runs.find(r => r.id === req.url.slice(6));
    if (!run || run.suite === 'load') return res.writeHead(404).end();
    res.writeHead(200,{'Content-Type':'multipart/x-mixed-replace; boundary=capture'});
    res.flushHeaders();
    function send(shot) {
      if (!shot) return res.end('--capture--\r\n');
      if (res.writableNeedDrain) return;
      res.write('--capture\r\nContent-Type: image/jpeg\r\nContent-Length: '+shot.length+'\r\n\r\n');
      res.write(shot);
      res.write('\r\n');
    }
    if (run.frame) send(run.frame);
    if (run.status !== 'running') return send(null);
    frames.on(run.id,send);
    res.on('close',()=>frames.off(run.id,send));
    return;
  }
  if (req.method === 'POST' && ['/mobile','/admin','/delivery','/load','/full'].includes(req.url)) {
    if (req.headers.origin !== 'http://'+host) return res.writeHead(403).end();
    if (batch?.status === 'running' || runs[0]?.status === 'running') return res.writeHead(409).end();
    const suite = req.url.slice(1);
    if (suite === 'full') {
      batch = {id:randomUUID(),suite};
      void full(batch,journey);
      return res.writeHead(202).end(batch.id);
    }
    const choice = req.headers['x-run-profile'];
    const profile = choice === undefined ? profiles[suite][0] : profiles[suite].find(p => p.name === choice);
    if (!profile) return res.writeHead(400).end('Unknown profile');
    void journey(suite,profile);
    return res.writeHead(202).end(runs[0].id);
  }
  res.writeHead(404).end();
}).listen(4177,'127.0.0.1',() => console.log('http://'+host));
