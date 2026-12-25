import { io } from 'socket.io-client';

// Local and dedicated Node deployments retain the original Socket.IO transport.
export function connect(url, options) {
  if (process.env.EXPO_PUBLIC_TRANSPORT !== 'vercel') return io(url, options);
  const handlers = new Map();
  let any, token, timer, stopped = false, version, polling = false;
  let feeds = new Set();
  let writes = Promise.resolve();
  let revision = 0;
  const notify = (name, value) => handlers.get(name)?.(value);
  async function call(event, data, timeout) {
    const ctrl = new AbortController();
    const timeoutId = setTimeout(() => ctrl.abort(), timeout);
    try {
      const response = await fetch(url + '/api/transit', {
        method: 'POST', signal: ctrl.signal,
        headers: { 'Content-Type':'application/json', ...(token && {Authorization:'Bearer '+token}) },
        body: JSON.stringify({event, data, version}),
      });
      if (!response.ok) throw Error('Unable to reach Busline');
      return await response.json();
    } finally { clearTimeout(timeoutId); }
  }
  function apply(result) {
    if (result.catalog && result.version !== version) {
      version=result.version;
      notify('routeCatalog', result.catalog);
    }
    if (result.feeds) {
      const current=new Set(result.feeds.map(p=>p.busId));
      for(const id of feeds) if(!current.has(id)) any?.('busStopped:'+id);
      for(const p of result.feeds) any?.('busLocation:'+p.busId,p);
      feeds=current;
    }
    if(result.expired) {
      token=null;
      notify(options.forceNew?'adminExpired':'driverExpired');
    }
  }
  async function poll() {
    if(stopped || polling) return;
    polling=true;
    const before=revision;
    try {
      const result=await call('snapshot',null,9000);
      if(stopped || before!==revision) return;
      if(!client.connected) { client.connected=true; notify('connect'); }
      apply(result);
    } catch {
      if(!stopped && client.connected && before===revision) {
        client.connected=false;
        token=null;version=null;feeds.clear();
        notify('disconnect');
      }
    } finally {
      polling=false;
      if(!stopped)timer=setTimeout(poll,options.forceNew?12000:4000);
    }
  }
  function send(event,data,callback,timeout=12000) {
    writes=writes.then(async()=>{
      try {
        const result=await call(event,data,timeout);
        if(event.endsWith('Login'))token=result.token;
        if(event.endsWith('Logout'))token=null;
        if(stopped)return;
        if(result.catalog || result.expired || event.endsWith('Login') || event.endsWith('Logout'))revision++;
        apply(result);
        callback?.(null,result);
      }catch(err){if(!stopped)callback?.(err);}
    });
  }
  const client={
    connected:false,
    on:(name,fn)=>handlers.set(name,fn),
    onAny:fn=>{any=fn;},
    offAny:()=>{any=null;},
    removeAllListeners:()=>handlers.clear(),
    timeout:ms=>({emit:(event,data,cb)=>send(event,data,cb,ms)}),
    emit:send,
    disconnect(){
      stopped=true;clearTimeout(timer);
      if(token)send(options.forceNew?'adminLogout':'driverLogout');
      client.connected=false;
    }
  };
  timer=setTimeout(poll,0);
  return client;
}
