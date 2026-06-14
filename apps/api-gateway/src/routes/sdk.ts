import type { FastifyPluginAsync } from 'fastify'

// The embed script is a self-contained IIFE that:
//  - reads data-key from its own <script> tag
//  - generates a session ID in sessionStorage
//  - tracks pageviews (including SPA navigation via pushState/popstate)
//  - tracks clicks on links and buttons
//  - batches events and flushes to /api/v1/events every 500ms or on page hide
//  - exposes window.nexamind.track(type, props) for custom events
const SDK_JS = (apiUrl: string) => `(function(){
var scripts=document.querySelectorAll('script[data-key]');
var el=scripts[scripts.length-1];
var KEY=(el&&el.getAttribute('data-key'))||'';
var API='${apiUrl}';
if(!KEY)return;

var SK='nm_sid';
function sid(){
  var s=sessionStorage.getItem(SK);
  if(!s){s='nm_'+Math.random().toString(36).slice(2)+Date.now().toString(36);sessionStorage.setItem(SK,s);}
  return s;
}

var q=[];var timer=null;
function enq(type,url,props){
  q.push({sessionId:sid(),type:type,url:url,properties:props||null});
  if(!timer)timer=setTimeout(flush,500);
}

function flush(){
  timer=null;
  if(!q.length)return;
  var batch=q.splice(0,50);
  fetch(API+'/api/v1/events',{
    method:'POST',
    headers:{'Content-Type':'application/json','x-sdk-key':KEY},
    body:JSON.stringify({events:batch}),
    keepalive:true
  }).catch(function(){});
}

function pv(){enq('pageview',location.pathname+location.search,{title:document.title});}

document.addEventListener('click',function(e){
  var t=e.target;
  while(t&&t!==document.body){
    if(t.tagName==='A'||t.tagName==='BUTTON'||t.getAttribute('data-track')){
      enq('click',location.pathname,{tag:t.tagName.toLowerCase(),text:(t.innerText||'').slice(0,100),href:t.href||null});
      break;
    }
    t=t.parentElement;
  }
},{passive:true});

var lastHref=location.href;
function checkNav(){if(location.href!==lastHref){lastHref=location.href;pv();}}

['pushState','replaceState'].forEach(function(fn){
  var orig=history[fn];
  history[fn]=function(){orig.apply(this,arguments);setTimeout(checkNav,50);};
});
window.addEventListener('popstate',function(){setTimeout(checkNav,50);});
document.addEventListener('visibilitychange',function(){if(document.visibilityState==='hidden')flush();});

pv();
window.nexamind={track:function(type,props){enq(type,location.pathname,props);}};
})();`

export const sdkRoute: FastifyPluginAsync = async (app) => {
  const apiUrl = process.env['PUBLIC_API_URL'] ?? 'http://localhost:4000'

  app.get('/v1.js', async (_req, reply) => {
    reply
      .header('Content-Type', 'application/javascript; charset=utf-8')
      .header('Cache-Control', 'public, max-age=300')
      .header('Access-Control-Allow-Origin', '*')
    return SDK_JS(apiUrl)
  })
}
