'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
// Small DOM fixture: render real projection functions and verify node identity.
class Element{
 constructor(){this.children=[];this.dataset={};this.attrs={};this.className='';this.textContent='';this.classList={toggle:(name,on)=>{const set=new Set(this.className.split(' ').filter(Boolean));on?set.add(name):set.delete(name);this.className=[...set].join(' ')}};}
 append(...nodes){this.children.push(...nodes)}appendChild(n){this.append(n);return n}replaceChildren(...n){this.children=n}
 get firstElementChild(){return this.children[0]}
 set innerHTML(v){assert.ok(v.includes('projection-leaf-status-v650'));this.children=[new Element(),new Element(),new Element(),new Element()];this.children[0].className='projection-tester-avatar-v608';this.children[1].tag='strong';this.children[2].className='projection-leaf-status-v650';this.children[3].className='projection-criteria-v650'}
 setAttribute(k,v){this.attrs[k]=v}
 querySelectorAll(q){const found=[];const match=n=>q==='[data-leaf-tester]'?!!n.dataset.leafTester:q.startsWith('[data-leaf-tester=')?String(n.dataset.leafTester)===q.match(/"(.*?)"/)[1]:q.startsWith('.')?n.className.split(' ').includes(q.slice(1)):n.tag===q;const walk=n=>n.children.forEach(c=>{if(match(c))found.push(c);walk(c)});walk(this);return found}
 querySelector(q){return this.querySelectorAll(q)[0]||null}
}
const grid=new Element(),thanks=new Element();
const state={config:{_juryInstanceId:'a',products:[{id:'p',name:'Produit',samples:[{id:'A'},{id:'B'}]}]},testers:{1:{name:'Marie',answers:{}}}};
const ctx={state,document:{createElement:()=>new Element()},$:s=>s==='#projectionTesterGrid'?grid:thanks,
 sampleKey:(p,s)=>p+'__'+s,juryQuestions:()=>['Aspect','Odeur','Texture','Équilibre','Goût'].map(title=>({title})),projectionTesterState:()=>({cls:state.testers[1].validatedAt?'done':'running',label:'En cours'})};
vm.createContext(ctx);const code=fs.readFileSync('js/05-application-principale.js','utf8');
vm.runInContext(code.slice(code.indexOf('function projectionCriterionProgressV650'),code.indexOf('function renderProjectionData(){')),ctx);
const render=()=>ctx.renderProjectionCriteriaV650({totalTesters:1,totalSamplesCount:2});render();
assert.equal(grid.querySelectorAll('.projection-criterion-v650').length,10);
const first=grid.querySelector('.projection-criterion-v650');assert.equal(grid.querySelectorAll('.answered').length,0);
state.testers[1].answers.p__A={choices:[0,null,3,null,null],remarks:['secret']};render();
assert.equal(grid.querySelectorAll('.answered').length,2,'Zero is a valid answer; unanswered criteria stay hidden');
render();assert.equal(grid.querySelector('.projection-criterion-v650'),first,'Refresh preserves nodes and animations');
assert.equal(first.attrs['aria-label'],'Aspect : renseigné');
state.testers[1].validatedAt='now';render();assert.ok(grid.querySelector('.leaf-validated'));
state.testers[1].answers={};state.testers[1].validatedAt=null;render();assert.equal(grid.querySelectorAll('.answered').length,0);assert.equal(grid.querySelector('.leaf-validated'),null);
state.config._juryInstanceId='b';render();assert.notEqual(grid.querySelector('.projection-criterion-v650'),first,'Different jury resets animation context');
assert.equal(thanks.children.length,1,'Final seal created only once');
console.log('PASS projection: partial answers, stable animation nodes, final validation, reset, jury isolation and accessible criteria');
