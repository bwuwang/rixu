// Device-local recovery saves identifiers only. Never put prompts, text chunks,
// model credentials, attachments or temporary conversations into this ledger.
const validId=id=>typeof id==="string"&&/^[a-zA-Z0-9_-]{16,80}$/.test(id);
const maxEntries=16, maxAge=24*60*60*1000, settleGrace=30_000;
export function turnRecovery({storage,key,now=Date.now}) {
 const getStorage=()=>typeof storage==="function"?storage():storage;
 const pending=()=>{
  try{
   const list=JSON.parse(getStorage()?.getItem(key)||"[]");
   if(!Array.isArray(list))return [];
   const current=now(), seen=new Set();
   return list.filter(x=>x&&validId(x.id)&&Number.isFinite(x.at)&&x.at<=current&&current-x.at<=maxAge&&
     !seen.has(x.id)&&seen.add(x.id)).slice(0,maxEntries).map(({id,at})=>({id,at}));
  }catch{return [];}
 };
 const save=list=>{
  try{const store=getStorage();if(list.length)store?.setItem(key,JSON.stringify(list.slice(0,maxEntries)));else store?.removeItem(key);}
  catch{/* Storage unavailability never prevents a normal send. */}
 };
 const live=new Set();
 let check=null;
 return {
  start(id,{temporary=false}={}){
   if(temporary||!validId(id))return;
   live.add(id);
   const items=pending();
   if(!items.some(x=>x.id===id))save([{id,at:now()},...items]);
  },
  finish(id,{uncertain=false}={}){
   live.delete(id);
   if(!uncertain)save(pending().filter(x=>x.id!==id));
  },
  pending,
  check(read){
   if(check)return check;
   check=(async()=>{
    const entries=pending().filter(x=>!live.has(x.id));
    const summary={committed:0,notFound:0,running:0};
    for(const {id,at} of entries){
     try{
      const result=await read(id);
      if(live.has(id))continue;
      if(result?.recovery==="not_found"&&now()-at<settleGrace){summary.running++;continue;}
      if(result?.recovery==="committed"||result?.recovery==="not_found"){
       if(result.recovery==="committed")summary.committed++;else summary.notFound++;
       save(pending().filter(x=>x.id!==id));
      }else if(result?.recovery==="running")summary.running++;
     }catch{/* On local service error, keep only the same metadata for the next check. */}
    }
    return summary;
   })().finally(()=>{check=null;});
   return check;
  }
 };
}
