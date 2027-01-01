// GitHub sparar sidan i upp till tio minuter. Den här raden frågar alltid efter senaste versionen
// och laddar om direkt om det finns en nyare. Appen syns först när det är klart, och tonas då in,
// så att en omladdning aldrig blinkar förbi.
document.documentElement.className = "boot"
function reveal(){ if (window.__shown) return; window.__shown = true; document.documentElement.className = "" }
setTimeout(reveal, 900)
;(function(){
  var V = "1798824039000"
  fetch("version.txt?t=" + Date.now(), { cache: "no-store" }).then(function(r){ return r.text() }).then(function(v){
    v = v.trim()
    if (v && v !== V && location.search.indexOf("v=" + v) < 0) location.replace(location.pathname + "?v=" + v)
    else reveal()
  }).catch(reveal)
})()
