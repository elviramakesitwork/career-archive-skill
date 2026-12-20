'use strict';
(async function(){
const $=s=>document.querySelector(s), e=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),clone=v=>JSON.parse(JSON.stringify(v)),today=()=>new Date().toISOString().slice(0,10);
const STATUS=['Interested','Ready to apply','Applied','Recruiter replied','Interview invited','Interviewing','Offer','Rejected by employer','Declined by candidate','Withdrawn','Closed'];
const TYPES=['Product Marketing','Brand Marketing','Integrated Marketing','Social Media / Content','B2B Sales / BD','Visual / Creative Design','Marketing Operations','Product Operations','PR / Events','Other'];
const LEVEL=['Unknown','Intern','Junior','Associate','Mid-level','Senior','Manager','Lead / Head'];
const DEFAULTS={company:'',title:'',type:'Other',level:'Unknown',location:'',industry:'',party:'Unknown',work:'Unknown',status:'Interested',priority:'Not assessed',date:'',url:'',jd:'',notes:'',contacts:'',upstream:'',peers:'',downstream:'',salary:'',follow:'',checks:[],history:[]};
const dims=[
 ['brand','Brand & integrated marketing',/brand marketing|campaign|brand strategy|品牌营销|整合营销/i,'Campaign planning, positioning and measurement'],
 ['product','Product marketing / GTM',/product marketing|product specialist|go.to.market|\bgtm\b|launch|产品营销|新品上市/i,'Market segmentation, positioning, sales enablement and launch planning'],
 ['research','Market & competitive research',/market research|competitor|market insight|market analysis|市场调研|竞品/i,'Customer research, market sizing and competitor analysis'],
 ['content','Content & social media',/social media|content strateg|content marketing|instagram|linkedin|社媒|内容运营/i,'Content strategy, distribution and audience growth'],
 ['analytics','Analytics & measurement',/analytics|\broi\b|\bkpi\b|conversion|metrics|数据分析|转化率/i,'Measurement plans, attribution and reporting'],
 ['commercial','Commercial & sales support',/sales enablement|revenue|commercial|sales support|销售支持|营收/i,'Sales funnel, pricing, commercial results'],
 ['b2b','B2B sales & development',/\bb2b\b|business development|account management|pipeline|lead generation|客户开发|商务拓展/i,'Customer discovery, pipeline, proposals and negotiations'],
 ['retail','Retail & customer relationship',/retail|\bcrm\b|loyalty|customer experience|零售|客户关系/i,'Customer segmentation, retention and service'],
 ['project','Project ownership',/project management|ownership|cross.functional|stakeholder|coordination|项目管理|跨部门/i,'Resource planning, decision-making and delivery'],
 ['international','International collaboration',/english|global|international|regional|overseas|cross.cultural|英语|海外/i,'Cross-cultural communication and localization'],
 ['supply','Supply chain & vendors',/supplier|vendor|procurement|sourcing|logistics|供应商|供应链/i,'Supplier evaluation, negotiation and delivery'],
 ['design','Visual design & creative systems',/visual|design|creative|figma|adobe|视觉设计|平面设计/i,'User-centered creative systems and commercial evidence'],
 ['pr','PR, partnerships & events',/\bpr\b|public relations|event|influencer|community|公关|活动策划/i,'Partner relations and event measurement'],
 ['performance','Performance marketing',/paid media|performance marketing|\bseo\b|\bsem\b|\broas\b|广告投放/i,'Channel testing, budget and conversion tracking'],
 ['technical','Technical & industry knowledge',/technical product|engineering|industrial|hardware|saas|技术产品|工程/i,'Product specification, applications and buyer needs'],
 ['ai','Digital & AI workflows',/\bai\b|automation workflow|digital tools|人工智能|自动化/i,'Workflow design, efficiency and quality measurement'],
 ['lead','Team leadership',/people management|team management|direct report|manage a team|团队管理|管理经验/i,'People management, budget, strategic responsibility']
];
const initialProfile={headline:'',goal:'',locations:'',industries:'',preferences:'',skills:Object.fromEntries(dims.map(([id])=>[id,{level:0,evidence:''}]))};
const seed=[];
const STORAGE='career-archive-v1';
let state={jobs:[],profile:clone(initialProfile),tasks:{},notes:{},importedJobIDs:[]};let storageOK=true;let legacyRaw=null;
try{legacyRaw=localStorage.getItem(STORAGE);if(legacyRaw){let v=JSON.parse(legacyRaw);if(Array.isArray(v.jobs))state={...state,...v,profile:{...initialProfile,...v.profile,skills:{...initialProfile.skills,...v.profile?.skills}}}}}catch(err){storageOK=false}
// CLOUD_START
const syncKey=STORAGE+'-cloud-v1', pendingKey=STORAGE+'-pending-cloud-v1', backupKey=STORAGE+'-legacy-backup';
let cloudRev=null, cloudMigrated=false, syncBlocked=false, saving=false, queued=null;
function syncStatus(t,error=false){const el=$('#syncState');if(el){el.textContent=t;el.dataset.error=String(error)}}
function storeLocal(){try{localStorage.setItem(STORAGE,JSON.stringify(state));storageOK=true}catch(err){storageOK=false}}
function rememberPending(snapshot,rev){try{localStorage.setItem(pendingKey,JSON.stringify({state:snapshot,revision:rev}))}catch(e){storageOK=false}}
async function fetchDeadline(path,options={}){
 const controller=new AbortController();
 const timer=setTimeout(()=>controller.abort(),9000);
 try{return await fetch(path,{...options,signal:controller.signal})}
 finally{clearTimeout(timer)}
}
async function putCloud(snapshot,rev,migrate=false){
 const response=await fetchDeadline('/api/state',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({state:snapshot,revision:rev,migrate}),cache:'no-store'});
 if(response.status===409)throw Object.assign(new Error('Cloud archive has newer changes'),{conflict:true});
 if(!response.ok)throw new Error('Cloud save failed: '+response.status);
 return response.json();
}
async function loadCloud(){
 syncStatus('Connecting to cloud…');
 let marker,pending;
 try{marker=localStorage.getItem(syncKey);pending=JSON.parse(localStorage.getItem(pendingKey)||'null')}catch(e){}
 try{
   const r=await fetchDeadline('/api/state',{cache:'no-store'});if(!r.ok)throw new Error('Cloud connection failed: '+r.status);
   let remote=await r.json(); cloudRev=remote.revision;cloudMigrated=remote.migrated;
   if(pending&&pending.state){
     if(pending.revision!==remote.revision){
       if(JSON.stringify(pending.state)===JSON.stringify(remote.state)){state=remote.state}
       else{state=pending.state;syncBlocked=true;syncStatus('Sync conflict: local draft retained. Export a backup before refreshing.',true);return}
     } else {state=pending.state;let done=await putCloud(state,remote.revision,remote.revision===0&&!marker&&!!legacyRaw);cloudRev=done.revision;cloudMigrated=done.migrated;}
   } else if(!marker&&legacyRaw){
     try{if(!localStorage.getItem(backupKey))localStorage.setItem(backupKey,legacyRaw)}catch(e){}
     // Old browser is authoritative only if the cloud archive has not been edited.
     if(remote.revision===0){
       rememberPending(clone(state),0);let done=await putCloud(state,0,true);cloudRev=done.revision;cloudMigrated=true;
     }else{
       // A second browser or earlier tool write must never be silently overwritten.
       if(JSON.stringify(state)!==JSON.stringify(remote.state)&&!remote.migrated){syncBlocked=true;rememberPending(clone(state),null);syncStatus('Existing cloud records found. Local archive retained; export a backup before refreshing.',true);return}
       state=remote.state;
     }
   } else {state=remote.state}
   try{localStorage.setItem(syncKey,'1');localStorage.removeItem(pendingKey)}catch(e){}
   storeLocal();syncStatus('Cloud connected');
 }catch(err){syncBlocked=true;syncStatus('Offline: local data retained. Refresh to retry.',true)}
}
async function flush(){
 if(saving||syncBlocked||cloudRev===null)return;
 saving=true;
 try{
   while(queued){const snapshot=queued;queued=null;rememberPending(snapshot,cloudRev);syncStatus('Saving to cloud…');
     const done=await putCloud(snapshot,cloudRev,false);cloudRev=done.revision;cloudMigrated=done.migrated;
     if(!queued){try{localStorage.removeItem(pendingKey);localStorage.setItem(syncKey,'1')}catch(e){};syncStatus('Cloud saved · '+new Date().toLocaleTimeString('en',{hour:'2-digit',minute:'2-digit'}))}
   }
 }catch(err){syncBlocked=true;rememberPending(clone(state),cloudRev);syncStatus(err.conflict?'Sync conflict. Draft retained; export before refreshing.':'Cloud save failed: · 本机草稿已保留，刷新后重试。',true)}
 finally{saving=false}
}
function save(){storeLocal();queued=clone(state);rememberPending(queued,cloudRev);if(!storageOK)toast('Local storage unavailable. Export a backup.');void flush()}
await loadCloud();
$('#syncRefresh').onclick=async()=>{
 if(saving||queued&&!syncBlocked){toast('Saving, please wait.');return}
 if(syncBlocked){if(!confirm('Local changes may be unsynced. Export a backup first. Refreshing will display the current cloud state, not overwrite it.'))return;try{localStorage.setItem(STORAGE+'-recovery-'+Date.now(),JSON.stringify(state));localStorage.removeItem(pendingKey);localStorage.setItem(syncKey,'1')}catch(err){toast('Backup failed. Export JSON first.');return}}
 location.reload()
};

let view='dashboard', activeId=null, activeTab='Overview', filter='',statusFilter='',typeFilter='',compareIds=new Set(),editId=null;
const tabs=['Overview','Employer & Interview','Tailored CV','Growth','Business Ecosystem','Notes & History'];
const fieldLabels={company:'Company',title:'Job title',type:'Job family',level:'Seniority',location:'Location',industry:'Industry',party:'Organization type',work:'Employment type',status:'Application status',priority:'Priority',date:'Date added',url:'Source URL',salary:'Advertised compensation',follow:'Next follow-up',contacts:'Contact / stakeholder notes',jd:'Job description (JD)',notes:'Notes',upstream:'Upstream stakeholders',peers:'Cross-functional partners',downstream:'Downstream stakeholders'};
const levels=['No evidence','Transferable exposure','Project exposure','Independent execution','Repeatedly verified'];
const opts=(items,value)=>items.map(x=>'<option '+(x===value?'selected':'')+'>'+e(x)+'</option>').join('');
const btn=(t,a,cls='secondary')=>'<button class="'+cls+'" data-act="'+e(a)+'">'+e(t)+'</button>';
const h=(title,desc='',action='')=>'<div class="page-head"><div><h1>'+e(title)+'</h1>'+(desc?'<p class="sub">'+e(desc)+'</p>':'')+'</div>'+action+'</div>';
const card=(title,body)=>'<section class="card section-card"><div class="section-title"><h2>'+e(title)+'</h2></div>'+body+'</section>';
const list=a=>a?.length?'<ul class="list-block">'+a.map(x=>'<li>'+e(x)+'</li>').join('')+'</ul>':'<p class="empty">No information recorded.</p>';
const chip=t=>'<span class="badge">'+e(t||'Unknown')+'</span>';
const job=id=>state.jobs.find(j=>j.id===id);
const textblock=t=>'<div class="job-brief">'+e(t||'Not recorded')+'</div>';
const safeUrl=u=>/^https?:\/\//i.test(u||'');
const field=(k,v='',multi=false)=>'<label class="field '+(multi?'full':'')+'">'+e(fieldLabels[k]||k)+(multi?'<textarea name="'+e(k)+'">'+e(v)+'</textarea>':'<input name="'+e(k)+'" value="'+e(v)+'">')+'</label>';
const select=(k,v,items)=>'<label class="field">'+e(fieldLabels[k]||k)+'<select name="'+e(k)+'">'+opts(items,v)+'</select></label>';
const dateField=(k,v)=>'<label class="field">'+e(fieldLabels[k])+'<input type="date" name="'+e(k)+'" value="'+e(v)+'"></label>';
function toast(s){let el=$('#toast');el.textContent=s;el.style.display='block';setTimeout(()=>el.style.display='none',3000)}
function analysis(j){let observed=dims.filter(d=>d[2].test(j.jd||''));let rows=observed.map(([id,name,re,learn])=>({id,name,learn,...(state.profile.skills[id]||{level:0,evidence:''})}));let score=(j.jd||'').length>=65&&rows.length>=2?Math.round(100*rows.reduce((x,r)=>x+(r.evidence?Math.min(4,Number(r.level)||0):0)/4,0)/rows.length):null;return {rows,score}}
function score(j){let a=analysis(j);return a.score===null?'Not assessed':a.score+'%'}
function row(j){return '<div class="job-row" data-open="'+e(j.id)+'"><span class="monogram">'+e(j.company.slice(0,2).toUpperCase())+'</span><div><div class="job-title">'+e(j.title)+'</div><div class="job-meta">'+e(j.company)+' · '+e(j.location||'Location unknown')+'</div></div><div class="job-right">'+chip(j.status)+'<span class="score">'+e(score(j))+'</span></div></div>'}
function render(){
 document.querySelectorAll('#nav button').forEach(b=>b.classList.toggle('active',b.dataset.view===view));
 $('#crumb').textContent=view.toUpperCase();
 let html='';
 if(view==='dashboard'){
  const active=state.jobs.filter(j=>['Applied','Recruiter replied','Interview invited','Interviewing','Offer'].includes(j.status)).length,interviews=state.jobs.filter(j=>j.status==='Interview invited'||j.status==='Interviewing').length;
  const scores=state.jobs.map(j=>analysis(j).score).filter(x=>x!==null);
  html=h('Career overview','Track opportunities, evidence and next steps.',btn('View opportunities','jobs','primary'))+'<div class="stats">'+[['Total opportunities',state.jobs.length],['Active applications',active],['Interviews',interviews],['Average evidence coverage',scores.length?Math.round(scores.reduce((a,b)=>a+b,0)/scores.length)+'%':'—']].map(([a,b])=>'<div class="stat"><label>'+a+'</label><strong>'+e(b)+'</strong></div>').join('')+'</div><div class="grid-two"><div>'+card('Recent opportunities',state.jobs.length?state.jobs.slice(0,8).map(row).join(''):'<p class="empty">Add your first opportunity to begin.</p>')+'</div><div>'+card('Upcoming follow-ups',state.jobs.filter(j=>j.follow&&!['Rejected by employer','Declined by candidate','Withdrawn','Closed'].includes(j.status)).sort((a,b)=>a.follow.localeCompare(b.follow)).map(j=>'<p>'+e(j.follow)+' · '+e(j.company)+' '+btn('Open','open:'+j.id,'plain')+'</p>').join('')||'<p class="empty">No follow-up dates yet.</p>')+'</div></div>';
 }else if(view==='jobs'){
  let jobs=state.jobs.filter(j=>(!filter||(j.company+' '+j.title+' '+j.jd+' '+j.notes).toLowerCase().includes(filter.toLowerCase()))&&(!statusFilter||j.status===statusFilter)&&(!typeFilter||j.type===typeFilter));
  html=h('Opportunities','Search and filter your private job archive.',btn('New opportunity','add','primary'))+'<div class="filters"><input id="search" placeholder="Search jobs, companies and notes" value="'+e(filter)+'"><select id="statusFilter"><option value="">All statuses</option>'+opts(STATUS,statusFilter)+'</select><select id="typeFilter"><option value="">All job families</option>'+opts(TYPES,typeFilter)+'</select>'+btn('Clear filters','clearFilters')+'</div><p class="tiny">'+jobs.length+' of '+state.jobs.length+' opportunities</p>'+card('Job archive',jobs.length?jobs.map(row).join(''):'<p class="empty">No matching opportunities.</p>');
 }else if(view==='compare'){
  let jobs=state.jobs.filter(j=>compareIds.has(j.id)),rows=[['Status',j=>j.status],['Evidence coverage',score],['Location',j=>j.location],['Compensation',j=>j.salary],['Priority',j=>j.priority],['Transferable strengths',j=>j.review?.strength||''],['Skill gaps',j=>j.review?.gap||''],['Career value',j=>j.review?.headline||''],['Next step',j=>j.review?.next||j.follow]];
  html=h('Compare opportunities','Compare verified job information and your own evidence.')+'<div class="mini-select">'+state.jobs.map(j=>'<label><input type="checkbox" data-compare="'+e(j.id)+'" '+(compareIds.has(j.id)?'checked':'')+'>'+e(j.company+' · '+j.title)+'</label>').join('')+'</div>'+(jobs.length?'<div class="job-list"><table class="job-table compare-table"><thead><tr><th>Dimension</th>'+jobs.map(j=>'<th>'+e(j.company+' · '+j.title)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(([n,f])=>'<tr><td>'+e(n)+'</td>'+jobs.map(j=>'<td>'+e(f(j)||'Unknown')+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>':'<p class="empty">Select opportunities to compare.</p>');
 }else if(view==='timeline'){
  let events=state.jobs.flatMap(j=>(j.history||[]).map(x=>({...x,j}))).sort((a,b)=>String(b.date).localeCompare(String(a.date)));
  html=h('Application timeline','A history of updates, interviews and decisions.')+card('History',events.length?'<div class="timeline">'+events.map(x=>'<div class="timeline-item"><div class="date">'+e(x.date)+'</div><h3>'+e(x.j.company+' · '+x.j.title)+'</h3>'+chip(x.status)+'<p>'+e(x.note)+'</p></div>').join('')+'</div>':'<p class="empty">No application events yet.</p>');
 }else if(view==='profile'){
  html=h('Career profile','Your evidence is the basis for analysis. Do not invent achievements.',btn('Save profile','saveProfile','primary'))+'<div class="profile-grid">'+[['headline','Professional headline'],['goal','Career goal'],['locations','Preferred locations'],['industries','Preferred industries'],['preferences','Decision criteria']].map(([k,l])=>'<label class="field">'+l+'<textarea id="p-'+k+'">'+e(state.profile[k])+'</textarea></label>').join('')+'</div>'+card('Skills and evidence','<div class="skill-grid">'+dims.map(([id,n,re,learn])=>{let p=state.profile.skills[id]||{};return '<div class="skill-card"><h3>'+e(n)+'</h3><select id="l-'+id+'">'+levels.map((v,i)=>'<option value="'+i+'" '+(Number(p.level)===i?'selected':'')+'>'+i+' · '+v+'</option>').join('')+'</select><textarea id="e-'+id+'" placeholder="Add factual evidence">'+e(p.evidence)+'</textarea><p class="note">'+e(learn)+'</p></div>'}).join('')+'</div>');
 }else if(view==='skills'){
  let count={};state.jobs.forEach(j=>analysis(j).rows.forEach(r=>{if(!r.evidence||Number(r.level)<3)count[r.id]=(count[r.id]||0)+1}));
  html=h('Skill Growth','Prioritize gaps that recur across recorded job descriptions.',btn('Edit evidence','profile'))+card('Recurring gaps',Object.keys(count).length?list(Object.entries(count).sort((a,b)=>b[1]-a[1]).map(([id,n])=>dims.find(d=>d[0]===id)[1]+' · '+n+' opportunities')):'<p class="empty">Add job descriptions and profile evidence to identify gaps.</p>')+card('Learning journal','<textarea class="notes-area" id="growthNotes" placeholder="Record learning, experiments and evidence">'+e(state.notes?.growth||'')+'</textarea>'+btn('Save journal','saveGrowth','primary'));
 }else if(view==='detail'){
  let j=job(activeId);if(!j){view='jobs';return render()}
  let a=analysis(j),r=j.research||{},rv=j.review||{};
  const sectionArray=(name,arr)=>card(name,list(arr||[]));
  const buttons=btn('Edit','edit:'+j.id)+btn('Copy analysis prompt','prompt:'+j.id)+btn('Delete','delete:'+j.id,'danger');
  html='<div class="detail-head"><div><div class="eyebrow">'+e(j.company)+'</div><h1>'+e(j.title)+'</h1><div class="chips">'+[j.status,j.type,j.level,j.location,j.priority].filter(Boolean).map(chip).join('')+'</div></div><div class="detail-actions">'+buttons+'</div></div><div class="tabs">'+tabs.map(t=>'<button data-tab="'+e(t)+'" class="'+(activeTab===t?'active':'')+'">'+e(t)+'</button>').join('')+'</div>';
  if(activeTab==='Overview')html+=card('Evidence coverage','<div class="metric-highlight"><div class="big-score">'+e(score(j))+'</div><p class="note">A transparent keyword-based evidence heuristic, not a hiring probability. Unrecorded evidence counts as unverified.</p></div>'+list(a.rows.map(x=>x.name+' · '+levels[Math.max(0,Math.min(4,Number(x.level)||0))]+(x.evidence?' — '+x.evidence:' — No factual evidence recorded.'))))+card('Job description / source',textblock(j.jd)+(safeUrl(j.url)?'<a class="link-button" target="_blank" rel="noopener noreferrer" href="'+e(j.url)+'">Open source listing</a>':''))+sectionArray('Company research',r.company)+card('Role review',list([rv.headline,rv.warning,rv.strength,rv.gap,rv.next].filter(Boolean)))+card('Sources',(r.sources||[]).filter(x=>Array.isArray(x)&&safeUrl(x[1])).map(x=>'<p><a class="link-button" target="_blank" rel="noopener noreferrer" href="'+e(x[1])+'">'+e(x[0])+'</a></p>').join('')||'<p class="empty">No additional sources.</p>');
  if(activeTab==='Employer & Interview')html+=sectionArray('Employer perspective',r.employer)+card('Interview questions',(r.questions||[]).map(x=>'<div class="evidence"><h3>'+e(x[0])+'</h3><p>'+e(x[1])+'</p></div>').join('')||'<p class="empty">Add role research or use the analysis prompt.</p>')+sectionArray('Questions for the recruiter',r.hr);
  if(activeTab==='Tailored CV')html+=sectionArray('CV tailoring guidance',r.cv)+card('Relevant verified evidence',list(a.rows.filter(x=>x.evidence).map(x=>x.name+': '+x.evidence)))+card('Next steps',list(['Avoid invented job titles, metrics or experience.','Use the opportunity analysis prompt with your current résumé.']));
  if(activeTab==='Growth')html+=sectionArray('Career value and learning plan',r.growth)+card('Learning priorities',list(a.rows.filter(x=>!x.evidence||x.level<3).map(x=>x.name+': '+x.learn)));
  if(activeTab==='Business Ecosystem')html+=sectionArray('Industry and customer relationships',r.chain)+card('Stakeholders',list(['Upstream: '+(j.upstream||'Unknown'),'Cross-functional: '+(j.peers||'Unknown'),'Downstream: '+(j.downstream||'Unknown')]));
  if(activeTab==='Notes & History')html+=card('Personal notes','<textarea class="notes-area" id="jobNotes">'+e(j.notes)+'</textarea>'+btn('Save notes','saveNotes','primary'))+card('Contact and follow-up',list([j.contacts||'Contact not recorded','Next follow-up: '+(j.follow||'Not scheduled'),'Compensation: '+(j.salary||'Unknown')]))+card('Application history',list((j.history||[]).map(x=>x.date+' · '+x.status+' · '+x.note)))+card('Interview preparation',['Verify JD and role scope','Research company and business model','Tailor CV and evidence','Prepare STAR examples','Prepare questions for recruiter','Record interview feedback'].map((t,i)=>'<label class="task-check"><input type="checkbox" data-check="'+i+'" '+((j.checks||[]).includes(i)?'checked':'')+'>'+e(t)+'</label>').join(''));
 }
 $('#app').innerHTML=html;
}
function editor(id=null){
 editId=id;let j=id?job(id):{...DEFAULTS,date:today()};if(!j)return;
 $('#formTitle').textContent=id?'Edit opportunity':'New opportunity';
 $('#formContent').innerHTML='<div class="form-section">Job information</div>'+field('company',j.company)+field('title',j.title)+select('type',j.type,TYPES)+select('level',j.level,LEVEL)+field('location',j.location)+field('industry',j.industry)+select('party',j.party,['Unknown','In-house / Brand','Agency','Platform / Service provider','Channel / Distributor','Other'])+select('work',j.work,['Unknown','Full-time','Part-time','Internship','Contract','Freelance','Remote'])+select('status',j.status,STATUS)+select('priority',j.priority,['Not assessed','High','Medium','Low'])+dateField('date',j.date)+dateField('follow',j.follow)+field('salary',j.salary)+field('url',j.url)+'<div class="form-section">Role, business and notes</div>'+field('jd',j.jd,true)+field('contacts',j.contacts,true)+field('upstream',j.upstream,true)+field('peers',j.peers,true)+field('downstream',j.downstream,true)+field('notes',j.notes,true)+'<label class="field full">Status update note<input name="historyNote"></label>';
 $('#editor').showModal()
}
function go(v){view=v;render()}
function prompt(j){return 'Analyse this career opportunity based only on the facts and evidence supplied. Distinguish facts, inference and unknowns; do not invent qualifications or hiring probabilities. Assess transferable strengths and gaps, company products and industry chain, employer concerns, interview questions, tailored CV, a short recruiter greeting, and learning/career tradeoffs.\n\nOpportunity:\n'+JSON.stringify(j,null,2)+'\n\nProfile:\n'+JSON.stringify(state.profile,null,2)}
async function action(a){
 const [cmd,id]=a.split(':');if(cmd==='add')editor();else if(cmd==='edit')editor(id);else if(cmd==='open'){activeId=id;activeTab='Overview';go('detail')}
 else if(cmd==='delete'){if(confirm('Delete this archived opportunity and its local history?')){state.jobs=state.jobs.filter(j=>j.id!==id);compareIds.delete(id);save();go('jobs')}}
 else if(cmd==='prompt'){try{await navigator.clipboard.writeText(prompt(job(id)));toast('Analysis prompt copied')}catch{toast('Clipboard unavailable')}}
 else if(cmd==='saveNotes'){job(activeId).notes=$('#jobNotes').value;save();toast('Notes saved')}
 else if(cmd==='saveGrowth'){state.notes.growth=$('#growthNotes').value;save();toast('Journal saved')}
 else if(cmd==='saveProfile'){for(let k of ['headline','goal','locations','industries','preferences'])state.profile[k]=$('#p-'+k).value;for(let [id] of dims)state.profile.skills[id]={level:Number($('#l-'+id).value),evidence:$('#e-'+id).value};save();toast('Profile saved')}
 else if(cmd==='clearFilters'){filter='';statusFilter='';typeFilter='';render()}
 else go(cmd)
}
$('#jobForm').onsubmit=ev=>{ev.preventDefault();const f=Object.fromEntries(new FormData(ev.target));if(!f.company.trim()||!f.title.trim()){toast('Company and job title are required.');return}let prior=editId?job(editId):null,note=f.historyNote;delete f.historyNote;const j={...DEFAULTS,...prior,...f,id:prior?.id||'job-'+crypto.randomUUID()};j.history=[...(prior?.history||[])];if(!prior||prior.status!==j.status||note)j.history.push({date:today(),status:j.status,note:note||(!prior?'Opportunity added':'Status updated')});if(prior)state.jobs=state.jobs.map(x=>x.id===j.id?j:x);else state.jobs.unshift(j);save();$('#editor').close();activeId=j.id;activeTab='Overview';go('detail')};
$('#addJob').onclick=()=>editor();$('#quickImport').onclick=()=>editor();$('#closeEditor').onclick=()=>$('#editor').close();$('#cancelEditor').onclick=()=>$('#editor').close();$('#mobileMenu').onclick=()=>$('.sidebar').classList.toggle('open');
$('#nav').onclick=ev=>{let b=ev.target.closest('[data-view]');if(b){go(b.dataset.view);$('.sidebar').classList.remove('open')}};
$('#app').onclick=ev=>{let b=ev.target.closest('[data-act]');if(b){void action(b.dataset.act);return}b=ev.target.closest('[data-open]');if(b){void action('open:'+b.dataset.open);return}b=ev.target.closest('[data-tab]');if(b){activeTab=b.dataset.tab;render()}};
$('#app').onchange=ev=>{let t=ev.target;if(t.id==='statusFilter'){statusFilter=t.value;render()}if(t.id==='typeFilter'){typeFilter=t.value;render()}if(t.dataset.compare){if(t.checked)compareIds.add(t.dataset.compare);else compareIds.delete(t.dataset.compare);render()}if(t.dataset.check!==undefined){let j=job(activeId),k=Number(t.dataset.check);j.checks=t.checked?[...new Set([...(j.checks||[]),k])]:(j.checks||[]).filter(x=>x!==k);save()}};
$('#app').oninput=ev=>{if(ev.target.id==='search'){filter=ev.target.value;const pos=ev.target.selectionStart;render();const input=$('#search');input.focus();input.setSelectionRange(pos,pos)}};
$('#export').onclick=()=>{let url=URL.createObjectURL(new Blob([JSON.stringify({version:1,...state},null,2)],{type:'application/json'}));let a=document.createElement('a');a.href=url;a.download='career-archive-backup-'+today()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
$('#import').onclick=()=>$('#importFile').click();$('#importFile').onchange=async ev=>{try{let f=ev.target.files[0];if(!f)return;let v=JSON.parse(await f.text());if(!Array.isArray(v.jobs)||!v.profile||v.jobs.some(j=>typeof j.id!=='string'||typeof j.title!=='string'||typeof j.company!=='string')||new Set(v.jobs.map(j=>j.id)).size!==v.jobs.length)throw Error('Invalid backup');if(!confirm('Replace current archive with this backup? Export your existing data first.'))return;try{localStorage.setItem(STORAGE+'-before-import-'+Date.now(),JSON.stringify(state))}catch{toast('Unable to preserve backup; export first');return}state={...v,jobs:v.jobs.map(j=>({...DEFAULTS,...j})),profile:{...initialProfile,...v.profile,skills:{...initialProfile.skills,...v.profile.skills}},notes:v.notes||{},tasks:v.tasks||{}};save();go('dashboard')}catch{toast('Invalid backup file')}finally{ev.target.value=''}};
render();
setInterval(async()=>{if(saving||queued||syncBlocked||cloudRev===null)return;try{let r=await fetchDeadline('/api/state',{cache:'no-store'});if(r.ok&&(await r.json()).revision!==cloudRev)syncStatus('Cloud has newer records · Refresh from cloud')}catch{}},30000);
})().catch(err=>{console.error(err);const el=document.querySelector('#syncState');if(el)el.textContent='Startup failed. Refresh to retry; existing data is retained.';const app=document.querySelector('#app');if(app)app.textContent='Unable to load the archive. Please refresh.'});
