// Só arquivos estáticos da própria aplicação, sem respostas autenticadas.
const version='avoa-v1'
self.addEventListener('install',e=>e.waitUntil(caches.open(version).then(c=>c.addAll(['/','/icon.svg','/manifest.webmanifest']))))
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('avoa-')&&k!==version).map(k=>caches.delete(k))))))
self.addEventListener('fetch',e=>{
 const req=e.request, url=new URL(req.url)
 if(req.method!=='GET'||url.origin!==location.origin||req.headers.has('authorization'))return
 if(req.mode==='navigate'){
   e.respondWith(fetch(req).catch(()=>caches.match('/')))
 }else if(url.pathname.startsWith('/assets/')&&!url.search){
   e.respondWith(caches.open(version).then(async cache=>{
     const hit=await cache.match(req)
     if(hit)return hit
     const response=await fetch(req)
     if(response.ok) await cache.put(req,response.clone())
     return response
   }))
 }
})
