// Local-only preview with persistent SQLite, Node 22.13+.
import {createServer} from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,mkdirSync} from 'node:fs';
import worker from './src/worker.js';
const pw=process.env.OWNER_PASSWORD;
if(!pw||pw.length<16||pw.trim()!==pw){console.error('Set OWNER_PASSWORD to a unique password of 16+ characters, no outer spaces.');process.exit(1);}
const root=new URL('./',import.meta.url);mkdirSync(new URL('.local/',root),{recursive:true});
const db=new DatabaseSync(new URL('.local/ranger.sqlite',root));db.exec('PRAGMA foreign_keys=ON;');
if(!db.prepare("SELECT 1 FROM sqlite_master WHERE name='applications'").get())db.exec(readFileSync(new URL('migrations/0001_initial.sql',root),'utf8'));
function wrap(sql,args=[]){const s=db.prepare(sql);return {bind:(...v)=>wrap(sql,v),first:async()=>s.get(...args)||null,run:async()=>({meta:{changes:Number(s.run(...args).changes)}}),execute:()=>s.columns().length?{results:s.all(...args)}:{meta:{changes:Number(s.run(...args).changes)}}};}
const env={OWNER_PASSWORD:pw,DB:{prepare:wrap,batch:async ss=>{db.exec('BEGIN');try{const r=ss.map(s=>s.execute());db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}}},ASSETS:{fetch:async req=>{const p=new URL(req.url).pathname;const n=p==='/'?'index.html':p.slice(1);if(!['index.html','app.js','ranks.js'].includes(n))return new Response('Not found',{status:404});return new Response(readFileSync(new URL('public/'+n,root)),{headers:{'Content-Type':n.endsWith('.js')?'text/javascript':'text/html; charset=utf-8'}});}}};
const port=Number(process.env.PORT||8787);createServer(async(req,res)=>{try{if(!['localhost:'+port,'127.0.0.1:'+port].includes(req.headers.host)){res.writeHead(403);return res.end('Invalid host');}let body;if(!['GET','HEAD'].includes(req.method)){let n=0;const chunks=[];for await(const c of req){n+=c.length;if(n>16000){res.writeHead(413);return res.end('Too large');}chunks.push(c);}body=Buffer.concat(chunks);}const r=await worker.fetch(new Request('http://'+req.headers.host+req.url,{method:req.method,headers:req.headers,body}),env);res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()));}catch(e){console.error(e.message);res.writeHead(500);res.end('Local server error');}}).listen(port,'127.0.0.1',()=>console.log('Open http://localhost:'+port));
