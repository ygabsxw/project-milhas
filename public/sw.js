// Apenas arquivos públicos conhecidos no build. Nunca armazena sessão, rotas ou dados da API.
const assets = [/* build-assets */]
const shell = ['/', '/icon.svg', '/hero.webp', '/manifest.webmanifest','/192.png','/512.png',...assets]
const version = 'avoa-' + shell.join('|')
self.addEventListener('install',event=>{
 event.waitUntil(caches.open(version).then(cache=>cache.addAll(shell)))
})
self.addEventListener('activate',event=>{
 event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('avoa-')&&k!==version).map(k=>caches.delete(k)))))
})
self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url)
 if(request.method!=='GET'||url.origin!==location.origin||request.headers.has('authorization'))return
 if(request.mode==='navigate'){
   event.respondWith(fetch(request).catch(()=>caches.match('/')))
 }else if(shell.includes(url.pathname)&&!url.search){
   event.respondWith(caches.match(request,{ignoreVary:true}).then(hit=>hit||fetch(request)))
 }
})
