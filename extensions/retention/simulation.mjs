// Offline proposal simulator, no credentials or outbound transport.
// Each read() must return a fresh, trusted, store-scoped synthetic snapshot.
function cairo(instant) {
 const date=new Date(instant);
 if(!Number.isFinite(instant)||!Number.isFinite(date.getTime()))throw Error('Invalid instant');
 const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Cairo',hourCycle:'h23',
  year:'numeric',month:'numeric',day:'numeric',hour:'numeric',minute:'numeric'}).formatToParts(date);
 const n=type=>Number(parts.find(p=>p.type===type).value);
 return {day:Date.UTC(n('year'),n('month')-1,n('day'))/86400000,minute:n('hour')*60+n('minute')};
}
const id=value=>typeof value==='string'&&/^[a-z0-9_-]{1,64}$/i.test(value);
export function simulateReturns(store,read,now=Date.now){
 if(!id(store)||typeof read!=='function'||typeof now!=='function')throw Error('Invalid simulation');
 const proposed=new Set();
 function snapshot(){
  const data=read(),instant=now(),local=cairo(instant);
  const {days,minute,members,visits,revision}=data;
  if(data.store!==store||!id(revision)||!Number.isInteger(days)||days<1||days>365||
    !Number.isInteger(minute)||minute<540||minute>=1260)throw Error('Invalid draft');
  const seen=new Set(),history=new Map(),candidates=new Map();
  const stats={eligible:0,excluded:0,returning:0,waiting:0,alreadyProposed:0};
  for(const visit of visits){
   if(visit.store!==store||visit.status!=='completed'||visit.voided!==false||
     !Number.isFinite(visit.at)||visit.at>instant||!id(visit.id)||!id(visit.member))continue;
   const previous=history.get(visit.member);
   const today=cairo(visit.at).day;
   if(!previous)history.set(visit.member,{first:today,last:today});
   else{previous.first=Math.min(previous.first,today);previous.last=Math.max(previous.last,today)}
  }
  for(const member of members){
   if(member.store!==store)continue;
   if(!id(member.id)||seen.has(member.id))throw Error('Ambiguous member');
   seen.add(member.id);
   const visits=history.get(member.id);
   if(!visits||member.active!==true||data.active!==true){stats.excluded++;continue}
   if(visits.first!==visits.last)stats.returning++;
   if(member.optIn!==true){stats.excluded++;continue}
   const key=JSON.stringify([store,member.id,visits.last]);
   if(proposed.has(key)){stats.alreadyProposed++;continue}
   if(local.day-visits.last<days||local.minute<minute||local.minute>=1260){stats.waiting++;continue}
   stats.eligible++;
   candidates.set(key,JSON.stringify([revision,days,minute]));
  }
  return {stats,candidates};
 }
 return {
  counts:()=>snapshot().stats,
  prepare(){
   const planned=snapshot().candidates;
   return ()=>{
    const live=snapshot().candidates;
    let added=0;
    for(const [key,version] of planned){
     if(live.get(key)!==version||proposed.has(key))continue;
     proposed.add(key);added++;
    }
    return added;
   };
  }
 };
}
