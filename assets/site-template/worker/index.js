// ASSETS_AND_DEFAULTS injected at build time.
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}});
const clone=x=>JSON.parse(JSON.stringify(x));
const date=()=>new Date().toLocaleDateString('en-CA',{});
const now=()=>new Date().toISOString();
const statusList=['Interested','Ready to apply','Applied','Recruiter replied','Interview invited','Interviewing','Offer','Rejected by employer','Declined by candidate','Withdrawn','Closed'];
const direction=['Product Marketing','Brand Marketing','Integrated Marketing','Social Media / Content','B2B Sales / BD','Visual / Creative Design','Marketing Operations','Product Operations','PR / Events','Other'];
const scalarFields=['company','title','type','level','location','industry','party','work','status','priority','date','url','salary','follow','contacts','jd','notes','upstream','peers','downstream'];
const validState=s=>s&&Array.isArray(s.jobs)&&s.jobs.length<=2000&&s.jobs.every(j=>j&&typeof j.id==='string'&&typeof j.title==='string'&&typeof j.company==='string')&&new Set(s.jobs.map(j=>j.id)).size===s.jobs.length&&s.profile&&typeof s.profile==='object';
const MAX=1_800_000;
async function read(db) {
  const row=await db.prepare('SELECT revision,payload,updated_at,migrated FROM career_state WHERE id=1').first();
  return row?{revision:row.revision,state:JSON.parse(row.payload),updatedAt:row.updated_at,migrated:!!row.migrated}:{revision:0,state:clone(DEFAULT_STATE),updatedAt:null,migrated:false};
}
async function commit(db,old,state,migrated=old.migrated){
 if(!validState(state)||JSON.stringify(state).length>MAX)throw Error('Invalid archive or size limit exceeded');
 const ts=now(), payload=JSON.stringify(state), rev=old.revision+1;
 let result;
 if(old.revision===0)result=await db.prepare('INSERT OR IGNORE INTO career_state(id,revision,payload,updated_at,migrated) VALUES(1,?,?,?,?)').bind(rev,payload,ts,migrated?1:0).run();
 else result=await db.prepare('UPDATE career_state SET revision=?,payload=?,updated_at=?,migrated=? WHERE id=1 AND revision=?').bind(rev,payload,ts,migrated?1:0,old.revision).run();
 return result.meta.changes===1?{revision:rev,updatedAt:ts,migrated}:null;
}
const hashURL=u=>String(u||'').match(/\/job\/(\d+)\.shtml/)?.[1]||String(u||'').split('?')[0];
function normalizeJob(raw,prior){
 const job={id:prior?.id||'job-'+crypto.randomUUID(),company:'',title:'',type:'Other',level:'Unknown',location:'',industry:'',party:'Unknown',work:'Unknown',status:'Ready to apply',priority:'Not assessed',date:date(),url:'',salary:'',follow:'',contacts:'',jd:'',notes:'',upstream:'',peers:'',downstream:'',history:[],checks:[],...prior};
 for(const k of scalarFields)if(raw[k]!==undefined){if(typeof raw[k]!=='string'||raw[k].length>100000)throw Error('Invalid field '+k);job[k]=raw[k]}
 if(!job.company.trim()||!job.title.trim())throw Error('company and title are required');
 if(!statusList.includes(job.status)||!direction.includes(job.type))throw Error('Invalid status or job type');
 if(raw.research!==undefined){
   const r=raw.research;
   for(const k of ['company','employer','hr','cv','growth','chain'])if(!Array.isArray(r?.[k])||!r[k].every(v=>typeof v==='string'))throw Error('Research needs text array: '+k);
   for(const k of ['questions','sources'])if(!Array.isArray(r[k])||!r[k].every(v=>Array.isArray(v)&&v.length===2&&v.every(x=>typeof x==='string')&&(k!=='sources'||/^https?:\/\//i.test(v[1]))))throw Error('Invalid research '+k);
   job.research=r;
 }
 if(raw.review!==undefined){if(!raw.review||Object.values(raw.review).some(x=>typeof x!=='string'))throw Error('Invalid review');job.review=raw.review}
 return job;
}
const fields=Object.fromEntries(scalarFields.map(k=>[k,{type:'string'}]));
fields.status={type:'string',enum:statusList}; fields.type={type:'string',enum:direction};
fields.research={type:'object',description:'Complete optional research with company, employer, hr, cv, growth, chain (arrays of strings); questions and sources (arrays of [label, value] pairs). Distinguish facts from inference.'};
fields.review={type:'object',description:'Optional string fields headline, warning, strength, gap, next.'};
const schema=(properties,required=[])=>({type:'object',properties,required,additionalProperties:false});
const specs=[
 {name:'list_jobs',description:'List Career Archive jobs, optionally filtering company/title/status. Read-only; each job includes stable id and current status.',inputSchema:schema({query:{type:'string'},status:{type:'string',enum:statusList}})},
 {name:'get_job',description:'Read one entire job by its ID, including JD, research, notes and application history.',inputSchema:schema({id:{type:'string'}},['id'])},
 {name:'add_job',description:'Archive a new verified job without redeploying the Site. Use listing URL and real title, description, salary if available. Unknowns remain blank. Defaults to Ready to apply; existing matching listing is returned without modification.',inputSchema:schema({job:schema(fields,['company','title'])},['job'])},
 {name:'update_job',description:'Update selected fields of an existing archived job without touching other jobs, notes or history. Include only intended changes. Changing status also appends history.',inputSchema:schema({id:{type:'string'},patch:schema(fields),history_note:{type:'string'}},['id','patch'])},
 {name:'update_status',description:'Set a specific job application status, optionally with date, history note and next follow-up. Does not send anything to employer.',inputSchema:schema({id:{type:'string'},status:{type:'string',enum:statusList},date:{type:'string'},note:{type:'string'},follow:{type:'string'}},['id','status'])},
 {name:'archive_info',description:'Read cloud archive revision, job count and whether the existing browser archive has migrated.',inputSchema:schema({})}
];
function result(data){return {content:[{type:'text',text:JSON.stringify(data)}]}}
async function tool(db,name,args={}) {
 const old=await read(db),state=old.state;
 if(name==='archive_info')return {revision:old.revision,migrated:old.migrated,count:state.jobs.length,updatedAt:old.updatedAt};
 if(name==='list_jobs'){
   const q=String(args.query||'').toLowerCase();
   return state.jobs.filter(j=>(!q||(j.company+' '+j.title+' '+(j.url||'')).toLowerCase().includes(q))&&(!args.status||j.status===args.status)).map(({id,company,title,status,location,salary,date,url,follow})=>({id,company,title,status,location,salary,date,url,follow}));
 }
 if(name==='get_job'){const j=state.jobs.find(j=>j.id===args.id);if(!j)throw Error('Job not found');return j}
 // Let the owner initialize old browser data first, if it exists. Writes are durable; they do not require a rebuild.
 let j;
 if(name==='add_job'){
   const raw=args.job||{};const existing=state.jobs.find(x=>(raw.url&&hashURL(raw.url)===hashURL(x.url))||(String(raw.company).toLowerCase()===x.company.toLowerCase()&&String(raw.title).toLowerCase()===x.title.toLowerCase()));
   if(existing)return {created:false,job:existing};
   j=normalizeJob(raw);j.history=[{date:j.date,status:j.status,note:'Opportunity archived (cloud)'}]; state.jobs.unshift(j);
 }else if(name==='update_job'||name==='update_status'){
   const idx=state.jobs.findIndex(x=>x.id===args.id);if(idx<0)throw Error('Job not found');
   const prior=state.jobs[idx];const patch=name==='update_status'?{status:args.status,...(args.follow!==undefined?{follow:args.follow}:{})}:args.patch||{};
   j=normalizeJob(patch,prior);
   if(j.status!==prior.status||args.note||args.history_note)j.history=[...(prior.history||[]),{date:args.date||date(),status:j.status,note:args.note||args.history_note||'Application status updated'}];
   state.jobs[idx]=j;
 }else throw Error('Unknown tool');
 const saved=await commit(db,old,state);
 if(!saved)throw Error('Concurrent update. Read the archive and retry; nothing was overwritten.');
 return {saved:true,revision:saved.revision,job:j};
}
function authenticated(req){return !!req.headers.get('oai-authenticated-user-id')}
function sameOrigin(req){const origin=req.headers.get('origin');return origin&&(origin===new URL(req.url).origin)}
async function rpc(req,db){
 const r=await req.json(),id=r.id??null;
 const respond=(res)=>json({jsonrpc:'2.0',id,result:res});
 if(r.method==='server/discover')return respond({supportedVersions:['2026-07-28'],capabilities:{tools:{}}});
 if(r.method==='initialize')return respond({protocolVersion:r.params?.protocolVersion||'2025-03-26',capabilities:{tools:{}},serverInfo:{name:'Career Archive',version:'1.0.0'}});
 if(r.method==='notifications/initialized')return new Response(null,{status:202});
 if(r.method==='tools/list')return respond({tools:specs});
 if(r.method==='tools/call'){
   if(!authenticated(req))return respond({isError:true,content:[{type:'text',text:'Authentication required'}]});
   try{return respond(result(await tool(db,r.params?.name,r.params?.arguments)))}catch(e){return respond({isError:true,content:[{type:'text',text:e.message}]})}
 }
 return json({jsonrpc:'2.0',id,error:{code:-32601,message:'Method not found'}});
}
export {read,commit,tool,normalizeJob};
export default {async fetch(req,env){
 const path=new URL(req.url).pathname;
 try {
  if(path==='/mcp'&&req.method==='POST')return await rpc(req,env.DB);
  if(path==='/api/state'){
   if(!authenticated(req))return json({error:'Authentication required'},401);
   if(req.method==='GET')return json(await read(env.DB));
   if(req.method==='PUT'){
     if(!sameOrigin(req)||!(req.headers.get('content-type')||'').startsWith('application/json'))return json({error:'Invalid origin'},403);
     const body=await req.json(),old=await read(env.DB);
     if(body.revision!==old.revision)return json({error:'Revision conflict',revision:old.revision},409);
     const saved=await commit(env.DB,old,body.state,old.migrated||body.migrate===true);
     return saved?json(saved):json({error:'Revision conflict'},409);
   }
   return json({error:'Method not allowed'},405);
  }
  const file=ASSETS[path==='/'?'/index.html':path];if(!file)return new Response('Not found',{status:404});
  if(req.method!=='GET'&&req.method!=='HEAD')return new Response('Method not allowed',{status:405});
  return new Response(req.method==='HEAD'?null:file.body,{headers:{'content-type':file.type,'cache-control':'no-cache','x-content-type-options':'nosniff','content-security-policy':"default-src 'self'; style-src 'self' 'unsafe-inline' data:; img-src 'self' data:; script-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'"}});
 }catch(e){return json({error:'Archive operation failed',detail:e.message},500)}
}};
