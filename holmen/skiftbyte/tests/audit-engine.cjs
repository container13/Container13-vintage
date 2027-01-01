// Run: node audit-engine.cjs path/to/index.html [schedule-extracted.json]
const fs=require('node:fs');
const filename=process.argv[2]||'index.html';
const html=fs.readFileSync(filename,'utf8');
const core=html.split('<script>')[1].split('const $=id=>')[0];
const source=process.argv[3]?JSON.parse(fs.readFileSync(process.argv[3],'utf8')):null;
const engine=new Function('source',core+String.raw`
const res={version: null,schedule:{days:SCHEDULE.length,cellCount:0,mismatch:0},cases:0,variants:{},failures:{},examples:{},perPair:{},edge:{},monthly:{},anchors:[]};
const count=(o,k)=>o[k]=(o[k]||0)+1;
const fail=(k,r,detail)=>{count(res.failures,k);if(!res.examples[k])res.examples[k]={from:r?.from,to:r?.to,req:r?iso(r.req):null,mode:r?.mode,detail}};
const sum=(a,f)=>a.reduce((s,p)=>s+f(p),0);
const snap=r=>({start:iso(r.req),first:iso(r.first),wait:r.first-r.req,ot:r.otH,og:r.transH,ogDates:r.transition.map(p=>iso(p.d)),rest:r.rest.conflicts,gap:r.rest.startGap,unknownU:r.unknownU.length,control:sum(r.months,m=>m.diff),skipped:r.skippedBefore.map(p=>iso(p.d))});
if(source)for(let d=0;d<365;d++)for(let i=0;i<6;i++){res.schedule.cellCount++;if(SCHEDULE[d][i]!==source[iso(d)]?.[i])res.schedule.mismatch++}
function trueHours(p){const a=new Date(2027,0,1,p.s),b=new Date(2027,0,1,p.e);return (b-a)/3600000}
function referenceRest(a,b,passes){const busy=new Uint8Array(b-a);for(const p of passes){const s=Math.max(a,real(p.s)),e=Math.min(b,real(p.e));for(let h=s;h<e;h++)busy[h-a]=1;}let best=0,n=0;for(let i=0;i<busy.length;i++){n=busy[i]?0:n+1;best=Math.max(best,n);}return best}
function referenceOG(p,old){let n=0;for(let h=p.s;h<p.e;h++)if(!old.some(q=>q.s<=h&&h<q.e))n++;return n}
function examine(r){
 if(!r)return;
 res.cases++;
 const stats=res.variants[r.mode] ||= {};
 count(stats,'count');
 if(r.first<r.req)fail('startBeforeRequest',r);
 if(r.transition.length!==3&&r.complete)fail('incompleteMarkedComplete',r);
 if(r.transition.some((p,i)=>p.d!==r.newer.filter(q=>q.d>=r.first)[i].d))fail('transitionDates',r);
 if(sum(r.transition,p=>referenceOG(p,r.old))!==r.transH)fail('transitionHours',r);
 if(r.ot.some(p=>p.d<r.req||p.d>=r.boundary||!r.newer.some(q=>q.d===p.d&&q.s<=p.s&&q.e>=p.e)))fail('OToutside',r);
 if(sum(r.ot,p=>p.h)!==r.otH||sum(Object.values(r.divs),n=>n)!==r.otH)fail('OTsum',r);
 if(r.passes.some(p=>trueHours(p)!==actual(p)))fail('DSTelapsed',r);
 let old=r.passes.filter(p=>p.mark==='old'),newp=r.passes.filter(p=>p.mark==='new'||p.mark==='transition');
 if(old.length!==r.old.filter(p=>p.d<r.boundary).length||newp.length!==r.newer.filter(p=>p.d>=r.first).length)fail('lostShift',r);
 const lo=Math.max(0,r.req-7)*24,hi=Math.min(365,Math.max(r.first,...r.transition.map(p=>p.d))+8)*24;
 // Independent slot-based rest check. Tests only covered individual shifts and fixed weeks.
 const daily=r.passes.filter(p=>p.s>=lo&&p.s<=hi&&p.s+25<=365*24).filter(p=>referenceRest(real(p.s),real(p.s)+24,r.passes)<11);
 if(daily.length!==r.rest.daily.length)fail('dailyRestMismatch',r,[daily.length,r.rest.daily.length]);
 for(const w of r.rest.weekly)if(referenceRest(real(w.a),real(w.b),r.passes)!==w.h)fail('weeklyRestMismatch',r);
 let actualOverlap=false;for(let i=0;i<r.passes.length;i++)for(let j=i+1;j<r.passes.length&&r.passes[j].s<r.passes[i].e;j++)if(r.passes[j].s>=lo&&r.passes[i].s<=hi)actualOverlap=true;
 if(actualOverlap&&!r.rest.overlapList.length)fail('missedOverlap',r);
 for(const m of r.months){const o=sum(r.passes.filter(p=>p.mark!=='ot'&&month(p.d)===m.m),p=>p.h),ot=sum(r.ot.filter(p=>month(p.d)===m.m),p=>p.h);if(m.ord!==o||m.ot!==ot||m.diff!==m.ord-m.base||m.offset!==Math.min(ot,Math.max(0,-m.diff)))fail('monthArithmetic',r);}
 if(r.otH>0&&r.ot.some(p=>code(p.d,r.from)==='.'))count(stats,'OTonUnknownU');
 if(r.unknownU.length)count(stats,'unknownU');
 if(r.rest.conflicts)count(stats,'restWarnings');
 if(r.rest.daily.length)count(stats,'dailyWarnings');
 if(r.rest.weekly.some(w=>w.missing))count(stats,'weeklyWarnings');
 if(r.rest.overlapList.length)count(stats,'overlapWarnings');
 if(!compensation(r).timeComplete)count(stats,'incomplete');
 if(compensation(r).overMonthly)count(stats,'over50Raw');
 if(compensation(r).rateUnknown)count(stats,'unknownRate');
 if(!r.firstDayMatched)count(stats,'firstOnOldDayOff');
 if(r.skippedBefore.length)count(stats,'oldShiftsRemovedBeforeFirst');
 if(r.first-r.req>7)count(stats,'waitOver7');
 if(r.otH>16)count(stats,'OTOver16');
 if(r.otH>0&&r.ot.some(p=>p.c==='D'))count(stats,'OTasAPT');
}
for(const meet of [true,false]){
 for(const from of TEAMS)for(const to of TEAMS)if(from!==to)for(let d=0;d<365;d++){
  const auto=simulate(from,to,d,'auto',d,meet);
  const direct=simulate(from,to,d,'direct',d,meet);
  if(auto){
   const zero=simulate(from,to,d,'auto',d,meet,[]);if(zero.otH||zero.first!==auto.first||zero.transH!==auto.transH)fail('excludeAll',zero);
   if(meet){
    const pair=res.perPair[from+'→'+to] ||= {all:0,long:0,maxWait:0,maxOT:0};
    pair.all++;if(auto.first-d>7)pair.long++;pair.maxWait=Math.max(pair.maxWait,auto.first-d);pair.maxOT=Math.max(pair.maxOT,auto.otH);
    if(auto.first-d>7&&direct&&direct.first-d<=7){count(res.edge,'directNearLongAuto');if(!direct.rest.conflicts)count(res.edge,'directNearLongAutoNoDetectedRest');}
    if(auto.first-d<=7&&auto.otH>16){
      count(res.edge,'nearRawOver16');
      // independent subset search: all subsets <=16h; do not assume any pass is authorised.
      let safe=0,safeKnown=0, best=0;
      const n=auto.ot.length;
      for(let mask=0;mask<(1<<n);mask++){let list=auto.ot.filter((p,i)=>mask&(1<<i)),h=sum(list,p=>p.h);if(h>16)continue;
        let s=simulate(from,to,d,'auto',d,meet,list.map(({d,s,e})=>({d,s,e})));
        if(!s.rest.conflicts&&!s.earlySameDay.length&&compensation(s).timeComplete&&!compensation(s).overMonthly){safe++;best=Math.max(best,h);if(!list.some(p=>code(p.d,from)==='.'))safeKnown++;}
      }
      if(!safe)count(res.edge,'nearNoSafeSubset');if(!safeKnown)count(res.edge,'nearNoSafeKnownSubset');if(!best)count(res.edge,'nearNoPositiveSafeSubset');
    }
   }
   examine(auto);
   if(meet)examine(zero);
  }else if(meet)count(res.edge,'noCommonDateByYearEnd');
  if(direct)examine(direct);else if(meet)count(res.edge,'noNewShiftByYearEnd');
 }
}
for(const [f,t,date] of [['E','A','2027-01-21'],['A','D','2027-01-21'],['E','A','2027-03-31'],['A','B','2027-12-30'],['F','C','2027-01-01'],['A','B','2027-03-27'],['C','E','2027-10-30']]){
 let d=idx(date), a=simulate(f,t,d), b=simulate(f,t,d,'direct');
 res.examples[f+'→'+t+' '+date]={auto:a?snap(a):null,direct:b?snap(b):null};
 if(a&&b&&b.first<a.first){const x=simulate(f,t,d,'manual',b.first);res.examples[f+'→'+t+' '+date].manual=snap(x)}
}
// Check possible anchor against all six unmodified schedules, as diagnostic only.
for(let a=0;a<168;a++){
 let misses=0;
 for(const t of TEAMS){const union=merged(teamShifts(t,true));for(let start=a;start+168<=365*24;start+=168)if(maxRest(start,start+168,union)<36)misses++;}
 if(misses===0||a===42)res.anchors.push({hourFromJan1:a,baseScheduleFailures:misses});
}
return res;
`.replaceAll('\\\\`','`'));
const result=engine(source);result.version=html.match(/app-version" content="([^"]+)/)?.[1];
console.log(JSON.stringify(result,null,2));
