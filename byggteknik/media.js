'use strict';
const BTMedia=(()=>{
const types=['Hus & tillbyggnad','Tak & fasad','Grund','Utemiljö','Renovering','Övrigt'];
const assetKeys=['facade','logo','frame','house'];
const cloudPattern=/^https:\/\/uhigxoptxrembqjxuuia\.supabase\.co\/storage\/v1\/object\/public\/bt-media\/site\/[a-f0-9-]{36}\.(jpg|png)$/i;
const originalPattern=/^https:\/\/www\.byggteknikhudik\.se\/wp-content\/uploads\/[\w%/.,_+()\-]+$/i;
const inlinePattern=/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const safe=(v,allowData=false)=>typeof v==='string'&&(assetKeys.some(k=>v==='asset:'+k)||originalPattern.test(v)||cloudPattern.test(v)||(allowData&&v.length<=6e6&&inlinePattern.test(v)));
function normalize(x,allowData=false){
 if(!x||x.version!==1||!Array.isArray(x.pictures)||x.pictures.length>150||!safe(x.hero,allowData)||!safe(x.logo,allowData))throw Error('Ogiltig bildkonfiguration.');
 const ids=new Set(),pictures=x.pictures.map(p=>{
  if(!p||typeof p.id!=='string'||p.id.length>100||ids.has(p.id)||!safe(p.src,allowData))throw Error('Ogiltig referensbild.');
  ids.add(p.id);return {id:p.id,title:String(p.title||'Referensbild').trim().slice(0,120),category:types.includes(p.category)?p.category:'Övrigt',src:p.src,original:typeof p.original==='string'&&originalPattern.test(p.original)?p.original:null};
 });
 const intro=x.intro||'asset:house',about=x.about||'asset:facade';
 if(!safe(intro,allowData)||!safe(about,allowData))throw Error('Ogiltig avsnittsbild.');
 return {version:1,hero:x.hero,heroCaption:String(x.heroCaption||'Ett av våra byggprojekt').slice(0,120),logo:x.logo,intro,about,pictures};
}
async function baseConfig(){const r=await fetch('bilder.json',{cache:'no-store'});if(!r.ok)throw Error('Kunde inte läsa befintliga bilder.');return normalize(await r.json(),true)}
const get=(rows)=>rows?.find(r=>r.section==='projects')?.fields?._media;
let signature=null;
async function apply(rows){
 if(!document.querySelector('.hero')||new URLSearchParams(location.search).get('admin')==='1')return;
 const demoMode=new URLSearchParams(location.search).get('demo')==='1',value=get(rows);if(!value)return;
 const next=normalize(value,demoMode),sig=JSON.stringify(next);if(signature===sig)return;
 if(typeof imageInit!=='undefined')await imageInit;
 if(typeof config==='undefined')return;
 config=next;renderPage();
 document.getElementById('intro-image').src=resolve(next.intro);
 document.getElementById('about-image').src=resolve(next.about);
 signature=sig;
}
const archiveLogos={};function applyLogos(rows){if(!document.body.classList.contains('news-site'))return;const x=get(rows);if(!x||!safe(x.logo))return;for(const id of ['brand-logo','footer-logo']){const el=document.getElementById(id);if(!el)continue;if(!(id in archiveLogos))archiveLogos[id]=el.getAttribute('src');el.src=x.logo.startsWith('asset:')?archiveLogos[id]:x.logo}}
async function persist(value){const latest=await BTCloud.content(),fields=latest.find(r=>r.section==='projects')?.fields||{},next={...fields,_media:value};if(new Blob([JSON.stringify(next)]).size>62000)throw Error('Bildlistan är för stor. Minska antalet bilder.');return BTCloud.saveContent('projects',next)}
return {types,safe,normalize,baseConfig,get,apply,applyLogos,persist,cloudPattern};
})();
