// One FIFO lane per thread. Each in-flight operation has its own idempotency
// key and abort handle. Late responses never own the visible conversation.
export function turnQueue({execute,stop,settle,changed,uuid=()=>crypto.randomUUID()}) {
  const lanes=new Map();
  const items=key=>lanes.get(key)||[];
  const id=()=>uuid();
  function push(key,payload,priority=false) {
    const jobs=items(key);
    if(!lanes.has(key))lanes.set(key,jobs);
    const job={key,payload,id:id(),status:"queued",queuedAt:Date.now()};
    jobs.splice(priority?Math.min(1,jobs.length):jobs.length,0,job);
    changed(key);
    void drain(key);
    return job;
  }
  async function drain(key) {
    const jobs=items(key),job=jobs[0];
    if(!job||job.status!=="queued")return;
    job.status="running";job.started=Date.now();changed(key);
    let result,error;
    try{result=await execute(job);}
    catch(e){error=e;}
    if(jobs[0]!==job)return;
    if(job.replacement && error?.status===499) {
      job.payload=job.replacement;job.replacement=job.followup=null;job.id=id();job.status="queued";
    } else if(error && error.status!==499) {
      job.status="failed";job.error=error.message||"请求失败";job.replacement=null;
    } else {
      jobs.shift();
      if(job.followup && !error)jobs.unshift({key,id:id(),payload:job.followup,status:"queued",queuedAt:Date.now()});
      if(!job.discard)settle(job,result,error);
    }
    if(!jobs.length)lanes.delete(key);
    changed(key);void drain(key);
  }
  async function interrupt(job) {
    if(job.status!=="running")return;
    job.status="stopping";changed(job.key);
    try{
      for(let i=0;i<5 && job.status==="stopping" && items(job.key)[0]===job;i++){
        if((await stop(job.id))?.stopped)return;
        await new Promise(r=>setTimeout(r,100));
      }
    }finally{
      if(items(job.key)[0]===job && job.status==="stopping"){job.status="running";changed(job.key);}
    }
  }
  function supplement(key,payload) {
    const job=items(key)[0];
    if(!job||job.status!=="running"||payload.attachments?.length||payload.references?.length||
       job.payload.tool || job.payload.attachments?.length||payload.tool||payload.shareSchedule!==job.payload.shareSchedule)
      return push(key,payload,true);
    const text=job.payload.text+"\n补充要求\n"+payload.text;
    if(text.length>1000)return push(key,payload,true);
    job.replacement={...job.payload,text};
    job.followup=payload;
    return interrupt(job);
  }
  function remove(job) {
    const jobs=items(job.key),at=jobs.indexOf(job);
    if(at<0)return;
    if(["running","stopping"].includes(job.status)){
      job.replacement=job.followup=null;
      return interrupt(job);
    }
    jobs.splice(at,1);
    if(!jobs.length)lanes.delete(job.key);
    changed(job.key);void drain(job.key);
  }
  function retry(job) {
    if(job.status!=="failed")return;
    job.status="queued";job.error=null;void drain(job.key);
  }
  function clear(key) {
    const jobs=items(key);lanes.delete(key);
    if(jobs[0]?.status==="running")void stop(jobs[0].id).catch(()=>{});
    jobs.length=0;
  }
  return {items,push,supplement,remove,retry,clear};
}
