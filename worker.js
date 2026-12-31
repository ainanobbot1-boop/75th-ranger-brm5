import { ranks, branches, entryRank, firstFlagRank } from '../public/ranks.js';
const encoder = new TextEncoder();
const hex = bytes => [...new Uint8Array(bytes)].map(b=>b.toString(16).padStart(2,'0')).join('');
const hash = async s => hex(await crypto.subtle.digest('SHA-256',encoder.encode(s)));
const random = () => hex(crypto.getRandomValues(new Uint8Array(32)));
const now = () => Math.floor(Date.now()/1000);
const json = (data,status=200,extra={})=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...extra}});
const fail = (message,status=400)=>json({error:message},status);
const cookie = (value,age)=>`ranger_session=${value}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${age}`;
const clean = (s,max) => typeof s==='string' ? s.trim().slice(0,max+1) : '';
const valid = (s,min,max)=>s.length>=min && s.length<=max;
async function body(req){if(!req.headers.get('content-type')?.includes('application/json'))throw new Error('BAD_BODY'); if(Number(req.headers.get('content-length'))>16000)throw new Error('BAD_BODY');const raw=await req.text();if(raw.length>16000)throw new Error('BAD_BODY');let val;try{val=JSON.parse(raw)}catch{throw new Error('BAD_BODY')}if(!val||typeof val!=='object'||Array.isArray(val))throw new Error('BAD_BODY');return val;}
async function session(req,db){const value=req.headers.get('cookie')?.match(/(?:^|;\s*)ranger_session=([a-f0-9]{64})(?:;|$)/)?.[1];if(!value)return null;const token=await hash(value);return await db.prepare('SELECT token_hash FROM sessions WHERE token_hash=? AND expires>?').bind(token,now()).first();}
function safeEqual(a,b){let diff=a.length^b.length;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^(b.charCodeAt(i)||0);return diff===0;}
export default {async fetch(req,env){
 const url=new URL(req.url), path=url.pathname, method=req.method;
 if(!path.startsWith('/api/'))return env.ASSETS.fetch(req);
 if(!['GET','POST','DELETE'].includes(method))return fail('Method not allowed',405);
 if(method!=='GET'&&req.headers.get('origin')!==url.origin)return fail('Invalid request origin',403);
 const db=env.DB;
 try{
 if(path==='/api/applications'&&method==='POST'){
  const b=await body(req),username=clean(b.username,20),branch=clean(b.branch,50),experience=clean(b.experience,1000),motivation=clean(b.motivation,1500);
  if(!/^[A-Za-z0-9_]{3,20}$/.test(username)||!branches.includes(branch)||!valid(experience,0,1000)||!valid(motivation,10,1500)||b.consent!==true)return fail('Check your Roblox username, branch, motivation and privacy consent.');
  if(b.website)return fail('Invalid application');
  if(await db.prepare('SELECT id FROM personnel WHERE username=?').bind(username).first())return fail('A membership already exists for this username.',409);
  const id=crypto.randomUUID();
  try{await db.prepare('INSERT INTO applications(id,username,branch,experience,motivation) VALUES(?,?,?,?,?)').bind(id,username,branch,experience,motivation).run();}catch(e){if(/unique/i.test(e.message))return fail('An active application or membership already exists for this username.',409);throw e;}
  return json({id,status:'pending'},201);
 }
 if(path==='/api/login'&&method==='POST'){
  if(typeof env.OWNER_PASSWORD!=='string'||env.OWNER_PASSWORD.length<16)return fail('Owner login is not configured. Set the server secret first.',503);
  const b=await body(req),password=clean(b.password,256);
  const window=Math.floor(now()/900),key=await hash((req.headers.get('CF-Connecting-IP')||'local')+'|'+env.OWNER_PASSWORD);
  const rate=await db.prepare('INSERT INTO login_limits(key,window,attempts) VALUES(?,?,1) ON CONFLICT(key) DO UPDATE SET attempts=CASE WHEN window=excluded.window THEN attempts+1 ELSE 1 END, window=excluded.window RETURNING attempts').bind(key,window).first();
  if(rate.attempts>8)return fail('Too many login attempts. Try again later.',429);
  if(!safeEqual(await hash(password),await hash(env.OWNER_PASSWORD)))return fail('Incorrect owner password.',401);
  const token=random(),tokenHash=await hash(token);
  await db.batch([db.prepare('DELETE FROM sessions WHERE expires<=?').bind(now()),db.prepare('DELETE FROM login_limits WHERE window<?').bind(window-4),db.prepare('INSERT INTO sessions(token_hash,expires) VALUES(?,?)').bind(tokenHash,now()+28800)]);
  return json({authenticated:true},200,{'Set-Cookie':cookie(token,28800)});
 }
 const auth=await session(req,db);
 if(path==='/api/session'&&method==='GET')return json({authenticated:!!auth});
 if(!auth)return fail('Owner login required.',401);
 if(path==='/api/logout'&&method==='POST'){await db.prepare('DELETE FROM sessions WHERE token_hash=?').bind(auth.token_hash).run();return json({ok:true},200,{'Set-Cookie':cookie('',0)});}
 if(path==='/api/dashboard'&&method==='GET'){
  const [a,p,h]=await db.batch([db.prepare('SELECT * FROM applications ORDER BY submitted_at DESC'),db.prepare('SELECT * FROM personnel ORDER BY rank,username'),db.prepare('SELECT promotions.*,personnel.username FROM promotions JOIN personnel ON personnel.id=promotions.member_id ORDER BY created_at DESC')]);
  return json({applications:a.results,personnel:p.results,promotions:h.results});
 }
 let match=path.match(/^\/api\/applications\/([a-f0-9-]{36})\/decision$/);
 if(match&&method==='POST'){
  const b=await body(req),note=clean(b.note,2000);
  if(!['approved','rejected'].includes(b.status)||!valid(note,1,2000))return fail('A decision and reason are required.');
  const result=await db.prepare("UPDATE applications SET status=?,decision_note=?,decided_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND status='pending'").bind(b.status,note,match[1]).run();
  if(!result.meta.changes)return fail('Application no longer pending or not found.',409);
  return json({ok:true});
 }
 if(path==='/api/promotions'&&method==='POST'){
  const b=await body(req),reason=clean(b.reason,2000),id=clean(b.memberId,36),newRank=b.newRank;
  if(!Number.isInteger(newRank)||newRank<0||newRank>=ranks.length||!valid(reason,10,2000))return fail('Select a higher rank and enter a reason of at least 10 characters.');
  const m=await db.prepare('SELECT rank FROM personnel WHERE id=?').bind(id).first();if(!m)return fail('Member not found.',404);
  if(newRank>=m.rank)return fail('Promotions must move to a higher rank.');
  if(m.rank>firstFlagRank&&newRank<=firstFlagRank&&b.leadership!==true)return fail('Leadership approval is required for flag officer selection.');
  try{await db.prepare('INSERT INTO promotions(id,member_id,old_rank,new_rank,reason,leadership_confirmed) VALUES(?,?,?,?,?,?)').bind(crypto.randomUUID(),id,m.rank,newRank,reason,b.leadership===true?1:0).run();}catch(e){if(/unique/i.test(e.message))return fail('Only one General of the Army may exist at a time.',409);if(/rank changed/i.test(e.message))return fail('Rank changed. Refresh and try again.',409);throw e;}
  return json({ok:true},201);
 }
 match=path.match(/^\/api\/applications\/([a-f0-9-]{36})$/);
 if(match&&method==='DELETE'){const r=await db.prepare('DELETE FROM applications WHERE id=? AND status<>\'approved\'').bind(match[1]).run();return json({ok:!!r.meta.changes});}
 match=path.match(/^\/api\/personnel\/([a-f0-9-]{36})$/);
 if(match&&method==='DELETE'){await db.batch([db.prepare('DELETE FROM applications WHERE id=(SELECT application_id FROM personnel WHERE id=?)').bind(match[1]),db.prepare('DELETE FROM personnel WHERE id=?').bind(match[1])]);return json({ok:true});}
 return fail('Not found.',404);
 }catch(e){if(e.message==='BAD_BODY')return fail('Invalid request body.');console.error('API error',e.message);return fail('Server or database error. Please try again.',500);}
}};
