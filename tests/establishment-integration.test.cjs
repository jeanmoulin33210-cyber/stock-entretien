const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const {entries,isSchoolEmail}=require('../js/44-establishment-integration.js');
const {resolveTarget}=require('../js/43-school-phone-bridge.js');
const products=[{name:'Carottes'}];
const state=(id,name,extra={})=>({config:{_preparedId:id,lotName:name,products,...extra},testers:{}});
const school=(s,st)=>({school:s,label:'Établissement '+s,enabled:true,payload:{jm_test_culinaire_prepared_v97:JSON.stringify([{id:st.config._preparedId,state:st}]),jm_test_culinaire_param_v2:JSON.stringify(st),jm_test_culinaire_sample_lot_history_v178:JSON.stringify([{id:'sample',lotName:st.config.lotName,products}])}});
test('general chooser keeps equal lot names separate by establishment, without duplicate sample choices',()=>{
 const rows=[school('S1',state('one','Lot 12')),school('S2',state('two','Lot 12'))];
 const list=entries(rows,'prepare');assert.equal(list.length,2);assert.deepEqual(list.map(r=>r.school),['S1','S2']);assert.deepEqual(list.map(r=>r.id),['one','two']);
 assert.equal(list[0].label,'Établissement S1');
 assert.equal(entries([{...rows[0],enabled:false}],'prepare').length,0);
});
test('closed and archived jurys stay out of preparation but remain in results',()=>{
 const row=school('S1',state('closed','Lot terminé',{juryClose:{closedAt:'2026-10-30'}}));
 assert.equal(entries([row],'prepare').length,0);assert.equal(entries([row],'results')[0].status,'Jury terminé');
 row.payload.jm_test_culinaire_archives_v1=JSON.stringify([{id:'archive',state:state('archive','Lot archivé',{_archive:{archivedAt:'2026-10-30',finalLocked:true}})}]);
 assert.equal(entries([row],'results').find(r=>r.kind==='archive').status,'Archivé');
});
test('empty schools do not generate fictitious lot entries',()=>{
 assert.deepEqual(entries([{school:'S1',label:'S1',enabled:true,payload:{}}],'prepare'),[]);
});
test('opening a school jury selects only the requested record and fails if it was removed',()=>{
 const p=[{id:'p1',state:state('p1','Lot 1')}],h=[{id:'h1'}],a=[{id:'a1'}];
 assert.equal(resolveTarget({id:'p1',kind:'prepared'},p,h,a),p[0]);
 assert.equal(resolveTarget({id:'h1',kind:'sampleLot'},p,h,a),h[0]);
 assert.equal(resolveTarget({id:'a1',kind:'archive'},p,h,a),a[0]);
 assert.throws(()=>resolveTarget({id:'another-school',kind:'prepared'},p,h,a),/retiré/);
 assert.equal(resolveTarget({view:'home'},p,h,a),null);
});
test('school account recognition is limited to the configured trial addresses',()=>{
 assert.ok(isSchoolEmail('jury-test1@mailo.com'));assert.ok(isSchoolEmail('JURY-TEST12@MAILO.COM'));
 for(let n=1;n<=30;n++)assert.ok(isSchoolEmail('jury-test'+n+'@mailo.com'));
 for(const email of ['jury-test0@mailo.com','jury-test01@mailo.com','jury-test31@mailo.com','jury-test41@mailo.com','jury-test21@example.com'])assert.equal(isSchoolEmail(email),false);assert.equal(isSchoolEmail('jeanmoulin33210@gmail.com'),false);
});
test('normal result controls initialize when the retired report-note button is absent',()=>{
 const line=fs.readFileSync(path.join(__dirname,'../js/05-application-principale.js'),'utf8').split('\n').find(l=>l.startsWith("$('#simpleResultsPdfBtn').onclick"));
 const nodes=new Map();const ctx={$:id=>{if(id==='#saveReportNoteBtn')return null;if(!nodes.has(id))nodes.set(id,{});return nodes.get(id)}};
 for(const match of line.matchAll(/\.(?:onclick|oninput|onchange)=(\w+);/g))ctx[match[1]]=()=>{};
 vm.runInNewContext(line,ctx);assert.equal(typeof nodes.get('#csvBtn').onclick,'function');assert.equal(typeof nodes.get('#closureBtn').onclick,'function');
});

test('school saved snapshots are sent during continuous storage updates and retried',()=>{
 const timers=new Map(),intervals=[],sent=[],listeners={};let next=0;
 const parent={postMessage:m=>sent.push(m)},root={parent,__JURY_DEMO_BOOT:{school:'S1',nonce:'test',origin:'https://jury.test',payload:{}}};
 const document={hidden:false,addEventListener:(name,fn)=>{listeners[name]=fn;},createElement:()=>({}),head:{appendChild(){}},body:{prepend(){}},getElementById:()=>null};
 const ctx={window:root,document,navigator:{},setTimeout:fn=>{timers.set(++next,fn);return next},clearTimeout:id=>timers.delete(id),setInterval:fn=>intervals.push(fn)};
 root.addEventListener=()=>{};vm.createContext(ctx);
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../js/00-school-trial-sandbox.js'),'utf8'),ctx);
 root.localStorage.setItem('jm_test_culinaire_prepared_v97','[]');
 const first=[...timers.keys()][0];
 for(let i=0;i<20;i++)root.localStorage.setItem('jm_test_culinaire_sample_lot_history_v178',JSON.stringify([{id:'lot'+i}]));
 assert.equal([...timers.keys()][0],first,'later saves must not defer the scheduled send');
 timers.get(first)();
 assert.equal(JSON.parse(sent.at(-1).payload.jm_test_culinaire_sample_lot_history_v178)[0].id,'lot19');
 listeners.DOMContentLoaded();const before=sent.length;intervals.at(-1)();assert.equal(sent.length,before+1);
});

test('administrator launch chooser includes prepared school jurys, excluding samples, closed jurys and archives',()=>{
 const row=school('S1',state('ready','Lot 13'));
 const sampleOnly={school:'S2',label:'Établissement S2',enabled:true,payload:{jm_test_culinaire_sample_lot_history_v178:JSON.stringify([{id:'sample',lotName:'Lot non préparé',products}])}};
 const closed=school('S3',state('done','Lot terminé',{juryClose:{closedAt:'2026-10-31'}}));
 const list=entries([row,sampleOnly,closed],'launch');
 assert.equal(list.length,1);assert.equal(list[0].id,'ready');assert.equal(list[0].school,'S1');
});
test('opening a school jury from administrator launch goes to launch rather than preparation',async()=>{
 const st=state('ready','Lot 13'),calls=[];
 const root={__JURY_DEMO_BOOT:{school:'S1',nonce:'nonce',target:{id:'ready',kind:'prepared',view:'launch'}},__JURY_SCHOOL_TRIAL_ACTIVE:true,parent:{JurySchoolTrialV452:{clientForSchool:()=>({})}}};
 const ctx={window:root,state:st,draftConfig:null,currentTester:1,currentProduct:'',currentSample:'',adminProduct:'',STORAGE_KEY:'state',
  loadPreparedJurys:()=>[{id:'ready',state:st}],loadSampleLotHistory:()=>[],loadArchives:()=>[],deepClone:x=>JSON.parse(JSON.stringify(x)),
  localStorage:{setItem(){}},phoneSharePrepared:()=>false,currentJuryShareSessionId:()=>'',renderLaunchView:()=>calls.push('launch'),openConfig:()=>calls.push('prepare'),renderJuryView:()=>calls.push('running'),
  ownerWorkspaceBusyV352:false,automaticOwnerWorkspaceV352:()=>{},cloudCfg:{},DEFAULT_SUPABASE_URL:'https://project.test',DEFAULT_SUPABASE_KEY:'public',setCloudStatus:()=>{},
  document:{getElementById:()=>null}};
 vm.createContext(ctx);vm.runInContext(fs.readFileSync(path.join(__dirname,'../js/43-school-phone-bridge.js'),'utf8'),ctx);
 await root.JuryAccountV385.restore();assert.deepEqual(calls,['launch']);
});

test('admin reception includes closed school jurys, excludes archived and completed receptions',()=>{
 const row=school('S1',state('closed','Lot 13',{juryClose:{closedAt:'today'}}));
 assert.equal(entries([row],'reception',()=>({key:'pending'})).length,1);
 assert.equal(entries([row],'reception',()=>({key:'done'})).length,0);
 assert.equal(entries([row],'receptionHistory').length,0);
 const st=state('closed','Lot 13',{juryClose:{closedAt:'today'},receptions:[{validatedAt:'today'}]});
 const received=school('S1',st);assert.equal(entries([received],'receptionHistory').length,1);
 const archived=school('S1',state('closed','Lot 13',{_archive:{archivedAt:'today'}}));
 assert.equal(entries([archived],'reception').length,0);
});
test('administrator receipt target opens reception without connecting the tasting phones',async()=>{
 const st=state('ready','Lot 13'),calls=[];
 const root={__JURY_DEMO_BOOT:{school:'S1',nonce:'nonce',target:{id:'ready',kind:'prepared',view:'reception'}},__JURY_SCHOOL_TRIAL_ACTIVE:true,parent:{JurySchoolTrialV452:{clientForSchool:()=>({})}}};
 const ctx={window:root,state:st,draftConfig:null,currentTester:1,currentProduct:'',currentSample:'',adminProduct:'',STORAGE_KEY:'state',
  loadPreparedJurys:()=>[{id:'ready',state:st}],loadSampleLotHistory:()=>[],loadArchives:()=>[],deepClone:x=>JSON.parse(JSON.stringify(x)),
  localStorage:{setItem(){}},phoneSharePrepared:()=>true,currentJuryShareSessionId:()=>'jury-session',ensurePreparedShareConnected:()=>{throw Error('Must not connect tasting for reception')},openReceptionView:index=>calls.push('reception:'+index),renderLaunchView:()=>calls.push('launch'),openConfig:()=>calls.push('prepare'),renderJuryView:()=>calls.push('running'),
  ownerWorkspaceBusyV352:false,automaticOwnerWorkspaceV352:()=>{},cloudCfg:{},DEFAULT_SUPABASE_URL:'https://project.test',DEFAULT_SUPABASE_KEY:'public',setCloudStatus:()=>{},
  document:{getElementById:()=>null}};
 vm.createContext(ctx);vm.runInContext(fs.readFileSync(path.join(__dirname,'../js/43-school-phone-bridge.js'),'utf8'),ctx);
 await root.JuryAccountV385.restore();assert.deepEqual(calls,['reception:-1']);
});
