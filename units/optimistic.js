// Serialize saves per field while allowing the next choice to appear immediately.
export function createOptimisticUpdates(onError) {
 const queues=new Map();let revision=0;
 return {
  get revision(){return revision;},get pending(){return queues.size>0;},
  set({key,value,read,write,save}) {
   let queue=queues.get(key);
   if(!queue){queue={confirmed:read(),version:0,tail:Promise.resolve()};queues.set(key,queue);}
   const version=++queue.version;revision++;write(value);
   const task=queue.tail.then(async()=>{
    try{const result=await save(value);queue.confirmed=result===undefined?value:result;}
    catch(error){onError(error);}
    if(version===queue.version)write(queue.confirmed);
   });
   queue.tail=task.finally(()=>{if(version===queue.version){queues.delete(key);revision++;}});
   return queue.tail;
  }
 };
}
