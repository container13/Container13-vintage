'use strict';
(()=>{const section=document.getElementById('nyheter'),list=document.getElementById('home-news-list'),status=document.getElementById('home-news-status'),archive=document.getElementById('home-news-archive');
const showStatus=message=>{status.textContent=message;status.hidden=false};
BTPublic.ready.then(async settings=>{
  if(!settings.news_enabled)return;
  section.hidden=false;
  if(BTPublic.demo){document.getElementById('home-news-demo').hidden=false;archive.href='nyheter.html?demo=1';}
  if(location.hash==='#nyheter')section.scrollIntoView({block:'start',behavior:'instant'});
  try{
    const posts=BTPublic.demo?(await listPosts()).filter(p=>p.status==='published').sort((a,b)=>String(b.publishedAt||b.updatedAt).localeCompare(String(a.publishedAt||a.updatedAt))).slice(0,3):await BTCloud.list(true,3);
    if(!posts.length){showStatus('Här delar vi snart bilder från våra byggprojekt.');return;}
    posts.forEach(p=>list.append(postCard(p)));
    document.getElementById('home-news-actions').hidden=false;
  }catch{showStatus('Nyheterna kunde inte laddas just nu.');document.getElementById('home-news-actions').hidden=false;}
});
})();
