'use strict';
const BTCloud=(()=>{
const base='https://uhigxoptxrembqjxuuia.supabase.co',key='sb_publishable_FZpKlONid_iJ230rYdtYfw_pdvG4qdI';
let session=null, paths=new Map();
async function request(path,{method='GET',body,token=null,headers={}}={}){
 const h={apikey:key,...headers};if(token)h.Authorization='Bearer '+token;
 if(body!==undefined&&!(body instanceof Blob)){h['Content-Type']='application/json';body=JSON.stringify(body)}
 const r=await fetch(base+path,{method,headers:h,body,cache:'no-store',referrerPolicy:'no-referrer'});
 let data=null;try{data=await r.json()}catch{}
 if(!r.ok)throw Error(data?.msg||data?.message||data?.error_description||('Anslutningen misslyckades ('+r.status+').'));
 return data;
}
async function auth(path,body){return request('/auth/v1/'+path,{method:'POST',body})}
async function token(){if(!session)throw Error('Logga in igen.');if(session.expires_at&&Date.now()/1000>session.expires_at-45){if(!session.refresh_token)throw Error('Inloggningen har gått ut.');session=await auth('token?grant_type=refresh_token',{refresh_token:session.refresh_token})}return session.access_token}
async function role(){const t=await token();const rows=await request('/rest/v1/bt_members?select=role&limit=1',{token:t});if(!rows?.length)throw Error('Kontot saknar behörighet till Byggtekniks admin.');return rows[0].role}
async function login(email,password){session=await auth('token?grant_type=password',{email,password});try{return await role()}catch(e){session=null;throw e}}
async function setInvitation(fragment){session={access_token:fragment.get('access_token'),refresh_token:fragment.get('refresh_token'),expires_at:Math.floor(Date.now()/1000)+Number(fragment.get('expires_in')||3600)};if(!session.access_token)throw Error('Ogiltig inbjudan.');return role()}
async function setPassword(password){await request('/auth/v1/user',{method:'PUT',token:await token(),body:{password}});return role()}
async function logout(){const t=session?.access_token;session=null;paths.clear();if(t)try{await request('/auth/v1/logout',{method:'POST',token:t})}catch{}}
function pathUrl(p){return p.split('/').map(encodeURIComponent).join('/')}
async function signed(p,t){const data=await request('/storage/v1/object/sign/bt-news/'+pathUrl(p),{method:'POST',token:t,body:{expiresIn:3600}});const relative=data?.signedURL||data?.signedUrl;if(typeof relative!=='string'||!relative.startsWith('/object/sign/bt-news/'))throw Error('Ogiltig bildlänk.');const src=base+'/storage/v1'+relative;paths.set(src,p);return src}
async function list(publicOnly=false,limit=50){
 const t=publicOnly?null:await token();let q='/rest/v1/bt_news?select=id,title,body,photo_paths,status,updated_at,published_at'+(publicOnly?'&status=eq.published':'')+'&order='+ (publicOnly?'published_at':'updated_at')+'.desc&limit='+Math.max(1,Math.min(50,Math.trunc(Number(limit)||50)));
 const rows=await request(q,{token:t});
 return Promise.all(rows.map(async p=>({id:p.id,title:p.title,body:p.body,photos:(await Promise.all((p.photo_paths||[]).map(x=>signed(x,t).catch(()=>null)))).filter(Boolean),status:p.status,updatedAt:p.updated_at,publishedAt:p.published_at})));
}
async function save(p){
 const t=await token(),photo_paths=[];
 for(const src of p.photos||[]){if(paths.has(src)){photo_paths.push(paths.get(src));continue}
 if(!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(src))throw Error('Bilden har ett okänt format.');const bytes=Uint8Array.from(atob(src.split(',')[1]),c=>c.charCodeAt(0));if(bytes.length>2097152)throw Error('Bilden är för stor.');
 const dest='news/'+p.id+'/'+crypto.randomUUID()+'.jpg';
 await request('/storage/v1/object/bt-news/'+pathUrl(dest),{method:'POST',token:t,body:new Blob([bytes],{type:'image/jpeg'}),headers:{'Content-Type':'image/jpeg','x-upsert':'false'}});photo_paths.push(dest);paths.set(src,dest);
 }
 await request('/rest/v1/bt_news?on_conflict=id',{method:'POST',token:t,headers:{Prefer:'resolution=merge-duplicates,return=representation'},body:{id:p.id,title:p.title,body:p.body,photo_paths,status:p.status,updated_at:p.updatedAt,published_at:p.publishedAt}});
}
async function archive(id){const rows=await request('/rest/v1/bt_news?id=eq.'+encodeURIComponent(id),{method:'PATCH',token:await token(),headers:{Prefer:'return=representation'},body:{status:'archived',updated_at:new Date().toISOString()}});if(rows?.length!==1||rows[0].status!=='archived')throw Error('Nyheten kunde inte arkiveras.');}
async function settings(){const rows=await request('/rest/v1/bt_settings?id=eq.1&select=news_enabled,news_floating');if(!rows?.length)throw Error('Nyhetsinställningen saknas.');return rows[0]}
async function saveSettings(value){const rows=await request('/rest/v1/bt_settings?id=eq.1',{method:'PATCH',token:await token(),headers:{Prefer:'return=representation'},body:{news_enabled:!!value.news_enabled,news_floating:!!value.news_floating}});if(!rows?.length)throw Error('Inställningen kunde inte ändras. Kontrollera behörigheten.');return rows[0]}
async function removeNews(id){
 if(!/^[a-f0-9-]{36}$/i.test(id))throw Error('Ogiltigt ID.');
 const t=await token(),prefix='news/'+id+'/';
 const rows=await request('/rest/v1/bt_news?id=eq.'+id+'&select=status',{token:t});if(rows?.[0]?.status!=='archived')throw Error('Arkivera nyheten först.');
 for(let round=0;round<100;round++){
  const files=await request('/storage/v1/object/list/bt-news',{method:'POST',token:t,body:{prefix:prefix.slice(0,-1),limit:100,offset:0}});
  if(!Array.isArray(files))throw Error('Kunde inte läsa bildlistan.');
  if(!files.length){const deleted=await request('/rest/v1/bt_news?id=eq.'+id+'&status=eq.archived',{method:'DELETE',token:t,headers:{Prefer:'return=representation'}});if(deleted?.length!==1)throw Error('Nyheten kunde inte tas bort.');return;}
  if(files.some(f=>!f.id||! /^[a-f0-9-]{36}\.jpg$/i.test(f.name)))throw Error('Oväntat filformat. Kontakta support.');
  const removed=await request('/storage/v1/object/bt-news',{method:'DELETE',token:t,body:{prefixes:files.map(f=>prefix+f.name)}});
  if(!Array.isArray(removed)||removed.length!==files.length)throw Error('Alla bilder kunde inte tas bort. Försök igen.');
 }
 throw Error('För många bilder. Försök igen.');
}
async function content(){return await request('/rest/v1/bt_content?select=section,fields')}
async function saveContent(section,fields){const rows=await request('/rest/v1/bt_content?on_conflict=section',{method:'POST',token:await token(),headers:{Prefer:'resolution=merge-duplicates,return=representation'},body:{section,fields}});if(rows?.length!==1)throw Error('Innehållet kunde inte sparas.');return rows[0]}
async function uploadMedia(src){
 if(!/^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(src))throw Error('Ogiltigt bildformat.');
 const type=src.startsWith('data:image/png')?'image/png':'image/jpeg',bytes=Uint8Array.from(atob(src.split(',')[1]),c=>c.charCodeAt(0));
 if(bytes.length>4*1024*1024)throw Error('Bilden är större än 4 MB.');
 const dest='site/'+crypto.randomUUID()+(type==='image/png'?'.png':'.jpg');
 await request('/storage/v1/object/bt-media/'+pathUrl(dest),{method:'POST',token:await token(),body:new Blob([bytes],{type}),headers:{'Content-Type':type,'x-upsert':'false'}});
 return base+'/storage/v1/object/public/bt-media/'+dest;
}
return {login,logout,setInvitation,setPassword,list,save,archive,role,settings,saveSettings,removeNews,content,saveContent,uploadMedia};
})();