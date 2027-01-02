'use strict';
(()=>{const local=Number(document.querySelector('meta[name="byggteknik-version"]')?.content);if(!local)return;
let busy=false;const admin=document.body.classList.contains('admin-page');
async function check(){if(busy||document.hidden||!navigator.onLine)return;busy=true;try{
const u=new URL('version.json',location.href);u.searchParams.set('_',Date.now());
const r=await fetch(u,{cache:'no-store'});if(!r.ok)return;const {version}=await r.json();if(!Number.isInteger(version)||version<=local)return;
const next=new URL(location.href);next.searchParams.set('v',version);next.searchParams.set('_bt',Date.now());
const page=await fetch(next,{cache:'no-store'});if(!page.ok)return;const doc=new DOMParser().parseFromString(await page.text(),'text/html');if(Number(doc.querySelector('meta[name="byggteknik-version"]')?.content)<version||!doc.querySelector('meta[name="byggteknik-version"]'))return;
if(admin){if(document.getElementById('bt-update'))return;const b=document.createElement('button');b.id='bt-update';b.type='button';b.textContent='Ny version finns – uppdatera när du sparat';b.style.cssText='position:fixed;bottom:16px;left:12px;right:12px;z-index:9999;padding:12px;background:#ff7900;color:#24252a;border:0;border-radius:8px;font-weight:bold';b.onclick=()=>location.replace(next.href);document.body.append(b);return;}
if(document.querySelector('#offert :focus,dialog[open]'))return;
const form=document.getElementById('offert');if(form&&Array.from(form.querySelectorAll('input,textarea,select')).some(e=>e.tagName==='SELECT'?e.selectedIndex!==0:e.type==='checkbox'||e.type==='radio'?e.checked!==e.defaultChecked:e.value!==e.defaultValue))return;
location.replace(next.href);
}catch{}finally{busy=false}}
setInterval(check,30000);document.addEventListener('visibilitychange',check);window.addEventListener('focus',check);window.addEventListener('pageshow',check);window.addEventListener('online',check);check();
})();