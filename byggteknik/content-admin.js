'use strict';
(()=>{
const panel=byId('cms-panel'),select=byId('cms-section'),fields=byId('cms-fields'),saveBtn=byId('cms-save'),resetBtn=byId('cms-reset'),notice=byId('cms-message'),app=byId('admin-app');
let source=null,values={},active=null,changed=false,working=false;
const demoKey='bt-demo-content-v1';
function status(s,error=false){notice.textContent=s;notice.classList.toggle('error',error)}
function show(showing){panel.hidden=!showing;for(const child of app.children)if(child!==panel)child.hidden=showing||(child.id==='mode-notice'&&!demo);menu.open=false;byId('menu-news').classList.toggle('menu-current',!showing);byId('menu-content').classList.toggle('menu-current',showing)}
function canLeave(){return !working&&(!changed||confirm('Lämna osparade ändringar?'))}
function display(id){active=id;select.value=id;fields.replaceChildren();BTContent.schema[id][1].forEach((f,i)=>{const label=el('label','field',f[0]);const base=BTContent.get(source,f),isLong=base.length>75||f[2]==='address'||f[2]==='service:detail';const input=document.createElement(isLong?'textarea':'input');if(isLong)input.rows=4;input.maxLength=3000;input.value=values[id]?.[String(i)]??base;input.dataset.index=String(i);input.addEventListener('input',()=>{changed=true;saveBtn.disabled=false});label.append(input);fields.append(label)});changed=false;saveBtn.disabled=true;resetBtn.disabled=false;status('')}
for(const [id,g] of Object.entries(BTContent.schema)){const o=el('option','',g[0]);o.value=id;select.append(o)}
async function open(){if(working||!allowSwitch())return;reset();show(true);working=true;select.disabled=true;saveBtn.disabled=true;resetBtn.disabled=true;status('Läser hemsidans innehåll …');try{const r=await fetch('./index.html',{cache:'no-store'});if(!r.ok)throw Error('Kunde inte läsa startsidan.');source=new DOMParser().parseFromString(await r.text(),'text/html');values=demo?JSON.parse(localStorage.getItem(demoKey)||'{}'):Object.fromEntries((await BTCloud.content()).map(x=>[x.section,x.fields]));display(active||'hero')}catch(e){status(e.message,true)}finally{working=false;select.disabled=!source}}
byId('menu-content').onclick=open;
function back(){if(!canLeave())return;changed=false;show(false);showView('edit')}
byId('cms-back').onclick=back;
byId('menu-news').onclick=()=>panel.hidden?(menu.open=false,showView('edit')):back();
select.onchange=()=>{if(canLeave())display(select.value);else select.value=active};
resetBtn.onclick=()=>{if(working||!confirm('Återställ originaltexterna för detta avsnitt? Spara för att publicera.'))return;for(const input of fields.querySelectorAll('input,textarea'))input.value=BTContent.get(source,BTContent.schema[active][1][Number(input.dataset.index)]);changed=true;saveBtn.disabled=false};
saveBtn.onclick=async()=>{if(working||!changed)return;const data={};for(const input of fields.querySelectorAll('input,textarea')){const i=Number(input.dataset.index),f=BTContent.schema[active][1][i],v=input.value.trim();if(!BTContent.valid(f,v)){status('Kontrollera '+f[0]+'.',true);input.focus();return}if(v!==BTContent.get(source,f))data[i]=v}
 working=true;select.disabled=true;resetBtn.disabled=true;saveBtn.disabled=true;for(const input of fields.querySelectorAll('input,textarea'))input.disabled=true;
 try{if(demo){values[active]=data;localStorage.setItem(demoKey,JSON.stringify(values))}else{const row=await BTCloud.saveContent(active,data);values[active]=row.fields}changed=false;status(demo?'Sparat endast i testläget.':'Sparat på hemsidan.')}catch(e){status('Kunde inte spara: '+e.message,true)}finally{working=false;select.disabled=false;resetBtn.disabled=false;saveBtn.disabled=!changed;for(const input of fields.querySelectorAll('input,textarea'))input.disabled=false}};
window.addEventListener('beforeunload',e=>{if(changed){e.preventDefault();e.returnValue=''}});
})();
