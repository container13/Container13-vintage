/* Local-only read-only GeoPackage/ZIP importer. No network operations. */
'use strict';
const textDecoder = new TextDecoder('utf-8'), LIMIT=250*1024*1024;
const err = msg => {throw Error(msg)};
const bounds = pts => pts.reduce((b,p)=>[Math.min(b[0],p[0]),Math.min(b[1],p[1]),Math.max(b[2],p[0]),Math.max(b[3],p[1])],[Infinity,Infinity,-Infinity,-Infinity]);
const overlaps = (a,b)=>a[0]<=b[2]&&a[2]>=b[0]&&a[1]<=b[3]&&a[3]>=b[1];
const inBox=(p,b)=>p[0]>=b[0]&&p[0]<=b[2]&&p[1]>=b[1]&&p[1]<=b[3];
function inverse3006(E,N) {
 const a=6378137,f=1/298.257222101,e2=f*(2-f),n=f/(2-f),n2=n*n,n3=n2*n,n4=n3*n;
 const ar=a/(1+n)*(1+n2/4+n4/64),ds=[n/2-2*n2/3+37*n3/96-n4/360,n2/48+n3/15-437*n4/1440,17*n3/480-37*n4/840,4397*n4/161280];
 const xi=N/(.9996*ar),eta=(E-500000)/(.9996*ar);
 let xp=xi,ep=eta;
 for(let j=1;j<=4;j++){xp-=ds[j-1]*Math.sin(2*j*xi)*Math.cosh(2*j*eta);ep-=ds[j-1]*Math.cos(2*j*xi)*Math.sinh(2*j*eta)}
 const phi=Math.asin(Math.sin(xp)/Math.cosh(ep)),s=Math.sin(phi)**2,e4=e2*e2,e6=e4*e2,e8=e6*e2;
 const lat=phi+Math.sin(phi)*Math.cos(phi)*(e2+e4+e6+e8-(7*e4+17*e6+30*e8)*s/6+(224*e6+889*e8)*s*s/120-4279*e8*s*s*s/1260);
 return [15+Math.atan2(Math.sinh(ep),Math.cos(xp))*180/Math.PI,lat*180/Math.PI];
}
const project=p=>{const [lon,lat]=inverse3006(...p);return [(lon+180)/360,(1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2]};
function clipLine(a,b,c){let t0=0,t1=1,dx=b[0]-a[0],dy=b[1]-a[1];for(const [p,q] of [[-dx,a[0]-c[0]],[dx,c[2]-a[0]],[-dy,a[1]-c[1]],[dy,c[3]-a[1]]]){if(!p){if(q<0)return null;continue}let r=q/p;if(p<0)t0=Math.max(t0,r);else t1=Math.min(t1,r);if(t0>t1)return null}return [[a[0]+t0*dx,a[1]+t0*dy],[a[0]+t1*dx,a[1]+t1*dy]]}
function clipPath(p,b){let out=[],tail=null;for(let i=1;i<p.length;i++){const c=clipLine(p[i-1],p[i],b);if(!c){tail=null;continue}if(tail&&Math.abs(tail.at(-1)[0]-c[0][0])<1e-6&&Math.abs(tail.at(-1)[1]-c[0][1])<1e-6)tail.push(c[1]);else{tail=[c[0],c[1]];out.push(tail)}}return out}
class SQLite {
 constructor(bytes){
  this.a=bytes;this.d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  if(textDecoder.decode(bytes.slice(0,16))!=='SQLite format 3\0')err('Filen är inte en SQLite/GeoPackage-fil.');
  this.ps=this.d.getUint16(16)||65536;if(this.ps===1)this.ps=65536;
  this.u=this.ps-bytes[20];this.pages=Math.floor(bytes.length/this.ps);
  if(this.ps<512||this.ps>65536||!Number.isInteger(Math.log2(this.ps))||this.pages<1)err('Ogiltig GeoPackage-sidstorlek.');
 }
 p(n){if(n<1||n>this.pages)err('Skadad databassida.');return (n-1)*this.ps}
 varint(pos,a=this.a){let v=0;for(let i=0;i<9;i++){if(pos>=a.length)err('Ofullständig SQLite-post.');const c=a[pos++];v=i===8?v*256+c:v*128+(c&127);if(i===8||c<128)return [v,pos]}err('Ogiltig SQLite-post.')}
 record(a){let [h,pos]=this.varint(0,a),off=h,ret=[];if(h>a.length||h<pos)err('Felaktigt SQLite-posthuvud.');
  const d=new DataView(a.buffer,a.byteOffset,a.byteLength);while(pos<h){let [t,next]=this.varint(pos,a);pos=next;let len=t===0||t===8||t===9?0:t<=4?t:t===5?6:t<=7?8:t>=12?Math.floor((t-12)/2):-1;if(len<0||off+len>a.length)err('Felaktig SQLite-postlängd.');
   let x=null;if(t>=1&&t<=6){x=a[off]&128?-1:0;for(let k=0;k<len;k++)x=x*256+a[off+k]}else if(t===7)x=d.getFloat64(off);else if(t===8)x=0;else if(t===9)x=1;else if(t>=12)x=t%2?textDecoder.decode(a.subarray(off,off+len)):a.subarray(off,off+len);ret.push(x);off+=len;
  }return ret
 }
 *rows(root){let todo=[root],seen=new Set();while(todo.length){let n=todo.pop();if(seen.has(n))err('Skadad SQLite-trädstruktur.');seen.add(n);let base=this.p(n),h=base+(n===1?100:0),t=this.a[h],count=this.d.getUint16(h+3),head=t===5?12:8;
  if(t!==5&&t!==13)err('Stöder endast vanliga SQLite-tabeller.');if(h+head+count*2>base+this.u)err('Felaktigt sidhuvud.');
  if(t===5){todo.push(this.d.getUint32(h+8));for(let i=count-1;i>=0;i--){const o=base+this.d.getUint16(h+head+i*2);todo.push(this.d.getUint32(o))}continue}
  for(let i=0;i<count;i++){let p=base+this.d.getUint16(h+head+i*2),[size,q]=this.varint(p);let [,start]=this.varint(q);if(size<0||size>LIMIT)err('SQLite-post är för stor.');let local=size,max=this.u-35,min=Math.floor((this.u-12)*32/255)-23;if(size>max){local=min+(size-min)%(this.u-4);if(local>max)local=min}
   if(start+local>base+this.u)err('Felaktig SQLite-cell.');
   let payload=this.a.subarray(start,start+local);
   if(local<size){payload=new Uint8Array(size);payload.set(this.a.subarray(start,start+local));let at=local,pg=this.d.getUint32(start+local),chain=new Set();while(at<size){if(chain.has(pg))err('Felaktig SQLite-overflow.');chain.add(pg);let o=this.p(pg),l=Math.min(size-at,this.u-4);payload.set(this.a.subarray(o+4,o+4+l),at);at+=l;pg=this.d.getUint32(o)}}
   yield this.record(payload)
  }
 }}
 schema(){return new Map([...this.rows(1)].filter(r=>r[0]==='table'&&r[3]>0).map(r=>[String(r[1]).toLowerCase(),{name:r[1],root:r[3],sql:r[4]}]))}
}
function columns(sql){let s=sql.slice(sql.indexOf('(')+1,sql.lastIndexOf(')')),parts=[],p=0,q='',start=0;for(let i=0;i<s.length;i++){let c=s[i];if(q){if(c===q){if(s[i+1]===q)i++;else q=''}continue}if(c==='"'||c==="'"||c==='\x60'){q=c;continue}if(c==='['){q=']';continue}if(c==='(')p++;else if(c===')')p--;else if(c===','&&!p){parts.push(s.slice(start,i));start=i+1}}parts.push(s.slice(start));return parts.map(x=>x.trim()).filter(x=>! /^(CONSTRAINT|PRIMARY|UNIQUE|CHECK|FOREIGN)\b/i.test(x)).map(x=>{const m=x.match(/^(?:"([^"]+)"|\[([^\]]+)\]|\x60([^\x60]+)\x60|([^\s]+))/);return (m?.slice(1).find(Boolean)||'').toLowerCase()})}
function geometry(blob){
 if(!(blob instanceof Uint8Array)||blob.length<13||blob[0]!==71||blob[1]!==80)return null;
 const flags=blob[3],le=!!(flags&1),env=(flags>>1)&7,skip=[0,32,48,48,64][env];if(skip===undefined||flags&16)return null;
 const dv=new DataView(blob.buffer,blob.byteOffset,blob.byteLength),srs=dv.getInt32(4,le);let p=8+skip,lines=[],points=[],polys=[];
 function read(depth=0){if(depth>10||p+5>blob.length)err('Ogiltig geometri.');let little=dv.getUint8(p++)===1,raw=dv.getUint32(p,little);p+=4;
  let code=raw&0x0fffffff,dim=2+((raw>>>31)&1)+((raw>>>30)&1);if(raw&0x20000000)p+=4;
  if(code>=1000){dim=code>=3000?4:3;code%=1000}
  const n=()=>{let x=dv.getUint32(p,little);p+=4;if(x>2000000)err('Geometrin är för stor.');return x};
  const point=()=>{let x=dv.getFloat64(p,little),y=dv.getFloat64(p+8,little);p+=dim*8;return [x,y]};
  const line=()=>{let count=n(),res=[];for(let i=0;i<count;i++)res.push(point());return res};
  if(code===1)points.push(point());else if(code===2)lines.push(line());else if(code===3){let count=n(),rings=[];for(let i=0;i<count;i++)rings.push(line());polys.push(rings)}else if(code>=4&&code<=7){let count=n();for(let i=0;i<count;i++)read(depth+1)}else err('Geometrityp '+code+' stöds ännu inte.');
 }
 read();return {srs,lines,points,polys}
}
function designation(r,cols){
 let get=(...names)=>names.map(n=>r[cols.indexOf(n)]).find(x=>typeof x==='string'&&x.trim());
 let x=get('fastighetsbeteckning','registerbeteckning','beteckning','fullstandig_beteckning','fullstandigbeteckning','regbeteckning','externid');let tract=get('traktnamn','trakt','traktnam'),nr=get('registernummer','regnr','register_nr');
 if(typeof x!=='string'&&tract&&nr)x=tract+' '+nr;
 if(!x)return null;
 if(x.includes('>')){let a=x.split('>');const i=a.findIndex(v=>/^\d+:\d+$/.test(v));if(i<1)return null;x=a[i-1]+' '+a[i]}
 x=x.trim().replace(/\s+/g,' ');if(x.length>90||!/[0-9]+:[0-9]+\b/.test(x))return null;
 const n= x.match(/\b\d+:\d+\b/)[0];return {full:x,short:n}
}
const norm=s=>s.toLocaleLowerCase('sv-SE').normalize('NFC').replace(/\s+/g,' ').trim();
const own=(s,names)=>names.some(x=>{const a=norm(s),b=norm(x);return a===b||a.endsWith(' '+b)});
function importGpkg(bytes,box,ownNames,acc){
 let db=new SQLite(bytes),sch=db.schema(),g=sch.get('gpkg_geometry_columns');if(!g)err('GeoPackage saknar geometrilager.');
 let geo=[...db.rows(g.root)],readCount=0;
 for(let row of geo){let [name,col,,srs]=row,table=sch.get(String(name).toLowerCase());if(!table)continue;
  const layer=String(name).toLowerCase(),role=/^(fastighetsgr[aä]ns|fastighetsgr[aä]nser)$/.test(layer)?'boundary':/^(registerenhet_idpunkt|fastighetsbeteckning|fastighets_idpunkt)$/.test(layer)?'label':/^(registerenhet_yta|fastighetsomr[aå]de|fastighetsyta)$/.test(layer)?'area':null;
  if(!role)continue;if(Number(srs)!==3006)err('Fastighetslagret måste vara SWEREF 99 TM (EPSG:3006).');
  let cols=columns(table.sql),gi=cols.indexOf(String(col).toLowerCase());if(gi<0)err('Geometrikolumnen hittades inte.');acc.layers.add(layer);
  for(let r of db.rows(table.root)){readCount++;const desc=role!=='boundary'?designation(r,cols):null,ours=desc&&own(desc.full,ownNames);if(role==='area'&&!ours)continue;if(role==='label'&&!desc)continue;
   let b=r[gi];if(!(b instanceof Uint8Array)||b.length<8)continue;
   // Use the official envelope to skip distant geometry without decoding it.
   let flags=b[3],ev=(flags>>1)&7;if(ev>=1&&ev<=4&&b.length>=40){let v=new DataView(b.buffer,b.byteOffset,b.byteLength),le=!!(flags&1),bb=[v.getFloat64(8,le),v.getFloat64(24,le),v.getFloat64(16,le),v.getFloat64(32,le)];if(!overlaps(bb,box))continue}
   let z=geometry(b);if(!z)continue;if(z.srs!==3006)continue;
   if(role==='label')for(let p of z.points){if(inBox(p,box))acc.labels.push({p:project(p),name:desc.short,own:!!ours})}
   else for(let path of (role==='boundary'?z.lines:z.polys.flat()))if(path.length>1&&overlaps(bounds(path),box))for(let c of clipPath(path,box)){let line=c.map(project);if(line.length>1)(role==='boundary'?acc.lines:acc.own).push(line)}
   if(acc.lines.length+acc.labels.length+acc.own.length>100000)err('Kartlagret är för stort. Använd ett mindre område.');
  }
 }
 return readCount
}
async function archive(bytes,depth=0){if(depth>2)err('För många arkivnivåer.');let d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 if(bytes[0]===83&&bytes[1]===81)return [bytes];
 if(bytes[0]!==80||bytes[1]!==75)err('Välj en GeoPackage-fil eller ZIP från Lantmäteriet.');
 let end=-1;for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--)if(d.getUint32(i,true)===0x06054b50){end=i;break}
 if(end<0)err('ZIP-katalog kunde inte läsas. Packa upp filen först.');
 let entries=d.getUint16(end+10,true),pos=d.getUint32(end+16,true),files=[];
 for(let i=0;i<entries;i++){if(d.getUint32(pos,true)!==0x02014b50)err('Ogiltig ZIP-katalog.');let flag=d.getUint16(pos+8,true),method=d.getUint16(pos+10,true),cs=d.getUint32(pos+20,true),us=d.getUint32(pos+24,true),nl=d.getUint16(pos+28,true),ex=d.getUint16(pos+30,true),co=d.getUint16(pos+32,true),off=d.getUint32(pos+42,true),name=textDecoder.decode(bytes.subarray(pos+46,pos+46+nl));pos+=46+nl+ex+co;
  if(!/\.(gpkg|zip)$/i.test(name))continue;if(flag&1||us>LIMIT||cs>LIMIT||us===0xffffffff)err('ZIP-filen är stor eller skyddad. Packa upp den på egen enhet först.');
  if(d.getUint32(off,true)!==0x04034b50)err('Ogiltig ZIP-post.');let start=off+30+d.getUint16(off+26,true)+d.getUint16(off+28,true),compressed=bytes.subarray(start,start+cs),out;
  if(method===0)out=compressed;else if(method===8){if(typeof DecompressionStream==='undefined')err('Webbläsaren kan inte packa upp ZIP. Välj uppackad GeoPackage.');out=new Uint8Array(await new Response(new Blob([compressed]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer())}else err('ZIP-komprimeringen stöds inte. Packa upp filen först.');
  if(out.length!==us)err('ZIP-filen är ofullständig.');if(/\.gpkg$/i.test(name))files.push(out);else files.push(...await archive(out,depth+1))
 }
 if(!files.length)err('Inga GeoPackage-filer hittades i ZIP-filen.');return files
}
async function importFiles(files,box,ownNames,progress=()=>{}){let acc={lines:[],labels:[],own:[],layers:new Set()},count=0;
 for(let i=0;i<files.length;i++){let f=files[i];if(f.size>LIMIT)err('Filen är större än 250 MB. Packa upp eller välj kommunfilen på en dator.');progress('Läser fil '+(i+1)+' av '+files.length+'…');let bytes=new Uint8Array(await f.arrayBuffer());for(const gpkg of await archive(bytes)){count+=importGpkg(gpkg,box,ownNames,acc)}}
 if(!acc.lines.length)err('Inga gränslinjer i valt område hittades. Välj Lantmäteriets fastighetsindelning för rätt kommun.');return {version:1,source:'Lantmäteriet · Fastighetsindelning',imported:new Date().toISOString().slice(0,10),lines:acc.lines,labels:acc.labels,own:acc.own,layers:[...acc.layers],count}
}
if(typeof self!=='undefined'&&typeof self.postMessage==='function'){self.onmessage=async e=>{try{let {files,box,ownNames}=e.data;let result=await importFiles(files,box,ownNames,msg=>self.postMessage({progress:msg}));self.postMessage({result})}catch(e){self.postMessage({error:String(e.message||'Kunde inte läsa filen.')})}}}
if(typeof module!=='undefined')module.exports={SQLite,columns,geometry,inverse3006,archive,importGpkg,importFiles,project};
