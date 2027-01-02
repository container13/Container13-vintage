'use strict';
(()=>{
const panel=byId('cms-panel'),fields=byId('cms-fields'),saveBtn=byId('cms-save'),resetBtn=byId('cms-reset'),notice=byId('cms-message'),app=byId('admin-app'),check=byId('cms-show'),title=byId('cms-title'),visibility=byId('cms-visibility'),viewLink=byId('cms-view');
const labels={"hero":"Startsida","proof":"Trygghet & behörigheter","intro":"Presentation & VD-ord","services":"Tjänster","projects":"Referensprojekt","about":"Om oss","process":"Totalentreprenad","news":"Nyheter","rot":"ROT-avdrag","quote":"Offert & bokning","contact":"Kontaktuppgifter","support":"Barncancerfonden","footer":"Sidfot"},anchors={intro:'introduktion',services:'tjanster',projects:'projekt',about:'om',contact:'kontakt',news:'nyheter'};
const menuButtons=Array.from(menu.querySelectorAll('button[data-section]'));
let source=null,values={},active=null,changed=false,working=false;
const demoKey='bt-demo-content-v1';
function status(s,error=false){notice.textContent=s;notice.classList.toggle('error',error)}
function markHidden(id,hidden){const b=menuButtons.find(x=>x.dataset.section===id);if(b)b.querySelector('.menu-state').hidden=!hidden}
function updateMenu(){for(const id of Object.keys(labels))if(id!=='news')markHidden(id,values[id]?._visible===false)}
function highlight(id){for(const b of menuButtons){const selected=b.dataset.section===id;b.classList.toggle('menu-current',selected);if(selected)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')}}
function show(showing,id='news'){
 panel.hidden=!showing;
 for(const child of app.children)if(child!==panel)child.hidden=showing||(child.id==='mode-notice'&&!demo);
 menu.open=false;highlight(id);
 if(showing){title.textContent=id==='news'?'Nyheter – texter':labels[id];byId('cms-demo-note').hidden=!demo;viewLink.href='./?'+(demo?'demo=1&':'')+'v=27'+(anchors[id]?'#'+anchors[id]:'');}
 window.scrollTo({top:0,behavior:'instant'})
}
function canLeave(){
 if(working||busy||settingsBusy)return false;
 if(!panel.hidden)return !changed||confirm('Lämna osparade ändringar?');
 if(!allowSwitch())return false;
 if(currentSettings&&(enabled.checked!==currentSettings.news_enabled||floating.checked!==currentSettings.news_floating)){
  if(!confirm('Lämna osparade nyhetsinställningar?'))return false;
  displaySettings(currentSettings);
 }
 return true
}
function discardLocal(){changed=false;if(panel.hidden)reset()}
function dirtyField(){changed=true;saveBtn.disabled=false}
function display(id){
 active=id;fields.replaceChildren();
 visibility.hidden=id==='news';check.checked=values[id]?._visible!==false;check.disabled=id==='news';
 for(const [i,f] of BTContent.schema[id][1].entries()){
  const label=el('label','field',f[0]);const base=BTContent.get(source,f),isLong=base.length>75||f[2]==='address'||f[2]==='service:detail';const input=document.createElement(isLong?'textarea':'input');if(isLong)input.rows=4;
  input.maxLength=3000;input.value=values[id]?.[String(i)]??base;input.dataset.index=String(i);input.addEventListener('input',dirtyField);label.append(input);fields.append(label);
 }
 changed=false;saveBtn.disabled=true;resetBtn.disabled=false;updateMenu();status('')
}
async function loadRows(){
 const result=demo?JSON.parse(localStorage.getItem(demoKey)||'{}'):Object.fromEntries((await BTCloud.content()).map(x=>[x.section,x.fields]));
 if(!result||typeof result!=='object')throw Error('Ogiltigt innehåll');
 values=result;updateMenu()
}
async function open(id){
 if(!canLeave())return;discardLocal();show(true,id);active=id;
 working=true;check.disabled=true;saveBtn.disabled=true;resetBtn.disabled=true;fields.replaceChildren();status('Läser avsnittet …');
 try{
  if(!source){const r=await fetch('./index.html',{cache:'no-store'});if(!r.ok)throw Error('Kunde inte läsa startsidan.');source=new DOMParser().parseFromString(await r.text(),'text/html')}
  await loadRows();display(id)
 }catch(e){visibility.hidden=true;status('Kunde inte läsa innehållet: '+e.message,true)}
 finally{working=false}
}
function back(){
 if(!canLeave())return;
 if(!panel.hidden){changed=false;active=null;show(false);showView('edit')}
 else {menu.open=false;showView('edit')}
}
for(const button of menuButtons)button.onclick=()=>button.dataset.section==='news'?back():open(button.dataset.section);
byId('news-copy').onclick=()=>open('news');
check.onchange=dirtyField;
resetBtn.onclick=()=>{if(working||!confirm('Återställ originaltexterna för detta avsnitt? Synligheten påverkas inte. Spara sedan.'))return;for(const input of fields.querySelectorAll('input,textarea'))input.value=BTContent.get(source,BTContent.schema[active][1][Number(input.dataset.index)]);dirtyField()};
saveBtn.onclick=async()=>{
 if(working||!changed||!active)return;
 const data={};if(active!=='news')data._visible=check.checked;
 for(const input of fields.querySelectorAll('input,textarea')){
  const i=Number(input.dataset.index),f=BTContent.schema[active][1][i],v=input.value.trim();
  if(!BTContent.valid(f,v)){status('Kontrollera '+f[0]+'.',true);input.focus();return}
  if(v!==BTContent.get(source,f))data[i]=v
 }
 working=true;check.disabled=true;resetBtn.disabled=true;saveBtn.disabled=true;for(const input of fields.querySelectorAll('input,textarea'))input.disabled=true;
 try{
  if(demo){const latest=JSON.parse(localStorage.getItem(demoKey)||'{}');latest[active]=data;localStorage.setItem(demoKey,JSON.stringify(latest));values=latest}
  else {const row=await BTCloud.saveContent(active,data);values[active]=row.fields}
  changed=false;updateMenu();
  status(demo?'Sparat endast i testläget.':active==='news'?'Sparat på hemsidan.':check.checked?'Sparat · avsnittet visas på hemsidan.':'Sparat · avsnittet är dolt på hemsidan.')
 }catch(e){status('Kunde inte spara: '+e.message,true)}
 finally{working=false;check.disabled=active==='news';resetBtn.disabled=false;saveBtn.disabled=!changed;for(const input of fields.querySelectorAll('input,textarea'))input.disabled=false}
};
function initMenu(){if(!app.hidden)loadRows().catch(()=>{})}
document.addEventListener('bt:admin-open',initMenu);
document.addEventListener('bt:admin-news-settings',e=>markHidden('news',e.detail.news_enabled===false));
if(!app.hidden){initMenu();if(currentSettings)markHidden('news',currentSettings.news_enabled===false)}
window.addEventListener('beforeunload',e=>{if(changed){e.preventDefault();e.returnValue=''}});
})();
