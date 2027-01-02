'use strict';
(()=>{const section=document.getElementById('nyheter'),list=document.getElementById('home-news-list'),status=document.getElementById('home-news-status'),archive=document.getElementById('home-news-archive'),actions=document.getElementById('home-news-actions');
let generation=0,signature=null,first=true;
async function render(settings){
 const id=++generation;section.hidden=!settings.news_enabled;if(!settings.news_enabled)return;
 if(BTPublic.demo){document.getElementById('home-news-demo').hidden=false;archive.href='nyheter.html?demo=1';}
 if(first&&location.hash==='#nyheter')section.scrollIntoView({block:'start',behavior:'instant'});first=false;
 try{
 const posts=BTPublic.demo?(await listPosts()).filter(p=>p.status==='published').sort((a,b)=>String(b.publishedAt||b.updatedAt).localeCompare(String(a.publishedAt||a.updatedAt))).slice(0,3):await BTCloud.list(true,3);
 if(id!==generation)return;
 const next=JSON.stringify(posts.map(p=>[p.id,p.updatedAt,p.publishedAt,p.title,p.body,p.photos?.length]));
 if(next!==signature){const cards=posts.map(p=>postCard(p));list.replaceChildren(...cards);signature=next;}
 status.hidden=posts.length>0;if(!posts.length)status.textContent='Här delar vi snart bilder från våra byggprojekt.';actions.hidden=!posts.length;
 }catch{if(id!==generation)return;if(signature===null){status.textContent='Nyheterna kunde inte laddas just nu.';status.hidden=false;}actions.hidden=false;}
}
document.addEventListener('bt:settings',e=>render(e.detail));BTPublic.ready.then(s=>{if(!generation)render(s)});
})();
