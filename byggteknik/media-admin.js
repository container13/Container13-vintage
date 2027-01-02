'use strict';
window.BTMediaAdmin=(()=>{
const box=byId('media-controls'),msg=byId('media-message');
let baseline=null,model=null,original=null,assetsMap=null,dirtyMedia=false,loading=false;const uploaded=new Map();
const keys=['hero','logo','intro','about'],names={hero:'Huvudbild',logo:'Logotyp',intro:'Presentation',about:'Om oss'};
const clone=x=>JSON.parse(JSON.stringify(x));
const say=(t,error=false)=>{msg.textContent=t;msg.classList.toggle('error',error)};
let save,reset;
function mark(){dirtyMedia=true;if(save)save.disabled=false}
function resolved(s){return s.startsWith('asset:')?assetsMap?.[s.slice(6)]||'':s}
function image(src,alt){const im=el('img','media-preview');im.alt=alt;im.src=resolved(src);im.loading='lazy';return im}
function button(label,fn,cls='secondary'){const b=el('button',cls,label);b.type='button';b.onclick=fn;return b}
function inputFile(label,fn,multiple=false){
 const l=el('label','media-upload secondary',label),input=document.createElement('input');input.type='file';input.accept='image/*';input.multiple=multiple;
 input.onchange=async()=>{if(loading)return;const fs=Array.from(input.files);input.value='';if(!fs.length)return;loading=true;setDisabled(true);say('Bearbetar bild …');try{await fn(fs);mark();render();say('Bilderna är inte publicerade förrän du sparar.')}catch(e){say(e.message,true)}finally{loading=false;setDisabled(false)}};l.append(input);return l
}
async function compress(file,logo=false){
 if(!file?.type.startsWith('image/')||file.size>30*1024*1024)throw Error('Välj en bild under 30 MB.');
 const url=URL.createObjectURL(file);
 try{const im=new Image();im.src=url;await im.decode();const max=logo?1000:1600,ratio=Math.min(1,max/Math.max(im.naturalWidth,im.naturalHeight));const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(im.naturalWidth*ratio));canvas.height=Math.max(1,Math.round(im.naturalHeight*ratio));const ctx=canvas.getContext('2d');if(!logo){ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height)}ctx.drawImage(im,0,0,canvas.width,canvas.height);const src=canvas.toDataURL(logo?'image/png':'image/jpeg',.84);if(src.length>5.5e6)throw Error('Bilden är för stor efter komprimering.');return src}finally{URL.revokeObjectURL(url)}
}
function setDisabled(on){for(const x of box.querySelectorAll('button,input,select')){if(on){x.dataset.wasDisabled=String(x.disabled);x.disabled=true}else if('wasDisabled'in x.dataset){x.disabled=x.dataset.wasDisabled==='true';delete x.dataset.wasDisabled}}}
function render(){
 box.replaceChildren();const group=el('div','media-feature-grid');
 for(const k of keys){const tile=el('div','media-tile');tile.append(el('strong','',names[k]),image(model[k],names[k]));const controls=el('div','media-tile-actions');
 controls.append(inputFile('Byt bild',async fs=>{model[k]=await compress(fs[0],k==='logo')}),button('Original',()=>{model[k]=original[k];mark();render()}));tile.append(controls);group.append(tile)}
 box.append(group);
 const caption=el('label','field','Bildtext på startsidan'),captionInput=document.createElement('input');captionInput.maxLength=120;captionInput.value=model.heroCaption;captionInput.oninput=()=>{model.heroCaption=captionInput.value;mark()};caption.append(captionInput);box.append(caption);
 const head=el('div','media-gallery-head');head.append(el('h2','','Referensbilder'),inputFile('+ Lägg till',async fs=>{if(model.pictures.length+fs.length>150)throw Error('Max 150 referensbilder.');const add=[];for(const file of fs)add.push({id:crypto.randomUUID(),title:file.name.replace(/\.[^.]+$/,'').replace(/[_-]/g,' ').slice(0,120)||'Referensbild',category:'Övrigt',src:await compress(file),original:null});model.pictures.unshift(...add)},true));box.append(head);
 for(const [i,p] of model.pictures.entries()){
  const row=el('div','media-gallery-row'),im=image(p.src,p.title),data=el('div','media-gallery-fields'),title=document.createElement('input');title.value=p.title;title.maxLength=120;title.setAttribute('aria-label','Bildtext '+(i+1));title.oninput=()=>{p.title=title.value;mark()};
  const category=document.createElement('select');category.setAttribute('aria-label','Kategori '+(i+1));for(const cat of BTMedia.types){const option=el('option','',cat);option.value=cat;category.append(option)}category.value=p.category;category.onchange=()=>{p.category=category.value;mark()};
  const controls=el('div','media-gallery-actions');
  const up=button('↑',()=>move(i,-1)),down=button('↓',()=>move(i,1));up.disabled=i===0;down.disabled=i===model.pictures.length-1;up.setAttribute('aria-label','Flytta bild upp');down.setAttribute('aria-label','Flytta bild ned');
  controls.append(up,down,button('Huvudbild',()=>{model.hero=p.src;model.heroCaption=p.title;mark();render()}),inputFile('Byt',async fs=>{p.src=await compress(fs[0]);p.original=null}),button('Ta bort',()=>{if(!confirm('Ta bort bilden från galleriet? Den försvinner när du sparar.'))return;model.pictures.splice(i,1);mark();render()}));
  data.append(title,category,controls);row.append(im,data);box.append(row)
 }
 const actions=el('div','actions media-save-actions');reset=button('Återställ original',()=>{if(!confirm('Återställ alla bildval och hela referensgalleriet till originalet? Spara sedan.'))return;model=clone(original);mark();render()});
 save=button('Spara ändringar',saveAll,'btn');save.disabled=!dirtyMedia;actions.append(reset,save);box.append(actions);
}
function move(i,d){const j=i+d;if(j<0||j>=model.pictures.length)return;[model.pictures[i],model.pictures[j]]=[model.pictures[j],model.pictures[i]];mark();render()}
async function saveAll(){
 if(loading||!dirtyMedia)return;loading=true;setDisabled(true);say('Sparar bilder …');
 try{
  let next=BTMedia.normalize(model,true);
  if(demo){const all=JSON.parse(localStorage.getItem('bt-demo-content-v1')||'{}');all.projects={...(all.projects||{}),_media:next};localStorage.setItem('bt-demo-content-v1',JSON.stringify(all));}
  else{
   const uploads=uploaded;
   async function convert(s){if(!s.startsWith('data:'))return s;if(!uploads.has(s)){say('Laddar upp bild …');uploads.set(s,await BTCloud.uploadMedia(s))}return uploads.get(s)}
   for(const k of keys)next[k]=await convert(next[k]);for(const p of next.pictures)p.src=await convert(p.src);
   next=BTMedia.normalize(next);await BTMedia.persist(next);
  }
  baseline=clone(next);model=clone(next);dirtyMedia=false;uploaded.clear();render();say(demo?'Sparat endast i testläget.':'Bilderna och bildtexterna är publicerade.');
 }catch(e){say('Kunde inte publicera: '+e.message+' Dina ändringar är kvar här.'+(/bucket|not found|storage/i.test(e.message)?' Bildlagringen behöver aktiveras av support.':''),true)}finally{loading=false;setDisabled(false);if(save)save.disabled=!dirtyMedia}
}
async function open(){
 if(loading)return;byId('media-view').href=demo?'./?demo=1&v=28':'./?v=28';box.hidden=true;loading=true;say('Läser bildhanteringen …');
 try{
  if(!assetsMap){const r=await fetch('./index.html',{cache:'no-store'});if(!r.ok)throw Error('Kunde inte läsa bildkällor.');const d=new DOMParser().parseFromString(await r.text(),'text/html');assetsMap=JSON.parse(d.getElementById('assets').textContent);assetsMap.logo=d.getElementById('brand-logo').getAttribute('src');assetsMap.facade=d.getElementById('hero-image').getAttribute('src')}
  original=await BTMedia.baseConfig();const rows=demo?Object.entries(JSON.parse(localStorage.getItem('bt-demo-content-v1')||'{}')).map(([section,fields])=>({section,fields})):await BTCloud.content();const existing=BTMedia.get(rows);baseline=existing?BTMedia.normalize(existing,demo):clone(original);model=clone(baseline);dirtyMedia=false;box.hidden=false;render();say('')
 }catch(e){say(e.message,true)}finally{loading=false}
}
function canLeave(){if(loading)return false;if(dirtyMedia&&!confirm('Lämna osparade bildändringar?'))return false;dirtyMedia=false;uploaded.clear();return true}
window.addEventListener('beforeunload',e=>{if(dirtyMedia){e.preventDefault();e.returnValue=''}});
return {open,canLeave};
})();
