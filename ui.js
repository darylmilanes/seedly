const paths={
 Menu:'M3 6h18M3 12h18M3 18h18',Refresh:'M20 10a8 8 0 1 0 0 5M20 4v6h-6',
 Team:'M3 20v-2a6 6 0 0 1 12 0v2M9 4a3 3 0 1 0 .01 0M16 5q6 3 0 6M18 14q4 2 3 6',
 Join:'M14 5h6v14h-6M3 12h12M10 7l5 5-5 5',Exit:'M10 4H4v16h6M9 12h12M16 7l5 5-5 5',
 Own:'M3 10l9-7 9 7v10H3zM10 20v-7h4v7',History:'M3 11a9 9 0 1 1 1 6M3 5v6h6M12 7v5l4 2',
 Install:'M12 3v12M7 10l5 5 5-5M4 16v5h16v-5',Dismiss:'M6 6l12 12M18 6L6 18',
 Eye:'M2 12Q12 -3 22 12Q12 27 2 12ZM9 12a3 3 0 1 0 6 0a3 3 0 1 0 -6 0',
 Add:'M12 5v14M5 12h14',Stock:'M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10',
 Activity:'M5 3h14v18H5zM9 8h6M9 12h6M9 16h4',Account:'M4 21a8 8 0 0 1 16 0M8 7a4 4 0 1 0 8 0a4 4 0 1 0 -8 0'
}
export const icon=k=>`<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[k]}"/></svg>`
export async function refresh(){
 if(!navigator.onLine)throw Error('Reconnect to refresh Seedly.')
 const reg=await navigator.serviceWorker?.getRegistration(location.href)
 if(reg&&reg.scope===new URL('./',location.href).href){
  await reg.update()
  const w=reg.installing||reg.waiting
  if(w)await new Promise(resolve=>{
   const done=()=>{clearTimeout(timer);resolve()}
   const timer=setTimeout(done,6500)
   navigator.serviceWorker.addEventListener('controllerchange',done,{once:true})
   const activate=()=>{if(w.state==='installed')w.postMessage('activate')}
   w.addEventListener('statechange',activate);activate()
  })
 }
 const url=new URL(location.href)
 url.searchParams.set('refresh',Date.now())
 location.replace(url)
}
