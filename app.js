var pend = null, q = [], STACK = [], HELD = null, LOADING = false, tt = null, PD = {}, AU = {}, SKIP = 0, DRAGGED = false
function $(id){ return document.getElementById(id) }
// Saknas ett klubbmärke i mörk version visas den ljusa, annars inget
document.addEventListener("error", function(e){ var i = e.target; if (!i || i.tagName !== "IMG" || !i.dataset.l) return; if (i.src !== i.dataset.l) i.src = i.dataset.l; else i.remove() }, true)
function escH(s){ return String(s == null ? "" : s).replace(/[&<>"']/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c] }) }
function bg(u){ return u ? ' style="background-image:url(&quot;' + escH(u) + '&quot;)"' : "" }
function send(a){ if (pend){ var p = pend; pend = null; p(a) } else q.push(a) }
function waitTap(cb){ if (q.length){ cb(q.shift()); return } pend = cb }
function toast(t){ var el = $("toast"); el.textContent = t; el.classList.add("show"); clearTimeout(tt); tt = setTimeout(function(){ el.classList.remove("show") }, 1800) }

// Inlägget som citeras eller besvaras: namn, text och allt som hör till, alltså även bilder, film och länkar
function qH(x, cls){
  // Så mycket vi redan vet, så att sidan visar inlägget direkt medan resten hämtas
  if (!PD[x.uri]) PD[x.uri] = { uri: x.uri, did: x.did, name: x.name, handle: x.handle, avatar: x.avatar, text: x.text, time: x.time, full: x.time, replies: 0, embed: x.embed }
  return '<div class="q' + cls + '" role="button" data-post="' + escH(x.uri) + '"><div class="t2">' + dotH(x.avatar, x.did) + '<span class="qn"' + prof(x.did) + '>' + escH(x.name) + '</span>' + (x.time ? '<span class="qt">' + escH(x.time) + '</span>' : '') + '</div>' +
    (x.text ? '<div class="t1">' + escH(x.text) + '</div>' : '') + embedH(x.embed) + '</div>'
}
function embedH(e){
  if (!e) return ""
  var h = ""
  if (e.images && e.images.length){
    var n = Math.min(e.images.length, 4)
    h += '<div class="imgs n' + n + '">' + e.images.slice(0, 4).map(function(i){
      var ar = i.w && i.h ? ' style="--ar:' + i.w + '/' + i.h + ';background-image:url(&quot;' + escH(i.src) + '&quot;)"' : bg(i.src)
      return '<div class="im' + (i.video ? ' v' : '') + '"' + ar + (i.video ? ' data-play="' + escH(i.play || "") + '"' : ' data-full="' + escH(i.full || i.src) + '"') + '></div>'
    }).join("") + '</div>'
  }
  if (e.link) h += '<button class="card" data-open="' + escH(e.link.url) + '">' + (e.link.thumb ? '<div class="ct"' + bg(e.link.thumb) + '></div>' : '') +
    '<div class="cx"><div class="t1">' + escH(e.link.title) + '</div><div class="t2">' + escH(e.link.host) + '</div></div></button>'
  if (e.gone) h += '<div class="rc">Inlägget går inte att visa</div>'
  if (e.quote) h += qH(e.quote, "")
  return h
}
function postH(p, big){
  if (!p) return ""
  PD[p.uri] = p; AU[p.did] = { name: p.name, handle: p.handle, avatar: p.avatar }
  var by = !big && p.repost ? '<span class="by"' + prof(p.repostBy && p.repostBy.did) + '><svg class="rp" viewBox="0 0 16 16"><path d="M3 6.5V5.2C3 4.5 3.5 4 4.2 4H12l-2-2M13 9.5v1.3c0 .7-.5 1.2-1.2 1.2H4l2 2" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg><span>' + escH(p.repost) + '</span></span>' : ""
  if (by && p.repostBy) know({ did: p.repostBy.did, name: p.repost, handle: p.repostBy.handle, avatar: p.repostBy.avatar })
  know(p.parent); know(p.embed && p.embed.quote)
  var cv = p.convo && p.convo.length && !big
  if (cv) THR["cv:" + p.uri] = { list: p.convo, n: 3 }
  return '<div class="p' + (big ? ' big' : '') + '" data-uri="' + escH(p.uri) + '">' + '<div class="row">' +
    (by && p.repostBy ? twoH(p) : dotH(p.avatar, p.did)) + '<button class="who" data-profile="' + escH(p.did) + '"><span class="n">' + escH(p.name) + '</span>' + (big ? '<span class="h">@' + escH(p.handle) + '</span>' : '') + '</button>' + by +
    (big ? '' : '<span class="rt"><span class="h">' + escH(p.time) + '</span></span>') + '</div>' +
    (p.parent && !big ? qH(p.parent, ' ctx') : '') +
    (p.thread && !big ? tradH(p) : '<div class="txt">' + txtH(p) + '</div>' + embedH(p.embed)) +
    // Antal svar under inlägget, samma avstånd som mellan namn och text
    (p.replies && !big ? '<div class="rcn" data-thr="' + escH(p.uri) + '">' + p.replies + (p.replies === 1 ? ' reply' : ' replies') + '</div>' : '') +
    (cv ? thrH("cv:" + p.uri, " cv") : '') +
    (big ? '<div class="rc">' + escH(p.full) + '</div>' : p.replies ? '<div class="acc"><div class="accin"></div></div>' : '') + '</div>'
}
// Tråd: alla delar som en löpande text, utan 1/5 och 2/5. "5 posts" plockar isär den och sätter ihop den igen.
function num(t, k){ var m = /\s*\(?(\d{1,2})\s*\/\s*(\d{0,2})\)?\s*$/.exec(t); if (m && +m[1] === k && (!m[2] || +m[2] >= k)) t = t.slice(0, m.index)
  m = /^\s*\(?(\d{1,2})\s*\/\s*(\d{0,2})\)?[\s.:]*/.exec(t); if (m && +m[1] === k && (!m[2] || +m[2] >= k)) t = t.slice(m[0].length); return t.replace(/\s*🧵\s*$/u, "") }
function partH(x, k){
  var y = { text: num(x.text || "", k), segs: x.segs && x.segs.map(function(g, i, L){ return (i === 0 || i === L.length - 1) && !g.url && !g.did ? Object.assign({}, g, { t: num(g.t, k) }) : g }) }
  return '<div class="part"><div class="nr">' + k + '<span>' + escH(x.time) + '</span></div><div class="txt">' + txtH(y) + '</div>' + embedH(x.embed) + '</div>'
}
var TRAD = {}
function tradH(p){
  var L = [p].concat(p.thread); TRAD[p.uri] = L
  return '<div class="trad">' + L.slice(0, 3).map(function(x, i){ return partH(x, i + 1) }).join("") + '</div>' +
    '<div class="rcn tm">' + (L.length > 3 ? '<span data-hel="' + escH(p.uri) + '">Visa hela</span>' : '') + '<span data-isar="1">' + L.length + ' posts</span></div>'
}
// Svaren fälls ut under inlägget som ett dragspel: de du följer först, sedan de mest gillade
function toggleThr(el){
  var acc = el.querySelector(".acc"), rb = el.querySelector(":scope > .rcn:not(.tm)"); if (!acc) return false
  if (acc.classList.contains("open")){ acc.classList.remove("open"); if (rb) rb.classList.remove("on"); return true }
  if (rb) rb.classList.add("on")
  if (acc.dataset.ok){ acc.classList.add("open"); return true }
  send("thr:" + el.dataset.uri); return true
}
// Tre svar i taget, både i samtal och i utfällda svar. "Visa mer" fäller ut tre till.
var THR = {}
function riH(r, i){
  PD[r.uri] = r; AU[r.did] = { name: r.name, handle: r.handle, avatar: r.avatar }
  return '<div class="ri" data-post="' + escH(r.uri) + '" style="--i:' + i + '"><div class="rh">' + dotH(r.avatar, r.did) + '<span class="n"' + prof(r.did) + '>' + escH(r.name) + '</span><span class="h">' + escH(r.time) + '</span></div>' + (r.text ? '<div class="txt">' + txtH(r) + '</div>' : '') + embedH(r.embed) + '</div>'
}
function thrH(uri, cls){
  var t = THR[uri], h = t.list.slice(0, t.n).map(riH).join("")
  if (t.n < t.list.length) h += '<button class="ri all" data-mthr="' + escH(uri) + '" style="--i:' + t.n + '"><span>Visa mer</span></button>'
  return '<div class="rep' + (cls || "") + '" data-rk="' + escH(uri) + '">' + h + '</div>'
}
function fillThread(d){
  var at = WB && stops()[CUR]
  var cv = (PD[d.uri] && PD[d.uri].convo || []).map(function(r){ return r.uri })
  THR[d.uri] = { list: d.replies.filter(function(r){ return cv.indexOf(r.uri) < 0 }), n: 3 }
  document.querySelectorAll('.p[data-uri="' + d.uri.replace(/"/g, "") + '"] .acc').forEach(function(acc){
    acc.firstChild.innerHTML = thrH(d.uri); acc.dataset.ok = "1"; acc.offsetWidth
    if (acc.parentNode.querySelector(":scope > .rcn.on:not(.tm)")) acc.classList.add("open")
  })
  if (at){ CUR = Math.max(0, stops().indexOf(at)); mark(); ring() }
}
function moreThr(uri){
  var t = THR[uri]; if (!t) return
  var from = t.n; t.n = Math.min(t.list.length, t.n + 3)
  document.querySelectorAll('.rep[data-rk="' + uri.replace(/"/g, "") + '"]').forEach(function(rp){
    var b = rp.querySelector("[data-mthr]"); if (b) b.remove()
    var h = t.list.slice(from, t.n).map(function(r, k){ return riH(r, k) }).join("")
    if (t.n < t.list.length) h += '<button class="ri all" data-mthr="' + escH(uri) + '" style="--i:' + (t.n - from) + '"><span>Visa mer</span></button>'
    rp.insertAdjacentHTML("beforeend", h)
    // De nya svaren glider in som de första
    Array.prototype.forEach.call(rp.querySelectorAll(".ri"), function(x, k){ if (k >= from){ x.classList.add("pre"); x.offsetWidth; x.classList.remove("pre") } })
  })
}

function current(){ return STACK[STACK.length - 1] }
// De första tolv sakerna glider in en efter en. Matchstatistiken kommer strax efter sin match.
function stagger(v){
  // Varje sida glider in en gång, när innehållet kommer första gången. Uppdateringar byts tyst.
  if (v.__drawn) return
  v.__drawn = true
  var k = 0
  Array.prototype.forEach.call(v.querySelectorAll(".p, .sec, .prof, .caught, .empty"), function(el){
    if (k >= 12) return
    var d = k * 18; el.style.animationDelay = d + "ms"; el.classList.add("in")
    Array.prototype.forEach.call(el.querySelectorAll(".ks"), function(x, j){ x.style.animationDelay = (d + 60 + j * 22) + "ms"; x.classList.add("in") })
    k++
  })
}
// Färgprick i stället för profilbild: profilbildens mest framträdande färg.
// Bilden hämtas i 16 × 16 via weserv (Blueskys bilder går inte att läsa direkt), färgen sparas i telefonen.
var AVC = {}; try { AVC = JSON.parse(localStorage.getItem("bsky:avc") || "{}") } catch (e) {}
var AVQ = [], AVBUSY = 0, AVSAVE = 0
// Pricken i en ruta på 24 px. Med svar växer den och visar antalet. Siffran blir svart eller vit efter färgen.
function inkOf(c){
  var m = /hsl\((\d+),(\d+)%,(\d+)%\)/.exec(c || ""); if (!m) return "var(--bg)"
  var h = +m[1] / 360, s = +m[2] / 100, l = +m[3] / 100
  function f(n){ var k = (n + h * 12) % 12, a = s * Math.min(l, 1 - l); return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)) }
  var L = .2126 * f(0) + .7152 * f(8) + .0722 * f(4)
  return L > .45 ? "#0c0c0c" : "#f5f5f3"
}
function dotStyle(c){ return "--c:" + c + ";background:" + c + ";color:" + inkOf(c) }
// Liten profilbild, 20 px. Antalet svar står som text bredvid tiden.
function dotH(u, did){ return '<span class="pdw"' + prof(did) + '><i class="av2"' + bg(u) + '></i></span>' }
function prof(did){ return did ? ' data-profile="' + escH(did) + '"' : "" }
function know(a){ if (a && a.did && !AU[a.did]) AU[a.did] = { name: a.name, handle: a.handle, avatar: a.avatar } }
// Delat: den som delade ligger bakom den som skrev, på samma rad. Namnraden är alltid lika hög.
function twoH(p){ return '<span class="pdw two"><i class="av2"' + bg(p.repostBy.avatar) + prof(p.repostBy.did) + '></i><i class="av2"' + bg(p.avatar) + prof(p.did) + '></i></span>' }
function avColor(img){
  var c = document.createElement("canvas"); c.width = c.height = 16
  var x = c.getContext("2d"); x.drawImage(img, 0, 0, 16, 16)
  var d = x.getImageData(0, 0, 16, 16).data, B = {}
  for (var i = 0; i < d.length; i += 4){
    var r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, dl = mx - mn
    if (d[i + 3] < 128 || l < .1 || l > .93 || !dl) continue
    var sat = dl / (1 - Math.abs(2 * l - 1)); if (sat < .22) continue
    var h = mx === r ? ((g - b) / dl) % 6 : mx === g ? (b - r) / dl + 2 : (r - g) / dl + 4; h = (h * 60 + 360) % 360
    var k = Math.round(h / 30) % 12, o = B[k] || (B[k] = { w: 0, h: 0, s: 0, l: 0 })
    o.w += sat; o.h += h * sat; o.s += sat * sat; o.l += l * sat
  }
  var best = null; for (var q in B) if (!best || B[q].w > best.w) best = B[q]
  if (!best || best.w < 4) return "gray"
  // Lagom ljus för att synas mot både ljus och mörk bakgrund
  return "hsl(" + Math.round(best.h / best.w) + "," + Math.round(Math.min(.85, best.s / best.w) * 100) + "%," + Math.round(Math.max(.42, Math.min(.62, best.l / best.w)) * 100) + "%)"
}
function paintDots(u){
  var c = AVC[u]; if (!c || c === "gray") return
  document.querySelectorAll('.pd[data-av="' + u.replace(/"/g, "") + '"]').forEach(function(el){ el.style.cssText = dotStyle(c) })
}
function avNext(){
  while (AVBUSY < 4 && AVQ.length){
    var u = AVQ.shift(); if (AVC[u]){ paintDots(u); continue }
    AVBUSY++
    ;(function(u){
      var img = new Image(); img.crossOrigin = "anonymous"
      function done(){ AVBUSY--; paintDots(u); clearTimeout(AVSAVE); AVSAVE = setTimeout(function(){ try { localStorage.setItem("bsky:avc", JSON.stringify(AVC)) } catch (e) {} }, 1500); avNext() }
      img.onload = function(){ try { AVC[u] = avColor(img) } catch (e) { AVC[u] = "gray" } done() }
      img.onerror = done
      img.src = "https://images.weserv.nl/?w=16&h=16&fit=cover&url=" + encodeURIComponent(u.replace(/^https?:\/\//, ""))
    })(u)
  }
}
function dotColors(root){
  if (!root.querySelectorAll) return
  Array.prototype.forEach.call(root.querySelectorAll(".pd[data-av]:not([style])"), function(el){
    var u = el.dataset.av; if (AVC[u]) return
    if (AVQ.indexOf(u) < 0) AVQ.push(u)
  })
  avNext()
}
function fadeImgs(root){
  dotColors(root)
  Array.prototype.forEach.call(root.querySelectorAll ? root.querySelectorAll(".av, .av2, .im, .ct") : [], function(el){
    var m = (el.style.backgroundImage || "").match(/url\("?([^")]+)/); if (!m) return
    var im = new Image(); im.src = m[1]
    if (im.complete) return
    el.style.opacity = "0"; im.onload = im.onerror = function(){ el.style.opacity = "" }
  })
}
new MutationObserver(function(ms){ ms.forEach(function(m){ m.addedNodes.forEach(function(n){ if (n.nodeType === 1) fadeImgs(n) }) }) }).observe(document.documentElement, { childList: true, subtree: true })
document.addEventListener("animationend", function(e){ var t = e.target; if (t.classList && t.classList.contains("in")){ t.classList.remove("in"); t.style.animationDelay = "" } })
// Tomma rader mellan stycken blir ett kortare avstånd, samma som mellan namn och text
function txtH(p){ return txtRaw(p).replace(/\n[ \t]*\n\s*/g, '<span class="pb"></span>') }
function txtRaw(p){
  if (!p.segs) return escH(p.text)
  return p.segs.map(function(g){
    if (g.url) return '<span class="ln" data-open="' + escH(g.url) + '">' + escH(g.t) + '</span>'
    if (g.did) return '<span class="ln" data-profile="' + escH(g.did) + '">' + escH(g.t) + '</span>'
    return escH(g.t)
  }).join("")
}
// Film spelas där den är. Tryck spelar, iOS egna reglage för resten.
function playVideo(box){
  var u = box.dataset.play
  if (!u) return
  document.querySelectorAll("video").forEach(function(v){ v.pause() })
  var v = document.createElement("video")
  v.src = u; v.controls = true; v.playsInline = true; v.setAttribute("playsinline", ""); v.setAttribute("webkit-playsinline", "")
  v.poster = (box.style.backgroundImage.match(/url\("?([^")]+)/) || [])[1] || ""
  v.className = "vid"
  box.replaceWith(v)
  var pr = v.play(); if (pr && pr.catch) pr.catch(function(){})
}
// Ny sida glider in direkt, med det vi redan vet. Resten fylls på när svaret kommer.
function pushView(label, pre){
  var v = document.createElement("div"); v.className = "view off"
  v.innerHTML = pre || '<div class="ld"></div>'
  v.dataset.wait = "1"
  $("views").appendChild(v)
  var under = current().el
  STACK.push({ el: v, label: label })
  v.offsetWidth
  v.classList.remove("off"); under.classList.add("under")
  setTop()
  return v
}
function popView(){
  if (STACK.length < 2) return
  MWM = false; $("barl").textContent = ""
  var s = STACK.pop(), under = current().el
  if (s.el.dataset.wait) SKIP++   // svaret till den här sidan ska inte hamna på sidan under
  s.el.classList.remove("drag"); under.classList.remove("drag")
  s.el.style.transform = ""; under.style.transform = ""; under.style.opacity = ""
  s.el.classList.add("off"); under.classList.remove("under")
  setTimeout(function(){ s.el.remove() }, 400)
  setTop()
}
function openPost(uri){
  var p = PD[uri]
  pushView("Inlägg", p ? postH(p, true) + '<div class="ld"></div>' : null)
  send("post:" + uri)
  current().el.__refresh = function(){ send("post:" + uri) }
}
function openProfile(did){
  var a = AU[did]
  pushView("Profil", a ? '<div class="prof"><span class="av"' + bg(a.avatar) + '></span><div class="n">' + escH(a.name) + '</div><div class="h">@' + escH(a.handle) + '</div></div><div class="ld"></div>' : null)
  send("profile:" + did)
  current().el.__refresh = function(){ send("profile:" + did) }
}
function setTop(){ var on = STACK.length > 1, cw = on && current().el.__wheel; $("wheel").classList.toggle("gone", on && !cw); $("wheel").classList.toggle("big", (cw && MWM) || (!on && WB)); if (cw && current().el.__wheelDots) current().el.__wheelDots(); else if (!on && STACK.length) ring(); document.body.classList.toggle("reading", WB && !on); $("back").classList.toggle("on", on); document.querySelector(".top").classList.toggle("on", on) }

// ----- Match: Arsenal, data från ESPN -----
var MWM = false, WCNT = 0, MSEG = 0, MPORDER = [], SHOTS = [], MORDER = [], MSEL = -1, MPL = "", MPOLL = 0, MBARPOLL = 0
var LEAGUES = ["eng.1", "uefa.champions", "eng.fa", "eng.league_cup"]
var ESPN = "https://site.api.espn.com/apis/site/v2/sports/soccer/"
// Alltid färsk data: en unik adress per hämtning så att ingen mellanlagring ger gamla siffror
function jget(u){ return fetch(u + (u.indexOf("?") < 0 ? "?" : "&") + "_=" + Date.now(), { cache: "no-store" }).then(function(r){ return r.json() }) }
function nf(x, d){ return x.toFixed(d).replace(".", ",") }
// Reserv-xG när ESPN:s riktiga värden saknas: avstånd och vinkel mot målet.
// Kalibrerad mot Opta-xG från ESPN (Arsenal–Dortmund 2,34 mot 2,51 här).
function xg(p){
  var t = (p.text || "").toLowerCase()
  if (t.indexOf("penalty") >= 0 && t.indexOf("box") < 0) return 0.76
  var X = p.fieldPositionX, Y = p.fieldPositionY
  if (X == null || Y == null) return 0.05
  var dx = (100 - X) * 1.05, dy = (Y - 50) * 0.68, d = Math.sqrt(dx * dx + dy * dy)
  var a = Math.atan2(7.32 * dx, dx * dx + dy * dy - 13.4); if (a < 0) a += Math.PI
  var z = -1.66 + 1.47 * a - 0.091 * d
  if (t.indexOf("header") >= 0) z -= 0.9
  return 1 / (1 + Math.exp(-z))
}
function shotsOf(sum){
  var out = []
  ;(sum.commentary || []).forEach(function(c){
    var p = c.play; if (!p || !p.type) return
    var ty = p.type.type
    var k = ty === "goal" ? "goal" : ty === "shot-on-target" ? "on" : ty === "shot-off-target" ? "off" : ty === "shot-blocked" ? "blk" : ty === "shot-hit-woodwork" ? "post" : null
    if (!k) return
    if (k === "goal" && (p.text || "").toLowerCase().indexOf("own goal") >= 0) return
    var at = p.participants && p.participants[0] && p.participants[0].athlete
    out.push({ m: (p.clock && p.clock.displayValue) || "", k: k, who: at ? at.displayName : "", pid: at ? String(at.id) : "", team: p.team ? p.team.displayName : "", x: p.fieldPositionX, y: p.fieldPositionY, x2: p.fieldPosition2X, y2: p.fieldPosition2Y, xg: xg(p) })
  })
  return out
}
function teamsOf(sum){
  var comp = sum.header && sum.header.competitions && sum.header.competitions[0]
  if (!comp) return null
  var cs = comp.competitors.slice().sort(function(a, b){ return a.homeAway === "home" ? -1 : 1 })
  return { st: comp.status, h: cs[0], a: cs[1] }
}
// Riktig xG (Opta) från ESPN:s core-API: lagets totala och varje spelares
var CORE = "https://sports.core.api.espn.com/v2/sports/soccer/leagues/"
function flatS(st){ var o = {}; ((st && st.splits && st.splits.categories) || []).forEach(function(c){ (c.stats || []).forEach(function(x){ if (!(x.name in o)) o[x.name] = x.value }) }); return o }
function loadCore(m, ids){
  var base = CORE + m.lg + "/events/" + m.id + "/competitions/" + m.id + "/competitors/"
  return Promise.all(ids.map(function(id){
    var team = jget(base + id + "/statistics").then(flatS).catch(function(){ return null })
    var pl = jget(base + id + "/roster").then(function(r){
      return Promise.all((r.entries || []).filter(function(e){ return e.statistics && e.statistics.$ref }).map(function(e){
        return jget(e.statistics.$ref.replace("http://", "https://")).then(function(st){ var f = flatS(st); return { id: String(e.playerId), xg: f.expectedGoals } }).catch(function(){ return null })
      }))
    }).catch(function(){ return [] })
    return Promise.all([team, pl]).then(function(r){ var px = {}; (r[1] || []).forEach(function(x){ if (x && x.xg != null) px[x.id] = x.xg }); return { t: r[0], px: px } })
  })).then(function(r){ var o = {}; o[ids[0]] = r[0]; o[ids[1]] = r[1]; return o })
}
var DARK = window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches
function crest(team){
  var id = team && team.id; if (!id) return ""
  var l = "https://a.espncdn.com/i/teamlogos/soccer/500/" + id + ".png", d = "https://a.espncdn.com/i/teamlogos/soccer/500-dark/" + id + ".png"
  return '<img class="cr" alt="" src="' + (DARK ? d : l) + '" data-l="' + l + '">'
}
function lum(h){ var n = parseInt(h, 16); return (0.299 * (n >> 16 & 255) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255)) / 255 }
function hex(c){ c = (c || "").replace("#", ""); return /^[0-9a-f]{6}$/i.test(c) ? c : "" }
// Ljusa färger (Dortmunds gula) blir varmare och mörkare så de går att läsa mot ljus bakgrund
function soften(c){
  var n = parseInt(c, 16), r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255
  var mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn, h = 0, s = 0
  if (d){ s = d / (1 - Math.abs(2 * l - 1)); h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; if (h < 0) h += 360 }
  if (h > 35 && h < 75) h -= 10
  return "hsl(" + Math.round(h) + "," + Math.round(s * 100) + "%," + Math.round(Math.min(l, 0.46) * 100) + "%)"
}
var TC = {}; try { TC = JSON.parse(localStorage.getItem("bsky:tc") || "{}") } catch (e) {}
function tcol(team){
  var k = team && TC[team.id]
  var c = hex(team && team.color) || hex(k && k[0]), a = hex(team && team.alternateColor) || hex(k && k[1])
  if (!c) return "var(--sub)"
  var L = lum(c)
  if (DARK) return "#" + (L < 0.12 && a ? a : c)
  if (L > 0.88 && a && lum(a) < 0.7) return "#" + a
  return L > 0.6 ? soften(c) : "#" + c
}
// Skottkarta: hela planen, hemmalaget anfaller åt höger. Fylld prick är mål.
function pitchH(list, H, col, hit){
  var L = 'fill="none" stroke="var(--pl)" stroke-width=".3"'
  var g = '<rect x="0" y="0" width="105" height="68" ' + L + '/><line x1="52.5" y1="0" x2="52.5" y2="68" ' + L + '/><circle cx="52.5" cy="34" r="9.15" ' + L + '/>' +
    '<path d="M0 13.84h16.5v40.32H0M0 24.84h5.5v18.32H0M105 13.84H88.5v40.32H105M105 24.84h-5.5v18.32H105" ' + L + '/>'
  // Hemmalaget till vänster, som i rubriken: deras skott mot vänster mål
  function pt(x, e){ var home = x.team === H, X = e ? x.x2 : x.x, Y = e ? x.y2 : x.y; return [home ? 105 - X * 1.05 : X * 1.05, home ? 68 - Y * .68 : Y * .68] }
  // Bollens väg, bara för det som är markerat
  function path(x){ if (x.x2 == null || x.y2 == null) return ""; var a = pt(x), b = pt(x, true)
    return '<line x1="' + a[0].toFixed(1) + '" y1="' + a[1].toFixed(1) + '" x2="' + b[0].toFixed(1) + '" y2="' + b[1].toFixed(1) + '" stroke="' + (col[x.team] || "var(--sub)") + '" stroke-width=".35"/>' }
  function dot(x){
    var p = pt(x), on = !hit || hit(x), c = on ? col[x.team] || "var(--sub)" : "var(--pl)"
    return '<g data-si="' + x.i + '">' + symSvg(p[0].toFixed(1), p[1].toFixed(1), symR(x.xg).toFixed(2), x.k, c, hit && on ? .7 : .45) + '</g>'
  }
  var pts = list.filter(function(x){ return x.x != null && x.y != null }).sort(function(a, b){ return b.xg - a.xg })
  var off = hit ? pts.filter(function(x){ return !hit(x) }) : pts, onl = hit ? pts.filter(hit) : []
  return '<svg class="pitch" viewBox="-.5 -.5 106 69">' + g + off.map(dot).join("") + onl.map(path).join("") + onl.map(dot).join("") + '</svg>'
}
// Ett tecken per skott: fyllt är mål, ring med prick är på mål, tom ring är allt annat. Storleken är chansens kvalitet.
function symR(xg){ return 0.9 + Math.sqrt(xg) * 3 }
// Mål fyllt, räddad tjock ring, stolpe ring med prick, blockerad streckad ring, utanför tunn ring
function symSvg(cx, cy, r, k, c, sw){
  var C = '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" '
  if (k === "goal") return C + 'fill="' + c + '"/>'
  if (k === "on") return C + 'fill="var(--bg)" stroke="' + c + '" stroke-width="' + (sw * 2.2) + '"/>'
  if (k === "blk"){ var d = (2 * Math.PI * r / 12).toFixed(2); return C + 'fill="var(--bg)" stroke="' + c + '" stroke-width="' + sw + '" stroke-dasharray="' + d + " " + d + '"/>' }
  return C + 'fill="var(--bg)" stroke="' + c + '" stroke-width="' + sw + '"/>' + (k === "post" ? '<circle cx="' + cx + '" cy="' + cy + '" r="' + (sw * 1.3) + '" fill="' + c + '"/>' : "")
}
function sym(k, xg, c){ var r = (3 + Math.sqrt(xg || 0) * 6.5).toFixed(1); return '<span class="sy"><svg class="sym" viewBox="0 0 20 20">' + symSvg(10, 10, r, k, c, 1.3) + '</svg></span>' }
function scoreS(h, a){ return escH(h) + "–" + escH(a) }
function statOf(sum, name, i){
  var t = sum.boxscore && sum.boxscore.teams && sum.boxscore.teams[i]
  var s = t && (t.statistics || []).filter(function(x){ return x.name === name })[0]
  return s ? parseFloat(s.displayValue) || 0 : 0
}
// Matcher: Premier League, Champions League och Europa League (senaste eller pågående omgång),
// plus Arsenals senaste och nästa match. ESPN ger varje turnerings aktuella speldag som standard.
var COMPS = [{ lg: "eng.1", name: "Premier League" }, { lg: "uefa.champions", name: "Champions League" }, { lg: "uefa.europa", name: "Europa League" }]
var ALLM = null, ROWS = []
function ev2m(e, lg){
  var c = e.competitions[0], st = c.status, cs = c.competitors.slice().sort(function(x){ return x.homeAway === "home" ? -1 : 1 })
  cs.forEach(function(x){
    if (x.score && typeof x.score === "object") x.score = x.score.displayValue != null ? x.score.displayValue : String(x.score.value)
    if (x.team && x.team.color && !TC[x.team.id]) TC[x.team.id] = [x.team.color, x.team.alternateColor || ""]
  })
  return { id: e.id, lg: lg, t: new Date(e.date).getTime(), state: st.type.state, st: st, h: cs[0], a: cs[1] }
}
function loadAll(){
  var sb = COMPS.map(function(c){ return jget(ESPN + c.lg + "/scoreboard").catch(function(){ return {} }) })
  var ars = ["eng.1", "uefa.champions"].map(function(lg){
    return Promise.all([jget(ESPN + lg + "/teams/359/schedule").catch(function(){ return {} }), jget(ESPN + lg + "/teams/359/schedule?fixture=true").catch(function(){ return {} })])
      .then(function(r){ return (r[0].events || []).concat(r[1].events || []).map(function(e){ return ev2m(e, lg) }) })
  })
  return Promise.all([Promise.all(sb), Promise.all(ars)]).then(function(r){
    var o = { "in": 0, "pre": 1, "post": 2 }
    var comps = COMPS.map(function(c, i){
      var list = (r[0][i].events || []).map(function(e){ return ev2m(e, c.lg) }).sort(function(x, y){ return (o[x.state] - o[y.state]) || (x.t - y.t) })
      return { name: c.name, list: list }
    }).filter(function(c){ return c.list.length })
    var am = [].concat.apply([], r[1]), now = Date.now()
    var past = am.filter(function(m){ return m.state === "post" }).sort(function(x, y){ return y.t - x.t })
    var live = am.filter(function(m){ return m.state === "in" })
    var next = am.filter(function(m){ return m.state === "pre" && m.t > now - 3 * 3600e3 }).sort(function(x, y){ return x.t - y.t })
    ALLM = { comps: comps, ars: live.concat(past.slice(0, 1), next.slice(0, 1)), all: am }
    var miss = {}; am.forEach(function(m){ [m.h, m.a].forEach(function(c){ if (c.team && !TC[c.team.id]) miss[c.team.id] = m.lg }) })
    var ids = Object.keys(miss)
    if (ids.length) return Promise.all(ids.map(function(id){ return jget(ESPN + miss[id] + "/teams/" + id).then(function(j){ var t = j.team || {}; if (t.color) TC[id] = [t.color, t.alternateColor || ""] }).catch(function(){}) }))
      .then(function(){ try { localStorage.setItem("bsky:tc", JSON.stringify(TC)) } catch (e) {} return ALLM })
    try { localStorage.setItem("bsky:tc", JSON.stringify(TC)) } catch (e) {}
    return ALLM
  })
}
var DAY = 864e5
function sameDay(t){ return new Date(t).toDateString() === new Date().toDateString() }
function dateS(t){ return new Date(t).toLocaleDateString("sv-SE", { day: "numeric", month: "short" }).replace(".", "") }
function timeS(t){ return new Date(t).toLocaleTimeString("sv-SE", { hour: "2-digit", minute: "2-digit" }).replace(":", ".") }
function tomorrow(t){ return new Date(t).toDateString() === new Date(Date.now() + 864e5).toDateString() }
function whenS(m){
  if (m.state === "in") return minuteOf(m.st)
  if (m.state === "pre") return (sameDay(m.t) ? "" : tomorrow(m.t) ? "i morgon " : dateS(m.t) + " ") + timeS(m.t)
  return sameDay(m.t) ? "Slut" : dateS(m.t)
}
function leftOf(m){
  if (m.state === "in") return minuteOf(m.st)
  if (m.state === "pre") return sameDay(m.t) ? timeS(m.t) : dateS(m.t)
  return sameDay(m.t) ? "Slut" : dateS(m.t)
}
function loadSummary(m){ return jget(ESPN + m.lg + "/summary?event=" + m.id) }
function minuteOf(st){
  if (!st) return ""
  var ty = st.type || {}
  if (ty.state === "pre") return st.__t ? new Date(st.__t).toLocaleTimeString("sv-SE", { hour: "2-digit", minute: "2-digit" }) : (ty.shortDetail || "")
  if (ty.state === "post") return "Slut"
  return ty.shortDetail === "HT" ? "Halvtid" : (st.displayClock || ty.shortDetail || "")
}
function abbr(c){ return (c.team && (c.team.abbreviation || c.team.shortDisplayName)) || "" }
function isArs(m){ return m.h.team.id === "359" || m.a.team.id === "359" }
// Raden överst i flödet finns alltid: pågående match om någon spelas, annars Arsenals nästa
// Tre delar: Fotboll till vänster, Bluesky i mitten, Explorer till höger. Samma lista och samma hjul i alla tre.
var SECTION = "bsky", LDH = '<div class="ld"></div>'
// Ingen rubrik: man sveper mellan delarna
function secH(){ return "" }
// Varje del har en egen sida som ligger kvar, så bytet är omedelbart och scrollen sparas
// Fotboll och Explorer är dolda tills vidare. Ta fram dem igen: ORDER = ["fotboll", "bsky", "explore"]
var SECV = {}, CURS = {}, ORDER = ["bsky"]
function hasMoved(sec){ var v = SECV[sec]; return !!v && (v.scrollTop > 10 || (SECTION === sec && WB && CUR > 0)) }
// Senast hämtade läget sparas i telefonen och visas direkt nästa gång. Nytt hämtas i bakgrunden.
function swrGet(k){ try { var x = localStorage.getItem("swr:" + k); return x ? JSON.parse(x) : null } catch (e) { return null } }
function swrSet(k, d){ try { localStorage.setItem("swr:" + k, JSON.stringify(d)) } catch (e) {} }
function secEl(sec){
  if (!SECV[sec]){
    var v = document.createElement("div"); v.className = "view root side"; v.innerHTML = LDH
    $("views").insertBefore(v, $("views").firstChild); SECV[sec] = v
    if (sec === "explore"){
      var ce = swrGet("explore"); if (ce && ce.groups){ ce.__cached = true; drawExplore(ce) }
      send("explore")
    } else if (sec === "fotboll"){
      var cf = swrGet("pl"); if (cf && cf.list){ PL = cf; drawFoot() }
      loadPL().then(function(){
        swrSet("pl", PL); drawFoot(!!(cf && cf.list))
      }).catch(function(){ if (!PL) drawFoot() })
    }
  }
  return SECV[sec]
}
function setSection(sec){
  if (sec === SECTION) return
  if (WB) unmark()
  var old = SECV[SECTION], nv = secEl(sec)
  old.classList.add("side"); old.classList.remove("peek"); old.style.transform = ""; old.style.transition = ""
  nv.classList.remove("side", "peek", "drag"); nv.style.transform = ""; nv.style.transition = ""
  SECTION = sec; STACK[0].el = nv; CUR = 0
  if (WB){ nv.classList.add("room"); CUR = topIdx(); mark() }
  ring()
}
// Fotboll: bara Premier League. Pågående matcher, Arsenal först, statistiken utfälld.
// Spelas inget: förra omgången, alla matcher utfällda.
var PL = null
function ymd(t){ var d = new Date(t); return "" + d.getFullYear() + String(d.getMonth() + 1).padStart(2, "0") + String(d.getDate()).padStart(2, "0") }
function loadPL(){
  var now = Date.now()
  // ESPN tar bara en dag i taget: hämta de senaste åtta dagarna samtidigt
  var days = []; for (var i = 0; i < 8; i++) days.push(ymd(now - i * DAY))
  return Promise.all(days.map(function(d){ return jget(ESPN + "eng.1/scoreboard?dates=" + d).catch(function(){ return {} }) })).then(function(r){
    var seen = {}, all = [].concat.apply([], r.map(function(j){ return j.events || [] })).filter(function(e){ if (seen[e.id]) return false; seen[e.id] = 1; return true }).map(function(e){ return ev2m(e, "eng.1") })
    var live = all.filter(function(m){ return m.state === "in" }), list
    if (live.length) list = live
    else {
      var post = all.filter(function(m){ return m.state === "post" }).sort(function(a, b){ return b.t - a.t })
      var last = post.length ? post[0].t : 0
      list = post.filter(function(m){ return last - m.t < 4 * DAY })
    }
    // Arsenal överst, sedan senast spelade först
    list.sort(function(a, b){ return (isArs(b) - isArs(a)) || (b.t - a.t) })
    var open = list
    return Promise.all(open.map(function(m){ return plStats(m).catch(function(){ return null }) })).then(function(st){
      open.forEach(function(m, i){ if (st[i]) m.__s = st[i] })
      PL = { live: live.length > 0, list: list }
      return PL
    })
  })
}
// Det viktigaste först: xG, skott (på mål), stora chanser, bollinnehav
function plStats(m){
  return loadSummary(m).then(function(sum){
    var tm = teamsOf(sum); if (!tm) return null
    var hid = String(tm.h.team.id), aid = String(tm.a.team.id), base = CORE + m.lg + "/events/" + m.id + "/competitions/" + m.id + "/competitors/"
    return Promise.all([hid, aid].map(function(id){ return jget(base + id + "/statistics").then(flatS).catch(function(){ return null }) })).then(function(c){
      var H = tm.h.team.displayName, sh = shotsOf(sum), xh = 0, xa = 0, bh = 0, ba = 0
      sh.forEach(function(x){ var h = x.team === H; if (h) xh += x.xg; else xa += x.xg; if (x.xg >= 0.3){ if (h) bh++; else ba++ } })
      var xr = !!(c[0] && c[1] && c[0].expectedGoals != null && c[1].expectedGoals != null && c[0].expectedGoals + c[1].expectedGoals > 0)
      if (xr){ xh = c[0].expectedGoals; xa = c[1].expectedGoals }
      var br = !!(c[0] && c[1] && c[0].bigChanceCreated != null && c[1].bigChanceCreated != null)
      if (br){ bh = c[0].bigChanceCreated; ba = c[1].bigChanceCreated }
      var bx = sum.boxscore && sum.boxscore.teams, sw = bx && bx[0] && bx[0].team && bx[0].team.displayName !== H
      function st(n){ var x = statOf(sum, n, 0), y = statOf(sum, n, 1); return sw ? [y, x] : [x, y] }
      return { xg: [xh, xa], xr: xr, sh: st("totalShots"), on: st("shotsOnTarget"), bc: [bh, ba], br: br, pos: st("possessionPct") }
    })
  })
}
// En rad per match: emblemen ytterst, resultatet mitt i. Tryck och statistiken fäller ut sig. Tryck på statistiken och matchen öppnas.
var UTF = {}
function radH(m, id){
  var post = m.state === "post", pre = m.state === "pre", hs = +m.h.score, as = +m.a.score, lh = post && hs < as ? " lo" : "", la = post && as < hs ? " lo" : ""
  function nn(t){ return escH(t.shortDisplayName || t.displayName) }
  return (m.state === "in" ? '<div class="mlv"><i class="live"></i>' + escH(minuteOf(m.st)) + '</div>' : "") +
    '<button class="rad" data-fall="' + id + '"><span class="e' + lh + '">' + crest(m.h.team) + '</span><span class="l h' + lh + '">' + nn(m.h.team) + '</span>' +
    (pre ? '<span class="s">' + timeS(m.t) + '</span>' : '<span class="s"><b class="' + lh + '">' + escH(m.h.score) + '</b><b class="' + la + '">' + escH(m.a.score) + '</b></span>') +
    '<span class="l' + la + '">' + nn(m.a.team) + '</span><span class="e' + la + '">' + crest(m.a.team) + '</span></button>'
}
function plH(m){
  var id = m.lg + ":" + m.id, s = m.__s, h = radH(m, id)
  MBYID[id] = m
  if (s){
    var ch = tcol(m.h.team), ca = tcol(m.a.team)
    // Samma mätare som i matchen: laget som leder får sin färg, det andra är grått
    var row = function(lab, a, b, va, vb){ var t = va + vb, p = t ? va / t : 0.5
      return '<div class="ks"><div class="kv"><span>' + a + '</span><span>' + lab + '</span><span>' + b + '</span></div><div class="kb">' +
        '<i style="width:' + Math.round(p * 100) + '%;background:' + (va > vb ? ch : "var(--pl)") + '"></i><i style="background:' + (vb > va ? ca : "var(--pl)") + '"></i></div></div>' }
    var e = s.xr ? "" : "≈ ", eb = s.br ? "" : "≈ "
    h += '<div class="mst"><div><div class="pst" data-mi="' + id + '">' + row("xG", e + nf(s.xg[0], 2), e + nf(s.xg[1], 2), s.xg[0], s.xg[1]) +
      row("Skott", s.sh[0] + " (" + s.on[0] + ")", s.sh[1] + " (" + s.on[1] + ")", s.sh[0], s.sh[1]) +
      row("Stora chanser", eb + s.bc[0], eb + s.bc[1], s.bc[0], s.bc[1]) +
      row("Bollinnehav", Math.round(s.pos[0]) + "%", Math.round(s.pos[1]) + "%", s.pos[0], s.pos[1]) + '</div></div></div>'
  }
  return '<div class="p fb' + (UTF[id] ? ' utf' : '') + '">' + h + '</div>'
}
function drawFoot(keep){
  var v = secEl("fotboll"), y = v.scrollTop
  var key = PL ? JSON.stringify(PL.list.map(function(m){ return [m.id, m.h.score, m.a.score, m.st && m.st.displayClock, m.__s] })) : ""
  if (PL && v.__key === key) return
  v.__key = key
  v.innerHTML = !PL ? LDH : PL.list.length ? '<div class="mv">' + PL.list.map(plH).join("") + '</div>' : '<div class="empty">Inga matcher</div>'
  v.scrollTop = keep ? y : 0
  if (!keep) stagger(v)
  if (SECTION === "fotboll"){ if (!keep) CUR = 0; CUR = Math.min(CUR, Math.max(0, stops().length - 1)); if (WB && !keep) render(); else { if (WB) mark(); ring() } }
}
// Pågående matcher uppdateras var 15:e sekund, och direkt när appen öppnas igen.
// Spelas inget kollas det varannan minut om något börjat.
var PLN = 0, PLBUSY = false
function refreshPL(){
  if (PLBUSY || !SECV.fotboll) return
  PLBUSY = true
  loadPL().then(function(){ swrSet("pl", PL); drawFoot(true) }).catch(function(){}).then(function(){ PLBUSY = false })
}
setInterval(function(){
  PLN++
  if (document.hidden || !PL || (!PL.live && PLN % 8)) return
  refreshPL()
}, 15000)
document.addEventListener("visibilitychange", function(){ if (!document.hidden) refreshPL() })
// Explorer: det som pratas om just nu på Bluesky. Varje ämne med rösterna som driver samtalet.
function drawExplore(d){
  var v = secEl("explore")
  if (!d.__cached){ swrSet("explore", { groups: d.groups }); if (v.__fromCache){ v.__fromCache = false; if (hasMoved("explore")) return } }
  else v.__fromCache = true
  var key = (d.groups || []).map(function(g){ return g.name + ":" + g.posts.map(function(p){ return p.uri }).join(",") }).join("|")
  if (v.__key === key) return
  v.__key = key
  var h = ""
  ;(d.groups || []).forEach(function(g){
    h += '<div class="sec">' + escH(g.name) + '</div>'
    g.posts.forEach(function(p){ h += postH(p).replace('<div class="p"', '<div class="p" data-grp="' + escH(g.name) + '"') })
  })
  v.innerHTML = h || '<div class="empty">Inget just nu</div>'; v.scrollTop = 0; stagger(v)
  if (SECTION === "explore"){ CUR = 0; if (WB) render(); else ring() }
}
// Notiser: en liten ruta glider ner när en intressant match snart börjar eller har börjat. Försvinner efter fem sekunder.
var BIG = ["Arsenal", "Manchester City", "Liverpool", "Chelsea", "Manchester United", "Tottenham Hotspur", "Newcastle United", "Real Madrid", "Barcelona", "Bayern Munich", "Paris Saint-Germain", "Internazionale", "Juventus", "AC Milan", "Borussia Dortmund", "Atletico Madrid"]
function bigM(m){ var a = m.h.team.displayName, b = m.a.team.displayName; return isArs(m) || (BIG.indexOf(a) >= 0 && BIG.indexOf(b) >= 0) }
var NOTED = {}; try { NOTED = JSON.parse(sessionStorage.getItem("bsky:noted") || "{}") } catch (e) {}
var NOTEQ = [], NOTEON = false, NOTET = 0
function checkNotes(){
  if (document.hidden) return
  loadAll().then(function(A){
    var all = [].concat.apply([], A.comps.map(function(c){ return c.list })).concat(A.ars), now = Date.now()
    all.forEach(function(m){
      if (!bigM(m)) return
      var soon = m.state === "pre" && m.t - now < 15 * 60e3 && m.t - now > -5 * 60e3, key = m.id + (soon ? ":soon" : ":live")
      if (!(soon || m.state === "in") || NOTED[key]) return
      NOTED[key] = 1; MBYID[m.lg + ":" + m.id] = m
      NOTEQ.push({ m: m, sub: soon ? "Börjar " + timeS(m.t) : "Live" })
    })
    try { sessionStorage.setItem("bsky:noted", JSON.stringify(NOTED)) } catch (e) {}
    nextNote()
  }).catch(function(){})
}
function nextNote(){
  if (NOTEON || !NOTEQ.length) return
  var n = NOTEQ.shift(), m = n.m, el = $("note")
  el.dataset.mi = m.lg + ":" + m.id
  el.innerHTML = '<div class="nt">' + (m.state === "in" ? '<i class="live"></i>' : "") + escH(n.sub) + '</div><div class="nn">' + escH(m.h.team.displayName) + (m.state === "in" ? " " + scoreS(m.h.score, m.a.score) + " " : " – ") + escH(m.a.team.displayName) + '</div>'
  NOTEON = true; el.classList.add("on")
  clearTimeout(NOTET); NOTET = setTimeout(hideNote, 5000)
}
function hideNote(){ clearTimeout(NOTET); $("note").classList.remove("on"); setTimeout(function(){ NOTEON = false; nextNote() }, 400) }
setTimeout(checkNotes, 3000); setInterval(checkNotes, 60000)
function rowH(m, i){
  var post = m.state === "post", hs = +m.h.score, as = +m.a.score
  var loH = post && hs < as, loA = post && as < hs, pre = m.state === "pre"
  // Spelade matcher behöver ingen status. Live: grön prick och minut ovanför. Kommande: tiden ovanför.
  var when = m.state === "in" ? '<i class="live"></i>' + escH(minuteOf(m.st)) : pre ? escH(sameDay(m.t) ? "" : tomorrow(m.t) ? "i morgon " : dateS(m.t) + " ") + timeS(m.t) : ""
  return '<span class="mrow"' + (i != null ? ' data-mi="' + i + '"' : "") + '><span class="tt">' + (when ? '<span class="mlv">' + when + '</span>' : "") +
    '<span class="tr' + (loH ? " lo" : "") + '"><span class="tn">' + crest(m.h.team) + '<span class="sc">' + (pre ? "" : escH(m.h.score)) + '</span><span class="tm">' + escH(m.h.team.displayName) + '</span></span></span>' +
    '<span class="tr' + (loA ? " lo" : "") + '"><span class="tn">' + crest(m.a.team) + '<span class="sc">' + (pre ? "" : escH(m.a.score)) + '</span><span class="tm">' + escH(m.a.team.displayName) + '</span></span></span></span></span>'
}
var MBYID = {}
// Länkar som skickar vidare till en annan app (t.ex. NYT) lämnar annars en tom webbruta kvar i appen.
// När appen syns igen stängs den rutan, så du kommer tillbaka till där du var.
var EXTW = null
function closeExt(){ if (EXTW){ try { EXTW.close() } catch (e) {} EXTW = null } }
document.addEventListener("visibilitychange", function(){ if (!document.hidden) setTimeout(closeExt, 300) })
window.addEventListener("pageshow", function(){ setTimeout(closeExt, 300) })
window.addEventListener("focus", function(){ setTimeout(closeExt, 300) })
var FBWRAP = false, FBGRP = ""
function rowsH(list){ return list.map(function(m){ MBYID[m.lg + ":" + m.id] = m; var r = rowH(m, m.lg + ":" + m.id); return FBWRAP ? '<div class="p fb" data-grp="' + escH(FBGRP) + '">' + r + '</div>' : r }).join("") }
function listH(){
  ROWS = []
  if (!ALLM) return '<div class="ld"></div>'
  var h = ""
  FBGRP = "Arsenal"
  if (ALLM.ars.length) h += '<div class="sec"><span>Arsenal</span><button class="go" data-season="1">Säsongen</button></div>' + rowsH(ALLM.ars)
  ALLM.comps.forEach(function(c){ FBGRP = c.name; h += '<div class="sec">' + escH(c.name) + '</div>' + rowsH(c.list) })
  return h || '<div class="empty">Inga matcher</div>'
}
function openList(){
  var v = pushView("Matcher", listH()); v.classList.add("mv")
  delete v.dataset.wait
  loadAll().then(function(){ if (v.isConnected){ var y = v.scrollTop; v.innerHTML = listH(); v.scrollTop = y } })
  var poll = setInterval(function(){
    if (!v.isConnected){ clearInterval(poll); return }
    if (!document.hidden) loadAll().then(function(){ if (v.isConnected){ var y = v.scrollTop; v.innerHTML = listH(); v.scrollTop = y } })
  }, 30000)
  v.__refresh = function(){ return loadAll().then(function(){ if (v.isConnected){ v.innerHTML = listH() } }) }
  v.addEventListener("click", function(e){
    if (e.target.closest("[data-season]")){ openSeason(); return }
    var b = e.target.closest("[data-mi]"); if (!b) return
    var m = MBYID[b.dataset.mi]; if (m) openMatch(m)
  })
}
// Arsenals hela säsong i ligan och Champions League: kommande först, sedan spelade
function seasonH(){
  var am = (ALLM && ALLM.all) || [], seen = {}
  am = am.filter(function(m){ if (seen[m.id]) return false; seen[m.id] = 1; return true }).sort(function(a, b){ return a.t - b.t })
  var played = am.filter(function(m){ return m.state === "post" })
  SLAST = played.length ? played[played.length - 1].lg + ":" + played[played.length - 1].id : ""
  return am.length ? rowsH(am) : '<div class="empty">Inga matcher</div>'
}
var SLAST = ""
// Öppnas vid senaste spelade matchen: uppåt äldre, nedåt kommande
function seasonScroll(v){ var r = SLAST && v.querySelector('[data-mi="' + SLAST + '"]'); if (r) v.scrollTop = r.offsetTop - (parseFloat(getComputedStyle(v).paddingTop) || 0) }
function openSeason(){
  var v = pushView("Säsongen", seasonH()); v.classList.add("mv"); delete v.dataset.wait
  seasonScroll(v)
  v.__refresh = function(){ return loadAll().then(function(){ if (v.isConnected){ v.innerHTML = seasonH(); seasonScroll(v) } }) }
  v.addEventListener("click", function(e){
    var b = e.target.closest("[data-mi]"); if (!b) return
    var m = MBYID[b.dataset.mi]; if (m) openMatch(m)
  })
}
function matchH(sum){
  var tm = teamsOf(sum); if (!tm) return '<div class="empty">Ingen matchdata än</div>'
  if (sum.__t) tm.st.__t = sum.__t
  var sh = shotsOf(sum), live = tm.st.type.state === "in"
  var H = tm.h.team.displayName, A = tm.a.team.displayName
  var hid = String(tm.h.team.id), aid = String(tm.a.team.id), core = sum.__core
  var ch = core && core[hid] && core[hid].t, ca = core && core[aid] && core[aid].t
  var real = !!(ch && ca && ch.expectedGoals != null && ca.expectedGoals != null)
  // Varje spelares skott skalas så att de summerar till spelarens riktiga xG
  if (core){
    var px = {}; [hid, aid].forEach(function(id){ var c = core[id]; if (c) for (var k in c.px) px[k] = c.px[k] })
    var ms = {}; sh.forEach(function(x){ ms[x.pid] = (ms[x.pid] || 0) + x.xg })
    sh.forEach(function(x){ if (x.pid in px && ms[x.pid] > 0) x.xg = x.xg * px[x.pid] / ms[x.pid] })
  }
  var xh = 0, xa = 0
  sh.forEach(function(s){ if (s.team === H) xh += s.xg; else xa += s.xg })
  if (real){ xh = ch.expectedGoals; xa = ca.expectedGoals }
  var est = real ? "" : "≈ "
  var col = {}; col[H] = tcol(tm.h.team); col[A] = tcol(tm.a.team)
  // Mätaren: laget som leder får sin färg, det andra är grått
  function row(lab, a, b, va, vb){ var t = va + vb, p = t ? va / t : 0.5
    return '<div class="ks"><div class="kv"><span>' + a + '</span><span>' + lab + '</span><span>' + b + '</span></div><div class="kb">' +
      '<i style="width:' + Math.round(p * 100) + '%;background:' + (va > vb ? col[H] : "var(--pl)") + '"></i><i style="background:' + (vb > va ? col[A] : "var(--pl)") + '"></i></div></div>' }
  var bx = sum.boxscore && sum.boxscore.teams, sw = bx && bx[0] && bx[0].team && bx[0].team.displayName !== H
  function st(n){ var x = statOf(sum, n, 0), y = statOf(sum, n, 1); return sw ? [y, x] : [x, y] }
  var sht = st("totalShots"), son = st("shotsOnTarget"), pos = st("possessionPct")
  var pre = tm.st.type.state === "pre", hs = +tm.h.score, as = +tm.a.score, post = tm.st.type.state === "post"
  function trow(c, sc, lo){ return '<div class="mt' + (lo ? " lo" : "") + '">' + crest(c.team) + '<span class="s">' + (pre ? "" : escH(sc)) + '</span><span class="n">' + escH(c.team.displayName) + '</span></div>' }
  var h = '<div class="mh"><div class="ms">' + (live ? '<i class="live"></i>' : "") + escH(pre ? (sameDay(sum.__t) ? "I dag " : dateS(sum.__t) + " ") + timeS(sum.__t || Date.now()) : minuteOf(tm.st)) + '</div>' +
    trow(tm.h, tm.h.score, post && hs < as) + trow(tm.a, tm.a.score, post && as < hs) + '</div>'
  if (pre) return h
  sh.forEach(function(x, i){ x.i = i }); SHOTS = sh
  if (!MWM){
    h += row("xG", est + nf(xh, 2), est + nf(xa, 2), xh, xa) + row("Skott", sht[0], sht[1], sht[0], sht[1]) + row("Skott på mål", son[0], son[1], son[0], son[1])
    if (real && ch.bigChanceMissed != null) h += row("Missade stora chanser", ch.bigChanceMissed, ca.bigChanceMissed, ch.bigChanceMissed, ca.bigChanceMissed)
    h += row("Bollinnehav", Math.round(pos[0]), Math.round(pos[1]), pos[0], pos[1])
    return h
  }
  // Hjulläget: bara sidan, inget resultat
  if (MSEG < 1 || MSEG > 3) MSEG = 1
  h = ""
  var word = { goal: "Mål", on: "Räddad", off: "Utanför", blk: "Blockerad", post: "Stolpe" }
  var list = sh.slice().reverse()
  if (MSEG === 1) list = list.filter(function(x){ return x.k === "goal" || x.k === "post" || x.xg >= 0.3 })
  var ids = list.map(function(x){ return x.i }); MORDER = ids
  if (MSEG === 3) MSEL = -1
  if (ids.indexOf(MSEL) < 0) MSEL = -1
  var keyOf = function(x){ return x.who + "|" + x.team }
  // Markerat skott eller spelare: allt annat blir grått
  var hit = MSEL >= 0 ? function(x){ return x.i === MSEL } : MPL ? function(x){ return keyOf(x) === MPL } : null
  h += pitchH(list, H, col, hit)
  function dot(k, c){ return '<i class="dot' + (k === "goal" ? " f" : "") + '" style="--tc:' + c + '"></i>' }
  if (MSEG < 3){
    var cur = sh[MSEL]; MPORDER = []
    function crow(x, on, tag){ return '<' + tag + ' class="chr' + (on ? "" : " dim") + '" data-si="' + x.i + '">' + sym(x.k, x.xg, on ? col[x.team] : "var(--pl)") +
      '<span class="x">' + est + nf(x.xg, 2) + '</span><span class="w"><span class="n">' + escH(x.who) + '</span><s>' + word[x.k] + '</s></span><span class="m">' + escH(x.m) + '</span></' + tag + '>' }
    h += '<div class="pgap"></div>'
    h += list.map(function(x){
      var on = !hit || hit(x)
      return crow(x, on, "button")
    }).join("")
    if (!list.length) h += '<div class="empty">' + (MSEG === 1 ? "Inga höjdpunkter än" : "Inga skott än") + '</div>'
  } else {
    var by = {}
    sh.forEach(function(x){ var q = keyOf(x); var o = by[q] || (by[q] = { key: q, who: x.who, team: x.team, xg: 0, n: 0, on: 0, g: 0 }); o.xg += x.xg; o.n++; if (x.k === "on" || x.k === "goal") o.on++; if (x.k === "goal") o.g++ })
    var pl = Object.keys(by).map(function(q){ return by[q] }).sort(function(a, b){ return b.xg - a.xg })
    MPORDER = pl.map(function(o){ return o.key })
    h += '<div class="pgap"></div>' + pl.map(function(o){
      var on = !MPL || MPL === o.key, c = on ? col[o.team] : "var(--pl)"
      return '<button class="chr' + (on ? "" : " dim") + '" data-pl="' + escH(o.key) + '">' + sym(o.g ? "goal" : "", o.xg, c) + '<span class="x">' + est + nf(o.xg, 2) + '</span><span class="w"><span class="n">' + escH(o.who) + '</span>' + (o.g > 1 ? '<s>' + o.g + '</s>' : "") + '</span><span class="m">' + o.n + ' skott</span></button>'
    }).join("")
  }
  return h
}
function openMatch(m){
  if (!m) return
  MSEL = -1; MPL = ""; MWM = false; MSEG = 0
  var v = pushView("Match", '<div class="ld"></div>'); v.classList.add("mv", "wh")
  function paint(top){
    $("barl").textContent = MWM ? ["", "Höjdpunkter", "Alla skott", "Spelare"][MSEG] : ""
    var ob = v.querySelector(".wbox"), y = top ? 0 : ob ? ob.scrollTop : v.scrollTop
    v.innerHTML = MWM ? '<div class="wbox">' + matchH(v.__sum) + '</div>' : matchH(v.__sum)
    var nb = v.querySelector(".wbox"); if (nb) nb.scrollTop = y; else v.scrollTop = y
  }
  function draw(){ paint(); delete v.dataset.wait; if (v.__wheelDots) v.__wheelDots() }
  function load(){
    loadSummary(m).then(function(sum){
      if (!v.isConnected) return
      sum.__t = m.t
      if (m.__core) sum.__core = m.__core
      v.__sum = sum
      var tm = teamsOf(sum)
      if (tm && tm.st.type.state !== "pre" && (!m.__coreT || Date.now() - m.__coreT > 60000)){
        m.__coreT = Date.now()
        var first = !m.__core, done = false
        var finish = function(){ if (done) return; done = true; if (v.isConnected && v.__sum) draw() }
        loadCore(m, [String(tm.h.team.id), String(tm.a.team.id)]).then(function(c){
          m.__core = c; if (v.__sum) v.__sum.__core = c; finish()
        }).catch(finish)
        if (first){ setTimeout(finish, 5000); return }   // första gången: visa inget förrän allt finns
      }
      draw()
    }).catch(function(){ if (v.isConnected && !v.__sum) v.innerHTML = '<div class="empty">Når inte matchdatan</div>' })
  }
  load()
  v.__refresh = function(){ m.__coreT = 0; load() }
  clearInterval(MPOLL)
  MPOLL = setInterval(function(){ if (!v.isConnected){ clearInterval(MPOLL); return } if (!document.hidden && m.state !== "post") load() }, 20000)
  function re(){ paint(); wheelDots() }
  // Hjulet: medurs framåt i tiden, ett hack per chans. Under Spelare: en spelare per hack.
  // Tryck på lilla hjulet: hjulläget. En sida i taget ovanför hjulet: höjdpunkter, alla skott, spelare.
  // Tryck i mitten igen: tillbaka till resultatet.
  v.__wheelOpen = function(){
    if (!v.__sum || !teamsOf(v.__sum) || teamsOf(v.__sum).st.type.state === "pre") return
    MWM = true; MSEG = 1; MSEL = -1; MPL = ""
    WCNT = 0; v.classList.add("wm"); paint(true); setTop(); wheelDots()
  }
  v.__wheelClose = function(){
    MWM = false; MSEL = -1; MPL = ""
    v.classList.remove("wm"); paint(true); setTop()
  }
  // Hjulet hoppar mellan sidorna, varje sida visas från toppen: Höjdpunkter, Alla skott, Spelare, och runt igen.
  // Hjulet rullar aldrig. Långa listor rullar man med fingret.
  v.__wheel = function(dir){
    if (!MWM) return
    MSEG = ((MSEG - 1 + dir + 3) % 3) + 1; MSEL = -1; MPL = ""
    paint(true); WCNT += dir; wheelDots(); tick(.35)
  }
  // Tolv prickar som en klocka, precis som i flödet
  function wheelDots(){
    var w = $("wheel"), dots = w.querySelectorAll(".rd")
    if (dots.length !== 12){ dots.forEach(function(d){ d.remove() }); for (var i = 0; i < 12; i++){ var a = -Math.PI / 2 + 2 * Math.PI * i / 12, d = document.createElement("span"); d.className = "rd"; d.style.left = (105 + 96 * Math.cos(a) - 2.5) + "px"; d.style.top = (105 + 96 * Math.sin(a) - 2.5) + "px"; $("rds").appendChild(d) } dots = w.querySelectorAll(".rd") }
    var at = ((WCNT % 12) + 12) % 12
    dots.forEach(function(d, k){ d.classList.toggle("c", k === at); d.classList.toggle("r", false) })
  }
  v.__wheelDots = wheelDots
  setTop()
  v.addEventListener("click", function(e){
    if (!v.__sum) return
    var b = e.target.closest("[data-mseg]"); if (b){ MSEG = parseInt(b.dataset.mseg); MPL = ""; MSEL = -1; re(); return }
    b = e.target.closest("[data-si]"); if (b){
      var i = +b.getAttribute("data-si")
      if (MSEG === 3){ var x = SHOTS[i]; if (x){ var q = x.who + "|" + x.team; MPL = MPL === q ? "" : q } }
      else MSEL = MSEL === i ? -1 : i
      re(); return
    }
    b = e.target.closest("[data-pl]"); if (b){ MPL = MPL === b.dataset.pl ? "" : b.dataset.pl; re() }
  })
}
// Överst: sök, sparat och personerna i flödet, senast aktiv först. Tryck på en person och flödet blir bara hens. Tryck igen och allt är tillbaka.
var WHO = null, STASH = null
function peH(d){
  var seen = {}, L = []
  d.posts.forEach(function(p){ if (!p.repost && p.did !== d.me && !seen[p.did] && L.length < 24){ seen[p.did] = 1; L.push(p) } })
  function ic(k, path){ return '<button ' + k + '><i class="pa">' + '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' + path + '</svg></i></button>' }
  return '<div class="pe">' + ic('data-sok="1" aria-label="Sök"', '<circle cx="11" cy="11" r="5.5"/><path d="M15.2 15.2 19 19"/>') + ic('data-sparat="1" aria-label="Sparat"', '<path d="M7.5 5h9v14L12 15.5 7.5 19z"/>') +
    L.map(function(p){ return '<button data-who="' + escH(p.did) + '"' + (window.__ny && window.__ny(p.did, p.ts) ? ' class="ny"' : '') + '><i class="pa"' + bg(p.avatar) + '></i><span>' + escH(p.name.split(" ")[0]) + '</span></button>' }).join("") + '</div>'
}
function whoMark(){ var r = SECV.bsky.querySelector(".pe"); if (!r) return; r.classList.toggle("val", !!WHO); r.querySelectorAll("[data-who]").forEach(function(b){ b.classList.toggle("on", b.dataset.who === WHO) }) }
function efter(r){ var x = []; while (r.nextSibling){ x.push(r.nextSibling); r.nextSibling.remove() } return x }
function closeWho(){
  if (!WHO) return
  var r = SECV.bsky.querySelector(".pe"); efter(r); STASH.forEach(function(x){ r.parentNode.appendChild(x) }); WHO = STASH = null; whoMark(); CUR = 0; ring()
}
function openWho(did){
  if (WHO === did){ closeWho(); return }
  var v = SECV.bsky, r = v.querySelector(".pe"), x = efter(r); if (!WHO) STASH = x
  var wb = r.querySelector('[data-who="' + did.replace(/"/g, "") + '"]'); if (wb) wb.classList.remove("ny"); window.__sett(did)
  WHO = did; whoMark(); v.scrollTop = 0; v.insertAdjacentHTML("beforeend", LDH); CUR = 0; ring(); send("who:" + did)
}
function fillWho(d){
  if (WHO !== d.did) return
  var v = SECV.bsky, r = v.querySelector(".pe"); efter(r)
  v.insertAdjacentHTML("beforeend", d.posts.map(function(p){ return postH(p) }).join("") || '<div class="empty">Inga inlägg</div>'); glid(v); ring()
}
function glid(v){ Array.prototype.slice.call(v.querySelectorAll(".p, .akt, .empty"), 0, 12).forEach(function(el, k){ el.style.animationDelay = k * 18 + "ms"; el.classList.add("in") }) }
function openSok(){
  var v = pushView("Sök", '<input class="sok" type="search" enterkeyhint="search" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" placeholder="Sök"><div class="ut"></div>'); delete v.dataset.wait
  var i = v.querySelector("input"), ut = v.querySelector(".ut"), t = 0, n = 0
  i.focus({ preventScroll: true })
  i.addEventListener("keydown", function(e){ if (e.key === "Enter") i.blur() })
  v.addEventListener("touchmove", function(){ if (document.activeElement === i) i.blur() }, { passive: true })
  i.addEventListener("input", function(){
    clearTimeout(t); var q = i.value.trim(), k = ++n
    if (q.length < 2){ ut.innerHTML = ""; return }
    t = setTimeout(function(){
      window.__run("sok:" + q).then(function(d){
        if (k !== n || !v.isConnected) return
        ut.innerHTML = d.actors.map(function(a){ know(a); return '<button class="akt" data-profile="' + escH(a.did) + '">' + dotH(a.avatar) + '<span>' + escH(a.name) + '</span><span class="ha">@' + escH(a.handle) + '</span></button>' }).join("") + d.posts.map(function(p){ return postH(p) }).join("") || '<div class="empty">Inga träffar</div>'
        glid(ut)
      }).catch(function(e){ if (k === n) ut.innerHTML = '<div class="empty">' + escH(e.message) + '</div>' })
    }, 320)
  })
}
function openSparat(){
  var L = window.__savedPosts(), v = pushView("Sparat", L.map(function(p){ return postH(p) }).join("") || '<div class="empty">Inget sparat</div>'); delete v.dataset.wait; v.classList.add("sparat"); glid(v)
}
function show(d){
  if (d.unsaved) document.querySelectorAll('.view.sparat .p[data-uri="' + d.unsaved.replace(/"/g, "") + '"]').forEach(fold)
  if (d.view === "who"){ fillWho(d); return }
  if (d.toast) toast(d.toast)
  // Dolt: inlägget försvinner direkt där det syns
  if (d.hide) document.querySelectorAll('.p[data-uri="' + d.hide.replace(/"/g, "") + '"]').forEach(fold)
  if (PSPIN && STACK.length === 1 && !d.more && !d.__cached && d.view === "feed" && SECTION === "bsky"){ nytt(d); return }
  if (PSPIN && d.view === "explore" && SECTION === "explore"){
    var fu = {}; SECV.explore.querySelectorAll(".p").forEach(function(x){ fu[x.dataset.uri] = 1 })
    var fn = 0; d.groups.forEach(function(g){ g.posts.forEach(function(p){ if (!fu[p.uri]) fn++ }) })
    SECV.explore.__drawn = true; svar(fn, null)
  } else if (d.view !== "thread" && !d.more && !d.__cached) pullDone()
  if (d.view === "explore"){ drawExplore(d); return }
  if (d.view === "thread"){ fillThread(d); return }
  if (!d.view){ LOADING = false; return }
  if ((d.view === "post" || d.view === "profile") && !d.more && SKIP > 0){ SKIP--; LOADING = false; return }
  var v = current().el
  delete v.dataset.wait
  $("knob").style.opacity = ""
  var sw = v
  if (d.view === "feed" && sw.dataset.swap && !d.more){
    var from = sw.dataset.swap; delete sw.dataset.swap
    sw.classList.add("drag"); sw.style.transform = "translateX(" + (from * 40) + "%)"; sw.style.opacity = "0"
    sw.offsetWidth
    sw.classList.remove("drag"); sw.style.transform = ""; sw.style.opacity = ""
  }
  if (d.view === "feed"){
    v = SECV.bsky || v
    // Sparad kopia visas direkt vid start. Den riktiga ersätter den bara om man inte hunnit röra listan.
    if (!d.more && !d.__cached){ try { localStorage.setItem("swr:feed2", JSON.stringify(Object.assign({}, d, { sedan: null }))) } catch (e) {} }
    if (!d.more && !d.__cached && v.__fromCache){ v.__fromCache = false; if (hasMoved("bsky")){ LOADING = false; return } }
    if (d.__cached) v.__fromCache = true
    // Samma inlägg som redan visas: rör ingenting, så blinkar inget
    var key = d.posts.map(function(p){ return p.uri + ":" + p.replies }).join("|") + (d.sedan ? "|s" + d.sedan.posts[0].uri : "")
    if (!d.more && v.__key === key){ closeWho(); LOADING = false; return }
    if (!d.more) v.__key = key
    var h = "", dub = {}
    if (!d.more){
      WHO = STASH = null; h = peH(d)
      // Medan du var borta: de tre mest diskuterade, sedan flödet som vanligt utan dem
      if (d.sedan){ h += '<div class="sec">Medan du var borta, ' + escH(d.sedan.label) + '</div>' + d.sedan.posts.map(function(p){ dub[p.uri] = 1; return postH(p) }).join("") + '<div class="sec">Senaste</div>' }
    }
    d.posts.forEach(function(p, i){ if (dub[p.uri]) return; if (i === d.seenAt && i > 0) h += '<div class="caught">Du är ikapp</div>'; h += postH(p) })
    if (!d.end) h += '<div class="ld more" data-more="feed"></div>'
    if (d.more && WHO){ STASH = STASH.filter(function(x){ return !(x.dataset && x.dataset.more) }); var tp = document.createElement("div"); tp.innerHTML = h; STASH = STASH.concat(Array.prototype.slice.call(tp.childNodes)) }
    else if (d.more){ var m = v.querySelector("[data-more]"); if (m) m.remove(); v.insertAdjacentHTML("beforeend", h) }
    else { v.innerHTML = h || '<div class="empty">Inget i flödet</div>'; v.scrollTop = 0; stagger(v); if (SECTION === "bsky") CUR = 0 }
    if (SECTION === "bsky"){ if (WB && !d.more) render(); else { if (WB) mark(); ring() } }
  } else if (d.view === "post"){
    var h = (d.parents || []).map(function(p){ return postH(p) }).join("") + postH(d.post, true)
    if (d.replies.length) h += '<div class="sec">Svar</div>' + d.replies.map(function(p){ return postH(p) }).join("")
    var redan = !!v.querySelector(".p.big"), y0 = v.scrollTop
    v.innerHTML = h
    var big = v.querySelector(".p.big")
    // Hör inlägget till en tråd ligger det tidigare ovanför, men man landar på det man tryckte på
    if (big && (d.parents || []).length && y0 < 4){
      var ps = getComputedStyle(v), mal = big.offsetTop + parseFloat(getComputedStyle(big).paddingTop) - parseFloat(ps.paddingTop), fattas = v.clientHeight - (v.scrollHeight - mal)
      if (fattas > 0) v.style.paddingBottom = parseFloat(ps.paddingBottom) + fattas + "px"
      v.scrollTop = mal
    }
    if (redan && !v.__drawn){ v.__drawn = true; for (var nx = big && big.nextElementSibling, kk = 0; nx && kk < 12; nx = nx.nextElementSibling, kk++){ nx.style.animationDelay = kk * 18 + "ms"; nx.classList.add("in") } }
    else stagger(v)
  } else if (d.view === "profile"){
    var h = ""
    if (!d.more && d.profile) h += '<div class="prof"><span class="av"' + bg(d.profile.avatar) + '></span><div class="n">' + escH(d.profile.name) + '</div>' +
      '<div class="h">@' + escH(d.profile.handle) + '</div>' + (d.profile.bio ? '<div class="b">' + escH(d.profile.bio) + '</div>' : '') +
      '<div class="s">' + d.profile.follows + ' följer, ' + d.profile.followers + ' följare</div></div>'
    h += d.posts.map(function(p){ return postH(p) }).join("")
    if (!d.end) h += '<div class="ld more" data-more="profile:' + escH(d.actor) + '"></div>'
    if (d.more){ var m = v.querySelector("[data-more]"); if (m) m.remove(); v.insertAdjacentHTML("beforeend", h) }
    else { v.innerHTML = h; stagger(v) }
  }
  LOADING = false
}

// Ladda mer när man närmar sig slutet
document.addEventListener("scroll", function(e){
  var v = e.target
  if (!v.classList || !v.classList.contains("view") || LOADING) return
  if (v.scrollTop + v.clientHeight > v.scrollHeight - 1200){
    var m = v.querySelector("[data-more]")
    if (m){ var k = m.dataset.more; LOADING = true; send(k === "feed" ? "more" : "pmore:" + k.slice(8)) }
  }
}, true)

;["selectstart", "contextmenu"].forEach(function(k){ document.addEventListener(k, function(e){ if (!(e.target.closest && e.target.closest("input"))) e.preventDefault() }) })
// Håll in ett inlägg: det lyfter, resten blir oskarpt, valen ligger direkt under
function lift(p, dela){
  var ms = window.getSelection && getSelection(); if (ms && ms.removeAllRanges) ms.removeAllRanges()
  HELD = p.dataset.uri; var H = innerHeight, b = $("sheet").firstElementChild
  Array.prototype.forEach.call(current().el.querySelectorAll(".p,.sec,.caught,.pe,.prof"), function(x){ if (x === p) return; var r = x.getBoundingClientRect(); if (r.bottom > 0 && r.top < H) x.classList.add("bl") })
  p.classList.add("up"); document.body.classList.add("lyft")
  var y = p.getBoundingClientRect().bottom + 2, mx = H - 110
  b.classList.toggle("bg", y > mx); b.style.top = Math.min(y, mx) + "px"
  var k = window.__saved && window.__saved(HELD)
  b.innerHTML = (dela ? [["share", "Skicka"], ["kopiera", "Kopiera länk"], ["bsky", "Öppna i Bluesky"]] : [k ? ["unsave", "Ta bort"] : ["save", "Spara"], ["share", "Dela"], ["hide", "Dölj sådana här"]])
    .map(function(x){ return '<button class="opt" data-o="' + x[0] + '">' + x[1] + '</button>' }).join(""); b.offsetWidth
  $("sheet").classList.add("open"); tick(.3)
}
function unlift(){ $("sheet").classList.remove("open"); document.body.classList.remove("lyft"); document.querySelectorAll(".bl,.up").forEach(function(x){ x.classList.remove("bl", "up") }) }
// Försvinner mjukt: höjden går ihop
function fold(el){ el.style.height = el.offsetHeight + "px"; el.style.overflow = "hidden"; el.style.transition = "height .36s cubic-bezier(.32,.72,0,1),opacity .2s,padding .36s"; el.offsetWidth; el.style.height = el.style.paddingTop = el.style.paddingBottom = "0px"; el.style.opacity = 0; setTimeout(function(){ el.remove(); if (WB){ CUR = Math.min(CUR, stops().length - 1); mark(); ring() } }, 380) }
var ht = null, moved = false, justHeld = false
document.addEventListener("touchstart", function(e){
  var p = e.target.closest(".p"); moved = false
  if (!p) return
  p.classList.add("hold")
  ht = setTimeout(function(){ p.classList.remove("hold"); justHeld = true; lift(p) }, 400)
}, {passive:true})
document.addEventListener("touchmove", function(){ moved = true; clearTimeout(ht); document.querySelectorAll(".hold").forEach(function(x){ x.classList.remove("hold") }) }, {passive:true})
document.addEventListener("touchend", function(){
  clearTimeout(ht); document.querySelectorAll(".hold").forEach(function(x){ x.classList.remove("hold") })
  if (justHeld) setTimeout(function(){ justHeld = false }, 350)   // om telefonen inte skickar något klick alls
})

document.addEventListener("click", function(e){
  if (e.target.closest("#hap")) return   // vibrationen är ett låtsasklick, inte ett tryck
  if (justHeld || DRAGGED){ justHeld = false; DRAGGED = false; e.preventDefault(); return }   // klicket som följer direkt på håll-in
  if ($("sheet").classList.contains("open")){
    var o = e.target.closest("[data-o]")
    unlift()
    if (o && HELD){ if (o.dataset.o === "bsky") extOpen(window.__link(HELD)); else send(o.dataset.o + ":" + HELD) }
    HELD = null
    e.preventDefault(); return
  }
  if (e.target.closest("#topbtn")){ toTop(); return }
  var nb = e.target.closest("#note"); if (nb){ hideNote(); var nm = MBYID[nb.dataset.mi]; if (nm) openMatch(nm); return }
  var sb = e.target.closest("[data-sec]"); if (sb){ setSection(sb.dataset.sec); return }
  if (STACK.length === 1){
    var fl = e.target.closest("[data-fall]"); if (fl){ UTF[fl.dataset.fall] = fl.closest(".p").classList.toggle("utf"); return }
    var mb = e.target.closest("[data-mi]"); if (mb){ var mm = MBYID[mb.dataset.mi]; if (mm) openMatch(mm); return }
    if (e.target.closest("[data-season]")){ openSeason(); return }
  }
  if (e.target.closest("#lb")){ if (IMGV) IMGV.close(); return }
  if ((b = e.target.closest("[data-play]"))){ playVideo(b); return }
  if ((b = e.target.closest("[data-full]"))){ IMGV.open(b); return }
  if (e.target.closest("#back")){ popView(); return }
  var b
  if ((b = e.target.closest("[data-open]"))){
    // Webbappen: öppna i samma tryck, annars blir appen en tom sida när man kommer tillbaka
    if (location.protocol.indexOf("http") === 0){ extOpen(b.dataset.open); return }
    send("open:" + b.dataset.open); return
  }
  if ((b = e.target.closest("[data-profile]"))){ openProfile(b.dataset.profile); return }
  if ((b = e.target.closest("[data-isar]"))){ b.closest(".p").classList.toggle("isar"); return }
  if ((b = e.target.closest("[data-hel]"))){
    var tr = b.closest(".p").querySelector(".trad"); tr.insertAdjacentHTML("beforeend", TRAD[b.dataset.hel].slice(3).map(function(x, i){ return partH(x, i + 4).replace('class="part"', 'class="part in"') }).join("")); b.remove(); return
  }
  if (e.target.closest("[data-sok]")){ openSok(); return }
  if (e.target.closest("[data-sparat]")){ openSparat(); return }
  if ((b = e.target.closest("[data-who]"))){ openWho(b.dataset.who); return }
  // Citat och inlägg man svarar på: tryck öppnar själva inlägget
  if ((b = e.target.closest(".q"))){ openPost(b.dataset.post); return }
  if ((b = e.target.closest("[data-mthr]"))){ moreThr(b.dataset.mthr); return }
  if ((b = e.target.closest("[data-post]"))){ openPost(b.dataset.post); return }
  if ((b = e.target.closest(".p")) && !b.classList.contains("big")){ if (!b.classList.contains("fb")){ toggleThr(b); return } openPost(b.dataset.uri); return }
})

// Länkar öppnas ovanpå appen. I en app på hemskärmen gör iPhone det med vanliga länkar i samma fönster, medan nya fönster kan hamna i Safari.
function extOpen(u){
  if (!navigator.standalone){ EXTW = window.open(u, "_blank"); return }
  var a = document.createElement("a"); a.href = u; a.rel = "noreferrer"; document.body.appendChild(a); a.click(); a.remove()
}
// ----- Klick som på en gammal iPod -----
var AC = null, CLICK = null
function audioOn(){
  try {
    if (!AC){
      AC = new (window.AudioContext || window.webkitAudioContext)()
      var n = Math.floor(AC.sampleRate * 0.004)
      CLICK = AC.createBuffer(1, n, AC.sampleRate)
      var d = CLICK.getChannelData(0)
      for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 5)
    }
    if (AC.state === "suspended") AC.resume()
  } catch (e) {}
}
// Ett litet tryck i handen. Fungerar i nyare iOS, annars händer inget.
function haptic(){ try { $("hap").click() } catch (e) {} }
function tick(level){
  haptic()
  try {
    if (!AC || !CLICK) return
    var src = AC.createBufferSource(), hp = AC.createBiquadFilter(), g = AC.createGain()
    src.buffer = CLICK; hp.type = "highpass"; hp.frequency.value = 2500; g.gain.value = level || 0.35
    src.connect(hp); hp.connect(g); g.connect(AC.destination); src.start()
  } catch (e) {}
}

// Ett mjukt plopp: kort ton som faller i höjd
function plopp(){
  try {
    if (!AC) return
    var o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime
    o.type = "sine"; o.frequency.setValueAtTime(620, t); o.frequency.exponentialRampToValueAtTime(240, t + .09)
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.22, t + .008); g.gain.exponentialRampToValueAtTime(.001, t + .14)
    o.connect(g); g.connect(AC.destination); o.start(t); o.stop(t + .16)
  } catch (e) {}
}
// Dra ner i toppen (eller snurra bakåt förbi första inlägget) för att ladda om
var PULLD = 0, ARMED = false, PV = null, PULLRAW = 0
function pv(){ return PV || rootV() }
// Hjulet bakåt förbi toppen: innehållet glider ner trögt, som när man drar med fingret
function pullDot(raw){ PULLRAW = Math.max(0, raw); pullTo(Math.round(110 * (1 - Math.exp(-PULLRAW / 150))), false) }
function pullTo(px, dotOnly){
  PVY = null; PSPIN = false
  var v = pv(), d = $("pull"), arm = px >= 64, t = Math.min(1, px / 64)
  PULLD = px; clearTimeout(PT)
  if (!dotOnly){ v.classList.remove("spring"); v.style.transition = "none"; v.style.transform = px ? "translateY(" + (px * (WB && !FING ? .2 : .4)).toFixed(1) + "px)" : "" }
  // Samma som i A Record: en prick växer, delar sig i fyra och snurrar med draget
  d.className = "drar"; d.style.opacity = Math.min(1, px / 12)
  d.style.setProperty("--s", Math.min(1, .36 + t * 1.6).toFixed(3))
  d.style.setProperty("--q", (1 - Math.pow(Math.max(0, (t - .3) / .7), 1.5)).toFixed(3))
  PR = px * 2.7; d.style.setProperty("--r", PR.toFixed(1) + "deg")
  if (arm !== ARMED){ ARMED = arm; if (arm) tick(.5) }
}
// Släppt: de fyra snurrar vidare med farten, går ihop och blir en liten prick
var PR = 0
function ihop(d){ PR += 200; d.style.setProperty("--r", PR.toFixed(1) + "deg"); d.style.setProperty("--q", 1); d.style.setProperty("--s", .42) }
var FING = false, PT = 0, PSTART = 0, PSPIN = false
function pullRelease(){
  var v = pv(), d = $("pull"), go = ARMED, sub = PV && PV !== rootV() ? PV : null
  v.style.transition = ""; v.classList.add("spring"); v.style.transform = go ? "translateY(22px)" : ""; if (go) PVY = v
  PULLD = 0; ARMED = false; PULLRAW = 0
  if (go){
    plopp(); PSPIN = true; PSTART = Date.now(); d.className = "ladd"; ihop(d); clearTimeout(PT); PT = setTimeout(pullDone, 9000)
    if (!sub) rootV().__drawn = false
    if (sub){ if (sub.__refresh) sub.__refresh() }
    else if (SECTION === "explore") send("explore")
    else if (SECTION === "fotboll") loadPL().then(function(){ swrSet("pl", PL); drawFoot(true) }).catch(function(){}).then(pullDone)
    else { LOADING = true; send("feed") }
  } else pullHide()
  if (!go) setTimeout(function(){ v.classList.remove("spring") }, 600)
  return go
}
// Klart: de fyra går ihop till en igen och försvinner. Snurrar alltid minst ett helt varv så att det aldrig blinkar till.
function pullDone(){
  if (!PSPIN) return
  PSPIN = false; clearTimeout(PT); PT = setTimeout(function(){ pullUpp(); pullHide() }, Math.max(0, 700 - (Date.now() - PSTART)))
}
var PVY = null
// Pricken lämnar över till texten, texten glider vidare, och innehållet kommer i samma rörelse
function svar(n, gor){
  var kvar = Math.max(0, 700 - (Date.now() - PSTART)); clearTimeout(PT)
  setTimeout(function(){
    if (!PSPIN){ if (gor) gor(); return }
    PSPIN = false
    var d = $("pull"), t = $("ptx"); d.className = ""; d.style.opacity = 0
    t.textContent = n ? (n >= 50 ? "50+" : n) + (n === 1 ? " ny" : " nya") : "Inget nytt"
    t.animate([{ opacity: 0, transform: "translateY(9px)", filter: "blur(3px)" }, { opacity: 1, transform: "none", filter: "blur(0px)" }], { duration: 480, easing: "cubic-bezier(.2,.7,.2,1)", fill: "forwards" })
    PT = setTimeout(function(){
      t.animate([{ opacity: 1, transform: "none", filter: "blur(0px)" }, { opacity: 0, transform: "translateY(-9px)", filter: "blur(3px)" }], { duration: 380, easing: "cubic-bezier(.4,0,.6,1)", fill: "forwards" })
      pullUpp(); pullHide(); if (gor) gor()
    }, n ? 1150 : 1000)
  }, kvar)
}
// Nya inlägg efter en uppdatering. Det man såg glider ner, de nya kommer fram ovanför, allt med en rörelse.
function nytt(d){
  var v = SECV.bsky, known = {}, n = 0
  v.querySelectorAll(".p").forEach(function(x){ known[x.dataset.uri] = 1 })
  ;(STASH || []).forEach(function(x){ if (x.dataset && x.dataset.uri) known[x.dataset.uri] = 1 })
  while (n < d.posts.length && !known[d.posts[n].uri]) n++
  svar(n, function(){
    if (WHO) closeWho()
    // Samma inlägg före och efter, mätt i själva listan så att pågående rörelser inte stör
    var y = v.scrollTop, same = v.__key, kand = Array.prototype.filter.call(v.querySelectorAll(".p"), function(x){ return x.offsetTop + x.offsetHeight > y + 66 && d.posts.some(function(p){ return p.uri === x.dataset.uri }) })
    var ref = kand.filter(function(x){ return x.offsetTop >= y + 46 })[0] || kand[0], uri = ref && ref.dataset.uri, a = ref && ref.offsetTop
    if (ref) v.__drawn = true
    show(d)
    if (!ref || v.__key === same) return
    var b = Array.prototype.filter.call(v.querySelectorAll(".p"), function(x){ return x.dataset.uri === uri }).pop(); if (!b) return
    var dy = b.offsetTop - a
    if (y > 40){ v.scrollTop = y + dy; OWN = v.scrollTop; CUR = topIdx(); if (WB) mark(); ring(); return }
    if (dy < 2) return
    var pe = v.querySelector(".pe"), nya = true, T = { duration: 640, easing: "cubic-bezier(.32,.72,0,1)" }; if (pe) pe.classList.add("tack")
    for (var x = pe ? pe.nextElementSibling : v.firstElementChild; x; x = x.nextElementSibling){
      if (x === b) nya = false
      if (x.getBoundingClientRect().top > innerHeight + dy) break
      x.animate([{ transform: "translateY(" + -dy + "px)" }, { transform: "none" }], T)
      if (nya) x.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 520, easing: "ease-out" })
    }
    setTimeout(function(){ if (pe) pe.classList.remove("tack") }, 660)
  })
}
function pullUpp(){ var v = PVY; PVY = null; if (!v) return; v.classList.add("spring"); v.style.transform = ""; setTimeout(function(){ if (!PVY) v.classList.remove("spring") }, 600) }
function pullHide(){
  var d = $("pull"); if (d.className === "drar") ihop(d); d.className = ""; d.style.opacity = 0
}
;(function(){
  var y0 = null, x0 = 0, on = false
  document.addEventListener("touchstart", function(e){
    y0 = null; on = false; PV = null
    var cv = current().el
    if ((STACK.length > 1 && !cv.__refresh) || e.touches.length > 1 || (LOADING && STACK.length === 1) || e.target.closest("#wheel") || $("sheet").classList.contains("open")) return
    if (cv.scrollTop > 1) return
    PV = cv
    y0 = e.touches[0].clientY; x0 = e.touches[0].clientX
  }, {passive:true})
  document.addEventListener("touchmove", function(e){
    if (y0 === null) return
    var t = e.touches[0], dy = t.clientY - y0, dx = t.clientX - x0
    if (!on){
      // Ta rörelsen direkt när den går neråt, annars hinner telefonens egen studs före och släpper den aldrig
      if (dy > 0 && dy >= Math.abs(dx) && e.cancelable) e.preventDefault()
      if (Math.abs(dy) < 6 && Math.abs(dx) < 6) return
      if (dy <= 0 || Math.abs(dx) > dy){ y0 = null; return }
      on = true; DRAGGED = true; y0 = t.clientY; dy = 0; FING = true
      clearTimeout(ht); document.querySelectorAll(".hold").forEach(function(x){ x.classList.remove("hold") })
    }
    e.preventDefault()
    pullTo(Math.max(0, 110 * (1 - Math.exp(-dy / 150))))   // drar tyngre ju längre ner
  }, {passive:false})
  function slut(){
    if (on){ FING = false; pullRelease(); setTimeout(function(){ DRAGGED = false }, 400) }
    y0 = null; on = false
  }
  document.addEventListener("touchend", slut); document.addEventListener("touchcancel", slut)
})()

// ----- Hjulet: ett hack är ett inlägg. Långa inlägg scrollas först igenom. -----
var WB = false, CUR = 0, OFF = 0
function rootV(){ return STACK[0].el }
// Hjulet stegar också genom svaren: samtalen och de utfällda
function stops(){ return Array.prototype.slice.call(rootV().querySelectorAll(".p, .caught, .cv .ri:not(.all), .acc.open .ri:not(.all)")) }
// Listan ligger kvar när hjulet öppnas och stängs. Inget byts ut, så inget kan flytta sig i höjd.
function edge(){ var v = rootV(); return v.getBoundingClientRect().top + (parseFloat(getComputedStyle(v).paddingTop) || 0) }
// Där innehållet börjar. I Explorer hör rubriken till första inlägget under den.
function headOf(el){ var s = el.previousElementSibling, h = null; if (!el.classList.contains("p")) return null; while (s && (s.classList.contains("sec") || s.classList.contains("pe"))){ h = s; s = s.previousElementSibling } return h }
function offOf(el){ var h = headOf(el); if (h) return h.getBoundingClientRect().top - edge() + (h.classList.contains("pe") ? 52 : 0); return el.getBoundingClientRect().top + (parseFloat(getComputedStyle(el).paddingTop) || 0) - edge() }
// Där inläggets egen del slutar, innan svaren tar vid
function endOf(el){ var x = el.classList.contains("p") && el.querySelector(":scope > .cv .ri, :scope > .acc.open .ri"); return x ? x.getBoundingClientRect().top : el.getBoundingClientRect().bottom }
function topIdx(){ var all = stops(), e = edge() + 40, i = 0; while (i < all.length - 1 && endOf(all[i]) <= e) i++; return i }
// Det översta läses. Högst tre saker till syns under, nedtonade. Resten väntar.
var MARKED = [], OWN = -1
function unmark(){ MARKED.forEach(function(x){ x.classList.remove("wn", "wx") }); MARKED = [] }
function mark(){
  document.body.classList.toggle("topp", rootV().scrollTop < 30)
  var all = stops(), el = all[CUR], now = [], nx = all[CUR + 1]; if (!el){ unmark(); return }
  var lim = el.classList.contains("fb") ? 12 : el.classList.contains("p") && nx && nx.classList.contains("ri") ? 3 : 2
  for (var i = CUR + 1; i < Math.min(all.length, CUR + 14); i++){
    var c = i - CUR <= lim ? "wn" : "wx", h = headOf(all[i])
    now.push([all[i], c]); if (h) for (; h !== all[i]; h = h.nextElementSibling) now.push([h, c])
  }
  var els = now.map(function(x){ return x[0] })
  MARKED.forEach(function(x){ if (els.indexOf(x) < 0) x.classList.remove("wn", "wx") })
  now.forEach(function(x){ x[0].classList.toggle("wn", x[1] === "wn"); x[0].classList.toggle("wx", x[1] === "wx") })
  MARKED = els
}
function render(){
  var all = stops(), el = all[CUR], v = rootV()
  document.body.classList.add("steg")   // inläggen byts direkt, ingen toning mellan dem
  if (el){ v.scrollTop += offOf(el); OWN = v.scrollTop }
  mark(); ring()
  if (CUR >= all.length - 4 && !LOADING){ var m = v.querySelector("[data-more]"); if (m){ LOADING = true; send("more") } }
}
function goTo(i){ CUR = Math.max(0, Math.min(stops().length - 1, i)); render() }
// Långa inlägg kan man rulla med fingret medan hjulet är öppet. Hjulet fortsätter därifrån.
var SRAF = 0
// Sidan får aldrig ligga snett i sidled
document.addEventListener("scroll", function(e){ var v = e.target; if (v.classList && v.classList.contains("view") && v.scrollLeft) v.scrollLeft = 0 }, true)
document.addEventListener("scroll", function(e){
  var v = e.target; if (STACK.length !== 1 || v !== rootV()) return
  if (!WB){ if (v.classList.contains("room")) unroom(v); return }
  if (Math.abs(v.scrollTop - OWN) < 2 || SRAF) return
  SRAF = requestAnimationFrame(function(){ SRAF = 0; if (!WB) return; var i = topIdx(); document.body.classList.toggle("topp", v.scrollTop < 30); if (i !== CUR){ CUR = i; mark(); ring() } })
}, true)
// Plats under sista inlägget så att det når toppen. Tas bort först när det inte märks.
function unroom(v){
  var y = v.scrollTop, full = v.scrollHeight, p = parseFloat(getComputedStyle(v).paddingBottom)
  // 150 räcker alltid för den vanliga bottenmarginalen
  if (y + v.clientHeight <= full - p + 110) v.classList.remove("room")
}
function step(dir){
  var all = stops(); if (!all[CUR]) return
  // Ett klick är alltid ett inlägg eller ett svar
  if (dir > 0){
    if (CUR + 1 >= all.length) return
    goTo(CUR + 1)
  } else {
    if (offOf(all[CUR]) < -8) goTo(CUR)   // mitt i ett inlägg: först till dess början
    else if (CUR === 0) return
    else goTo(CUR - 1)
  }
  tick(all[CUR].classList.contains("caught") ? .7 : .35)
}
// I ändarna blir hjulet trögt: prickarna vrids med allt mindre och fjädrar tillbaka när man släpper
// Prickarna följer fingret utan att rycka tillbaka vid hacken, och glider vidare en bit när man släpper.
var TW = 0, ROT = 0, RMAL = 0, RBAS = 0, RTAU = 45, RRAF = 0, RT = 0
function rull(mal, tau){ RMAL = mal; RTAU = tau; if (!RRAF){ RT = performance.now(); RRAF = requestAnimationFrame(rullF) } }
function rullF(t){
  var dt = Math.min(40, Math.max(1, t - RT)); RT = t
  ROT += (RMAL - ROT) * (1 - Math.exp(-dt / RTAU))
  if (Math.abs(RMAL - ROT) < .03) ROT = RMAL
  $("rds").style.rotate = ROT.toFixed(2) + "deg"
  RRAF = ROT === RMAL ? 0 : requestAnimationFrame(rullF)
}
// Ringen följer med en bit i början och stannar sedan mjukt. Aldrig längre än till nästa prick (30 grader), hur långt man än snurrar.
var GREPP = 0, GT = 0
function turn(d){ clearTimeout(GT); GREPP += d; RBAS = Math.sign(GREPP) * 18 * (1 - Math.exp(-Math.abs(GREPP) / 70)); rull(RBAS, 45) }
// Släppt: glider vidare lite åt samma håll och lägger sig sakta till rätta
function glide(vel){
  clearTimeout(GT); GREPP = 0
  if (Math.abs(vel) > .05){ rull(Math.max(-26, Math.min(26, ROT + vel * 22)), 110); GT = setTimeout(function(){ RBAS = 0; rull(0, 260) }, 170) }
  else { RBAS = 0; rull(0, 260) }
}
// I ändarna går det trögare och trögare. Släpper man glider det mjukt tillbaka.
function twist(deg){ clearTimeout(GT); if (!deg){ GREPP = 0; RBAS = 0 } TW = deg; rull(Math.max(-28, Math.min(28, RBAS + Math.sign(deg) * 20 * (1 - Math.exp(-Math.abs(deg) / 85)))), deg ? 40 : 170) }
function ring(){
  var w = $("wheel"), all = stops(), ci = -1
  all.forEach(function(el, k){ if (ci < 0 && el.classList.contains("caught")) ci = k })
  // Alltid tolv prickar, som en klocka. Mitten lyser grönt när man är ikapp.
  var nd = 12
  var dots = w.querySelectorAll(".rd")
  if (dots.length !== nd){
    dots.forEach(function(d){ d.remove() })
    for (var i = 0; i < nd; i++){
      var a = -Math.PI / 2 + 2 * Math.PI * i / nd, d = document.createElement("span")
      d.className = "rd"; d.style.left = (105 + 96 * Math.cos(a) - 2.5) + "px"; d.style.top = (105 + 96 * Math.sin(a) - 2.5) + "px"
      $("rds").appendChild(d)
    }
    dots = w.querySelectorAll(".rd")
  }
  var done = ci >= 0 && CUR >= ci
  var at = CUR % 12
  dots.forEach(function(d, k){
    var was = d.classList.contains("c")
    d.classList.toggle("c", k === at); d.classList.toggle("r", k < at)
    if (k === at && was) d.classList.toggle("again")   // samma prick igen: puls ändå
  })
  $("led").classList.toggle("on", done)
}
function wheelOpen(){
  if (STACK.length > 1) return
  var v = rootV()
  document.body.classList.remove("steg")
  WB = true; v.classList.add("room"); CUR = topIdx(); OWN = v.scrollTop
  $("wheel").classList.add("big"); document.body.classList.add("reading")
  mark(); ring()
}
function wheelClose(){
  var v = rootV()
  document.body.classList.remove("steg"); document.body.offsetWidth
  WB = false; $("wheel").classList.remove("big"); document.body.classList.remove("reading")
  unmark(); unroom(v); RBAS = 0; rull(0, 120)
}
// Tryck en bit utanför hjulet: det krymper, och trycket går inte vidare till inlägget under.
;(function(){
  var s = null
  document.addEventListener("touchstart", function(e){
    s = null
    if (!WB || STACK.length > 1 || e.touches.length > 1 || e.target.closest("#wheel,#topbtn,#note,#lb,#login") || $("sheet").classList.contains("open")) return
    var t = e.touches[0]; s = { x: t.clientX, y: t.clientY, t: Date.now() }
  }, {passive:true})
  document.addEventListener("touchmove", function(e){ if (s && Math.hypot(e.touches[0].clientX - s.x, e.touches[0].clientY - s.y) > 10) s = null }, {passive:true})
  document.addEventListener("touchend", function(e){
    if (!s) return
    var q = s, r = $("wheel").getBoundingClientRect(); s = null
    if (justHeld || Date.now() - q.t > 440) return
    e.preventDefault()
    if (Math.hypot(q.x - (r.left + r.width / 2), q.y - (r.top + r.height / 2)) < r.width / 2 + 44) return   // för nära, troligen en miss
    wheelClose(); tick(.2)
  }, {passive:false})
})()
// Åker hela vägen upp i en mjuk rörelse. Är man långt ner börjar den nära toppen, så att den aldrig tar lång tid.
var RIDE = 0
function rideTop(){
  var v = rootV(), y = Math.min(v.scrollTop, innerHeight * 1.6), t0 = performance.now(); cancelAnimationFrame(RIDE)
  CUR = 0; mark(); ring(); tick(.35); RBAS = 0; rull(0, 170)
  ;(function f(t){
    var u = Math.max(0, Math.min(1, (t - t0) / 420)); v.scrollTop = y * Math.pow(1 - u, 4); OWN = v.scrollTop
    if (u < 1 && WB) RIDE = requestAnimationFrame(f); else if (WB) goTo(0)
  })(t0)
}
// Till toppen: tryck högst upp vid klockan, som i andra iPhone-appar
function toTop(){
  if (STACK.length > 1) { var v = current().el; v.scrollTo({ top: 0, behavior: "smooth" }); return }
  if (WB) { if (CUR || rootV().scrollTop > 1) rideTop(); return }
  rootV().scrollTo({ top: 0, behavior: "smooth" })
}

;(function(){
  var w = $("wheel"), a0 = null, acc = 0, moved = 0, onKnob = false, ht2 = null, held = false, vel = 0, vt = 0, sx = 0, lx = 0, sid = false, upp = false   // upp: fingret landade högst upp på hjulet
  function ang(t){ var r = w.getBoundingClientRect(); return Math.atan2(t.clientY - (r.top + r.height / 2), t.clientX - (r.left + r.width / 2)) * 180 / Math.PI }
  w.addEventListener("touchstart", function(e){
    e.preventDefault(); audioOn(); cancelAnimationFrame(RIDE); upp = false; vel = 0; vt = e.timeStamp; clearTimeout(GT); GREPP = 0
    sx = lx = e.touches[0].clientX; sid = false
    onKnob = !!e.target.closest("#knob"); a0 = ang(e.touches[0]); acc = 0; upp = !onKnob && Math.abs(a0 + 90) < 32; moved = 0; held = false
    if (STACK.length > 1){ clearTimeout(ht2); w.classList.add("touch"); return }
    w.classList.add("touch"); if (WB && onKnob) $("knob").classList.add("down")
    // Håll in den lilla cirkeln: till början.
    // Håll in mitten på det stora hjulet: till första inlägget.
    clearTimeout(ht2)
    if (!WB) ht2 = setTimeout(function(){ held = true; toTop(); tick(.5) }, 450)
    else if (onKnob) ht2 = setTimeout(function(){
      held = true
      var k = $("knob"); k.classList.remove("down"); k.classList.remove("fire"); k.offsetWidth; k.classList.add("fire")
      goTo(0)
      tick(.6)
    }, 450)
  }, {passive:false})
  w.addEventListener("touchmove", function(e){
    e.preventDefault()
    var mw = STACK.length > 1 && MWM && current().el.__wheel
    if (ORDER.length > 1 && !WB && STACK.length === 1 && a0 !== null && !held){
      // Dra det lilla hjulet åt sidan: nästa del glider in. Hjulet följer med en bit.
      var tx = e.touches[0].clientX, dx = tx - sx
      if (!sid){ if (Math.abs(dx) < 8) return; clearTimeout(ht2); if (!DEL.start()){ a0 = null; return } sid = true; sx = tx; dx = 0; w.classList.add("sid") }
      vel = vel * .5 + (tx - lx) / Math.max(4, e.timeStamp - vt) * .5; vt = e.timeStamp; lx = tx
      DEL.move(dx * 2.4); w.style.translate = (70 * (1 - Math.exp(-Math.abs(dx) / 90)) * Math.sign(dx)).toFixed(1) + "px 0"; return
    }
    if ((!WB && !mw) || a0 === null) return
    var a = ang(e.touches[0]), d = a - a0
    if (d > 180) d -= 360; if (d < -180) d += 360
    a0 = a; moved += Math.abs(d)
    vel = vel * .6 + d / Math.max(4, e.timeStamp - vt) * .4; vt = e.timeStamp
    if (moved > 8){ clearTimeout(ht2); $("knob").classList.remove("down") }
    // Förbi toppen eller slutet: hjulet blir trögt. Uppe drar man samtidigt fram uppdateringen.
    if (!mw){
      var all = stops(), up = CUR === 0 && rootV().scrollTop <= 1, dn = CUR >= all.length - 1 && !rootV().querySelector("[data-more]")
      if (TW || (up && acc + d <= 0 && d < 0) || (dn && acc + d >= 0 && d > 0)){
        var tw = TW + d
        if (TW && tw * TW <= 0){ twist(0); pullTo(0); pullHide(); PULLRAW = 0; acc = tw }
        else { acc = 0; twist(tw); if (tw < 0 && !LOADING && !PSPIN) pullDot(-tw * 3) }
        return
      }
    }
    acc += d
    while (acc >= 28){ acc -= 28; mw ? mw(1) : step(1) }
    while (acc <= -28){ acc += 28; mw ? mw(-1) : step(-1) }
    turn(d)
  }, {passive:false})
  w.addEventListener("touchcancel", function(){ if (sid){ sid = false; w.classList.remove("sid"); w.style.translate = ""; DEL.end(0) } clearTimeout(ht2); w.classList.remove("touch"); $("knob").classList.remove("down"); a0 = null; twist(0); ARMED = false; if (PULLD) pullRelease() })
  w.addEventListener("touchend", function(e){
    e.preventDefault(); clearTimeout(ht2)
    w.classList.remove("touch"); $("knob").classList.remove("down")
    if (held){ held = false; a0 = null; return }
    if (sid){ sid = false; a0 = null; w.classList.remove("sid"); w.style.translate = ""; DEL.end(e.timeStamp - vt < 100 ? vel : 0); return }
    if (a0 === null) return
    if (STACK.length > 1){
      var cv = current().el
      if (moved < 8){ if (!MWM){ if (cv.__wheelOpen){ cv.__wheelOpen(); tick(.3) } } else if (onKnob && cv.__wheelClose) cv.__wheelClose() }
      a0 = null; return
    }
    if (!WB){ wheelOpen(); tick(.3); return }
    if (TW){ twist(0); if (PULLD) pullRelease() }
    else if (moved >= 8) glide(e.timeStamp - vt < 80 ? vel : 0)
    else if (onKnob && moved < 8) wheelClose()
    else if (upp && moved < 8) toTop()
    a0 = null
  }, {passive:false})
})()

// Bilden växer från sin plats till helskärm. Nyp eller dubbeltryck för att zooma, dra undan eller tryck för att stänga.
// Har inlägget flera bilder sveper man mellan dem.
var IMGV = (function(){
  var lb = $("lb"), im = $("lbz"), bk = $("lbb"), dt = $("lbd"), L = [], n = 0, W = 0, H = 0, VW = 0, VH = 0, S = 1, X = 0, Y = 0, g = null, lt = 0, lp = null, tap = 0, busy = false, anim = 0, token = 0
  var EZ = "cubic-bezier(.32,.72,0,1)"
  function put(tr){ cancelAnimationFrame(anim); im.style.transition = tr ? "transform " + tr + "ms " + EZ + ",clip-path " + tr + "ms " + EZ : "none"; im.style.transform = "translate3d(" + X + "px," + Y + "px,0) scale(" + S + ")" }
  function size(w, h){ VW = lb.clientWidth; VH = lb.clientHeight; var k = Math.min(VW / w, VH / h); W = w * k; H = h * k; im.style.width = W + "px"; im.style.height = H + "px"; im.style.left = (VW - W) / 2 + "px"; im.style.top = (VH - H) / 2 + "px" }
  function thumb(el){ return (el.style.backgroundImage.match(/url\("?([^")]+)/) || [])[1] || el.dataset.full }
  // Där bilden sitter i inlägget, med samma beskärning
  function home(el){
    var q = el.getBoundingClientRect(), s = Math.max(q.width / W, q.height / H), ix = Math.max(0, (W * s - q.width) / 2 / s), iy = Math.max(0, (H * s - q.height) / 2 / s)
    return { s: s, x: q.left + q.width / 2 - VW / 2, y: q.top + q.height / 2 - VH / 2, c: "inset(" + iy + "px " + ix + "px round " + 4 / s + "px)" }
  }
  function lim(){ return { x: Math.max(0, (W * S - VW) / 2), y: Math.max(0, (H * S - VH) / 2) } }
  function cl(v, m){ return Math.max(-m, Math.min(m, v)) }
  function gum(v, m){ var o = Math.abs(v) - m; return o > 0 ? Math.sign(v) * (m + 60 * (1 - Math.exp(-o / 120))) : v }
  function load(el, cb){
    var t = ++token, a = new Image(), src = thumb(el)
    a.onload = function(){ if (t !== token) return; im.src = src; size(a.naturalWidth || 4, a.naturalHeight || 3); cb()
      var f = new Image(); f.onload = function(){ if (t === token) im.src = f.src }; f.src = el.dataset.full }
    a.onerror = function(){ if (t === token){ busy = false; if (!lb.classList.contains("open")) el.style.visibility = "" } }
    a.src = src
  }
  function dots(){ dt.innerHTML = L.length > 1 ? L.map(function(_, k){ return '<i' + (k === n ? ' class="on"' : '') + '></i>' }).join("") : "" }
  function open(el){
    if (busy) return; busy = true
    L = Array.prototype.slice.call(el.parentNode.querySelectorAll("[data-full]")); n = L.indexOf(el)
    load(el, function(){
      var h = home(el); S = h.s; X = h.x; Y = h.y; im.style.clipPath = h.c; put(0); lb.classList.add("open"); el.style.visibility = "hidden"; dots(); im.offsetWidth
      S = 1; X = Y = 0; im.style.clipPath = "inset(0px 0px round 0px)"; bk.style.transition = "opacity .3s"; bk.style.opacity = 1; put(380); setTimeout(function(){ busy = false }, 200)
    })
  }
  function close(){
    if (busy && S === 1 && !lb.classList.contains("open")) return
    clearTimeout(tap); var el = L[n], on = el && el.isConnected, h = on && home(el), q = on && el.getBoundingClientRect()
    busy = true; dt.innerHTML = ""; bk.style.transition = "opacity .28s"; bk.style.opacity = 0
    if (on && q.bottom > 0 && q.top < VH){ S = h.s; X = h.x; Y = h.y; im.style.clipPath = h.c; put(340) }
    else { Y += VH; put(340) }
    setTimeout(function(){ L.forEach(function(x){ x.style.visibility = "" }); token++; lb.classList.remove("open"); im.removeAttribute("src"); busy = false }, 340)
  }
  function go(d){
    var nx = n + d; if (!L[nx]){ X = Y = 0; put(300); return }
    busy = true; X = -d * (VW + 24); put(200)
    setTimeout(function(){ L[n].style.visibility = ""; n = nx; L[n].style.visibility = "hidden"; load(L[n], function(){ S = 1; Y = 0; X = d * (VW + 24); im.style.clipPath = "none"; put(0); im.offsetWidth; X = 0; put(260); dots(); busy = false }) }, 190)
  }
  function settle(tr){ var s = Math.max(1, Math.min(5, S)); if (s !== S){ X *= s / S; Y *= s / S; S = s } var m = lim(); X = cl(X, m.x); Y = cl(Y, m.y); put(tr || 280) }
  function zoomAt(px, py, s){ var cx = px - VW / 2, cy = py - VH / 2; X = cx - (cx - X) * s / S; Y = cy - (cy - Y) * s / S; S = s; settle(300) }
  function start(t){ g = t.length > 1 ? { two: 1, d: Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY), mx: (t[0].clientX + t[1].clientX) / 2, my: (t[0].clientY + t[1].clientY) / 2, s: S, x: X, y: Y, mv: 1 } : { px: t[0].clientX, py: t[0].clientY, x: X, y: Y, t: Date.now(), h: [], mv: 0 } }
  lb.addEventListener("touchstart", function(e){ e.stopPropagation(); e.preventDefault(); if (busy) { g = null; return } var was = g && g.two; clearTimeout(tap); start(e.touches); if (was) g.mv = 1; var m = im.getBoundingClientRect(); if (anim){ cancelAnimationFrame(anim); anim = 0 } }, { passive: false })
  lb.addEventListener("touchmove", function(e){
    e.stopPropagation(); e.preventDefault(); if (!g || busy) return
    var t = e.touches
    if (g.two){
      if (t.length < 2) return
      var d = Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY), mx = (t[0].clientX + t[1].clientX) / 2, my = (t[0].clientY + t[1].clientY) / 2, s = g.s * d / g.d
      s = s < 1 ? 1 - (1 - s) * .6 : s > 5 ? 5 + (s - 5) * .2 : s
      S = s; X = mx - VW / 2 - (g.mx - VW / 2 - g.x) * s / g.s; Y = my - VH / 2 - (g.my - VH / 2 - g.y) * s / g.s; put(0)
      bk.style.transition = "none"; bk.style.opacity = s < 1 ? Math.max(.2, s) : 1; return
    }
    var dx = t[0].clientX - g.px, dy = t[0].clientY - g.py
    if (!g.mv){ if (Math.hypot(dx, dy) < 6) return; g.mv = Math.abs(dx) > Math.abs(dy) ? "x" : "y" }
    g.h.push([t[0].clientX, t[0].clientY, e.timeStamp]); if (g.h.length > 5) g.h.shift()
    if (S > 1.01){ var m = lim(); X = gum(g.x + dx, m.x); Y = gum(g.y + dy, m.y); put(0) }
    else if (g.mv === "x"){ X = L[n + (dx < 0 ? 1 : -1)] ? dx : dx / 3; Y = 0; put(0) }
    else { X = dx; Y = dy; var q = Math.min(1, Math.abs(dy) / 400), k = S; S = 1 - q * .25; put(0); S = k; bk.style.transition = "none"; bk.style.opacity = 1 - q * .8 }
  }, { passive: false })
  function end(e){
    e.stopPropagation(); e.preventDefault(); if (!g || busy) return
    if (e.touches.length){ start(e.touches); g.mv = S > 1.01 ? 1 : 0; return }
    var q = g, h0 = q.h && q.h[0], h1 = q.h && q.h[q.h.length - 1], dt2 = h1 ? Math.max(8, h1[2] - h0[2]) : 1, fresh = h1 && e.timeStamp - h1[2] < 80, vx = fresh ? (h1[0] - h0[0]) / dt2 : 0, vy = fresh ? (h1[1] - h0[1]) / dt2 : 0; g = null
    if (q.two){ if (S < .72){ close(); return } bk.style.opacity = 1; settle(); return }
    if (!q.mv){
      if (Date.now() - q.t > 350) return
      // Två tryck zoomar in där man trycker, två till zoomar ut. Ett tryck stänger.
      if (Date.now() - lt < 300 && Math.hypot(q.px - lp[0], q.py - lp[1]) < 40){ lt = 0; if (S > 1.01){ S = S; X = Y = 0; S = 1; put(300) } else zoomAt(q.px, q.py, Math.min(5, Math.max(2.5, VH / H * .999))); tick(.2); return }
      lt = Date.now(); lp = [q.px, q.py]; if (S <= 1.01) tap = setTimeout(close, 300); return
    }
    if (S > 1.01){
      var m = lim(); if (Math.abs(X) > m.x + 1 || Math.abs(Y) > m.y + 1){ settle(); return }
      // Farten följer med en bit
      X = cl(X + vx * 160, m.x); Y = cl(Y + vy * 160, m.y); im.style.transition = "transform .5s cubic-bezier(.15,.7,.2,1)"; im.style.transform = "translate3d(" + X + "px," + Y + "px,0) scale(" + S + ")"; return
    }
    if (q.mv === "x"){ if (Math.abs(X) > VW * .28 || Math.abs(vx) > .35) go(X < 0 ? 1 : -1); else { X = 0; put(260) } return }
    if (Math.abs(Y) > 90 || Math.abs(vy) > .5) close(); else { X = Y = 0; bk.style.transition = "opacity .2s"; bk.style.opacity = 1; put(300) }
  }
  lb.addEventListener("touchend", end, { passive: false }); lb.addEventListener("touchcancel", end, { passive: false })
  ;["gesturestart", "gesturechange"].forEach(function(k){ lb.addEventListener(k, function(e){ e.preventDefault() }) })
  return { open: open, close: close, state: function(){ return { open: lb.classList.contains("open"), S: +S.toFixed(2), X: Math.round(X), Y: Math.round(Y), n: n } } }
})()

// Delarna: Fotboll, Bluesky, Explorer. Sidan följer fingret och nästa glider in bredvid. Körs från lilla hjulet och från ytor som inte är inlägg.
var DEL = (function(){
  var top, W, x = 0, EZ = "transform .34s cubic-bezier(.2,.8,.2,1)", busy = false
  function nxt(d){ return ORDER[ORDER.indexOf(SECTION) + (d < 0 ? 1 : -1)] }
  return {
    start: function(){ if (busy || ORDER.length < 2) return false; top = current().el; W = innerWidth; x = 0; top.classList.add("drag"); return true },
    move: function(dx){
      var ns = nxt(dx); x = ns ? Math.max(-W, Math.min(W, dx)) : dx / 3
      top.style.transform = "translateX(" + x + "px)"
      ORDER.forEach(function(s){ var e = SECV[s]; if (e && e !== top && s !== ns){ e.classList.remove("peek"); e.style.transform = "" } })
      if (ns){ var nb = secEl(ns); nb.classList.add("peek", "drag"); nb.style.transform = "translateX(" + (x + (dx < 0 ? W : -W)) + "px)" }
    },
    end: function(v){
      var ns = nxt(x), nb = ns && SECV[ns], cur = top, go = ns && x && (Math.abs(x) > W * .3 || (Math.abs(v) > .4 && v * x > 0)), dir = x > 0 ? 1 : -1; busy = true
      cur.classList.remove("drag"); cur.style.transition = EZ; if (nb){ nb.classList.remove("drag"); nb.style.transition = EZ }
      if (go){ cur.style.transform = "translateX(" + dir * W + "px)"; nb.style.transform = "translateX(0px)"; tick(.3); setTimeout(function(){ setSection(ns); cur.style.transition = ""; busy = false }, 350) }
      else { cur.style.transform = ""; if (nb) nb.style.transform = "translateX(" + (-dir * W) + "px)"; setTimeout(function(){ cur.style.transition = ""; if (nb){ nb.style.transition = ""; nb.classList.remove("peek"); nb.style.transform = "" } busy = false }, 350) }
    }
  }
})()

// Svep i sidled. Inne i en sida: åt höger går tillbaka. På ett inlägg: höger sparar, vänster delar. Annars byter man del.
;(function(){
  var x0, y0, lx, lock = null, top, under, W, hist = [], P = null, spar = false, q = 0, full = false, ic = $("dra")
  var IS = '<path d="M7.5 5h9v14L12 15.5 7.5 19z"/>', ID = '<path d="M12 14V4M8.75 7.25 12 4l3.25 3.25"/><path d="M9.25 9.75H7A1.25 1.25 0 0 0 5.75 11v7.25A1.25 1.25 0 0 0 7 19.5h10a1.25 1.25 0 0 0 1.25-1.25V11A1.25 1.25 0 0 0 17 9.75h-2.25"/>'
  document.addEventListener("touchstart", function(e){
    if ($("sheet").classList.contains("open") || e.touches.length > 1 || e.target.closest("#wheel,.pe,input,#note")) { lock = "no"; return }
    var t = e.touches[0]; x0 = lx = t.clientX; y0 = t.clientY; lock = null; hist = [[x0, Date.now()]]
    W = innerWidth; top = current().el; under = STACK.length > 1 ? STACK[STACK.length - 2].el : null
    P = e.target.closest(".p"); if (P && P.classList.contains("fb")) P = null
  }, {passive:true})
  function dra(dx){
    var s = dx > 0, sv = window.__saved && window.__saved(P.dataset.uri), f
    q = Math.sign(dx) * 92 * (1 - Math.exp(-Math.abs(dx) / 110)); f = Math.abs(q) > 56
    if (ic.dataset.k !== (s ? "s" : "d")){ ic.dataset.k = s ? "s" : "d"; ic.firstElementChild.innerHTML = s ? IS : ID }
    P.style.transition = "none"; P.style.transform = "translateX(" + q.toFixed(1) + "px)"
    var r = P.getBoundingClientRect(), a = Math.max(r.top, 66), b = Math.min(r.bottom, innerHeight)
    ic.style.transition = "none"; ic.style.top = (a + b) / 2 + "px"; ic.style.left = (s ? 12 + q / 2 : W - 12 + q / 2) + "px"
    ic.style.opacity = Math.min(1, Math.abs(q) / 30); ic.style.scale = f ? 1.15 : .5 + Math.abs(q) / 116
    ic.classList.toggle("full", s && f !== !!sv)
    if (f !== full){ full = f; if (f) tick(.4) }
  }
  function slapp(kor){
    var p = P, s = q > 0, u = p.dataset.uri, gor = kor && full
    p.style.transition = "transform .4s cubic-bezier(.3,1.2,.5,1)"; p.style.transform = "translateX(0px)"; ic.style.transition = "opacity .22s,scale .3s,left .4s cubic-bezier(.32,.72,0,1)"; ic.style.opacity = 0; ic.style.scale = gor ? 1.5 : .5; ic.style.left = s ? "24px" : W - 24 + "px"
    setTimeout(function(){ p.style.transition = ""; p.style.transform = "" }, 420); full = false; q = 0
    if (gor && s) send((window.__saved(u) ? "unsave:" : "save:") + u)
    else if (gor) setTimeout(function(){ if (p.isConnected) lift(p, true) }, 260)
  }
  document.addEventListener("touchmove", function(e){
    if (lock === "no") return
    var t = e.touches[0], dx = t.clientX - x0, dy = t.clientY - y0
    if (lock === null){
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return
      if (Math.abs(dx) <= Math.abs(dy) * 1.2){ lock = "no"; return }
      spar = top.classList.contains("sparat") && P && x0 > 32
      lock = under && dx > 0 && !spar ? "back" : P ? "dra" : under ? "no" : DEL.start() ? "del" : "no"
      if (lock === "no") return
      if (lock === "back"){ top.classList.add("drag"); under.classList.add("drag") }
      clearTimeout(ht); document.querySelectorAll(".hold").forEach(function(x){ x.classList.remove("hold") })
      x0 = t.clientX; dx = 0
    }
    e.preventDefault()
    lx = t.clientX; hist.push([lx, Date.now()]); if (hist.length > 5) hist.shift()
    if (lock === "back"){
      var x = Math.max(0, dx)
      top.style.transform = "translateX(" + x + "px)"; under.style.transform = "translateX(" + (-28 + 28 * x / W) + "%)"; under.style.opacity = .35 + .65 * x / W
    } else if (lock === "dra") dra(under && !spar ? Math.min(0, dx) : dx)
    else DEL.move(dx)
  }, {passive:false})
  function slut(e){
    var l = lock; lock = null; if (l !== "back" && l !== "del" && l !== "dra") return
    DRAGGED = true; setTimeout(function(){ DRAGGED = false }, 400)
    var dx = lx - x0, h0 = hist[0], hl = hist[hist.length - 1], v = Date.now() - hl[1] > 100 ? 0 : (hl[0] - h0[0]) / Math.max(1, hl[1] - h0[1]), ok = e.type === "touchend"
    if (l === "dra") slapp(ok)
    else if (l === "del") DEL.end(ok ? v : 0)
    else { top.classList.remove("drag"); under.classList.remove("drag"); if (ok && (dx > W * .35 || v > .45)) popView(); else { top.style.transform = ""; under.style.transform = ""; under.style.opacity = "" } }
  }
  document.addEventListener("touchend", slut); document.addEventListener("touchcancel", slut)
})()

try { localStorage.removeItem("swr:feed") } catch (e) {}
STACK.push({ el: (function(){ var v = document.createElement("div"); v.className = "view root"; v.innerHTML = '<div class="ld"></div>'; $("views").appendChild(v); return v })(), label: "Flöde" })
SECV.bsky = STACK[0].el
;(function(){ var c = swrGet("feed2"); if (c && c.posts && c.posts.length){ c.__cached = true; c.more = false; show(c) } })()
// Sidorna byggs när appen är i ro, så att starten inte hackar
;(window.requestIdleCallback || function(f){ setTimeout(f, 1800) })(function(){ if (ORDER.length < 2) return; secEl("fotboll"); setTimeout(function(){ secEl("explore") }, 400) }, { timeout: 3000 })
