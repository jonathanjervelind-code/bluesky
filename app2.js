(function(){

const Keychain = {
  contains: (k) => localStorage.getItem("bsky:" + k) !== null,
  get: (k) => localStorage.getItem("bsky:" + k),
  set: (k, v) => localStorage.setItem("bsky:" + k, String(v)),
  remove: (k) => localStorage.removeItem("bsky:" + k),
}
class Request {
  constructor(url) { this.url = url; this.method = "GET"; this.headers = {}; this.body = undefined; this.response = null }
  async loadString() {
    const r = await fetch(this.url, { method: this.method, headers: this.headers, body: this.body })
    this.response = { statusCode: r.status }
    return await r.text()
  }
  async loadJSON() { const t = await this.loadString(); try { return JSON.parse(t) } catch (e) { return {} } }
}
const Safari = {
  openInApp: async (u) => { window.open(u, "_blank") },
  open: (u) => { window.open(u, "_blank") },
}

// Bluesky, bara flödet. Scriptable (iOS)
// Läser ditt flöde, inlägg med svar och profiler. Håll in ett inlägg för att spara eller dela.

const HOST = "https://bsky.social/xrpc"
const K_ID = "bsky_identifier", K_SEEN = "bsky_seen", K_MODE = "bsky_mode"

// Filtret. Svep åt sidan i flödet för att växla mellan alla och bara de här orden.
const FILTER = ["arsenal", "gunners", "coyg", "arteta"]

// ---------- Inloggning ----------

let SESSION = null

async function xrpc(method, params = {}, body = null, token = null) {
  const qs = Object.entries(params).filter(([, v]) => v != null && v !== "").map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&")
  const r = new Request(`${HOST}/${method}${qs ? "?" + qs : ""}`)
  // Scriptable kopierar headers vid tilldelning, så hela objektet byggs först
  const h = { "Content-Type": "application/json" }
  const t = token || (SESSION && SESSION.accessJwt)
  if (t) h.Authorization = "Bearer " + t
  r.headers = h
  if (body) { r.method = "POST"; r.body = JSON.stringify(body) }
  else if (token) r.method = "POST"
  const txt = await r.loadString()
  const code = r.response && r.response.statusCode
  let j = {}
  try { j = JSON.parse(txt) } catch (e) {}
  if (code >= 400) { const e = new Error(j.message || `Bluesky svarade ${code}`); e.code = code; e.err = j.error; throw e }
  return j
}

// ---------- Inlägg till något sidan förstår ----------

const POSTS = {}

function ago(iso) {
  const s = (Date.now() - new Date(iso)) / 1000
  if (s < 60) return "nu"
  if (s < 3600) return Math.floor(s / 60) + "m"
  if (s < 86400) return Math.floor(s / 3600) + "h"
  if (s < 7 * 86400) return Math.floor(s / 86400) + "d"
  return new Date(iso).toLocaleDateString("sv-SE", { day: "numeric", month: "short" })
}

function embedOf(e) {
  if (!e) return null
  const t = e.$type || ""
  if (t.startsWith("app.bsky.embed.images")) return { images: (e.images || []).map((i) => ({ src: i.thumb, full: i.fullsize || i.thumb, w: +(i.aspectRatio && i.aspectRatio.width) || undefined, h: +(i.aspectRatio && i.aspectRatio.height) || undefined })) }
  if (t.startsWith("app.bsky.embed.external")) {
    const x = e.external || {}
    let host = ""
    try { host = x.uri.split("/")[2].replace(/^www\./, "") } catch (er) {}
    return { link: { url: x.uri, title: x.title || x.uri, host, thumb: x.thumb || "" } }
  }
  if (t.startsWith("app.bsky.embed.video")) return { images: [{ src: e.thumbnail || "", w: +(e.aspectRatio && e.aspectRatio.width) || undefined, h: +(e.aspectRatio && e.aspectRatio.height) || undefined, video: true, play: e.playlist || "" }] }
  if (t.startsWith("app.bsky.embed.recordWithMedia")) { const m = embedOf(e.media) || {}; return { ...recordOf(e.record && e.record.record), ...m } }
  if (t.startsWith("app.bsky.embed.record")) return recordOf(e.record)
  return null
}
// Namn utan emojis. Blir inget kvar används användarnamnet.
function nm(a) {
  const n = (a.displayName || "").replace(/[\p{Extended_Pictographic}\p{Regional_Indicator}\u{1F3FB}-\u{1F3FF}‍️⃣]/gu, "").replace(/\s+/g, " ").trim()
  return n || a.handle
}
function quoteOf(r) {
  if (!r || !r.author || !r.value) return null
  return { uri: r.uri, name: nm(r.author), did: r.author.did, handle: r.author.handle, text: r.value.text || "", time: ago(r.indexedAt || r.value.createdAt), avatar: r.author.avatar || "", embed: inner((r.embeds || [])[0]) }
}
// Det som hör till ett citerat eller besvarat inlägg, men inte citat i citatet
function inner(e) { const x = embedOf(e); if (!x) return null; const { quote, gone, ...rest } = x; return Object.keys(rest).length ? rest : null }
// Det inbäddade är inte alltid ett inlägg: det kan vara ett flöde, en lista eller borttaget
function recordOf(r) {
  const q = quoteOf(r); if (q) return { quote: q }
  if (!r) return null
  const t = r.$type || ""
  if (/viewNotFound|viewBlocked|viewDetached/.test(t)) return { gone: true }
  const by = r.creator || {}, k = (r.uri || "").split("/").pop(), rec = r.record || {}
  const typ = t.includes("generatorView") ? "feed" : t.includes("listView") ? "lists" : t.includes("starterPackView") ? "starter-pack" : ""
  if (!typ || !by.handle) return null
  return { link: { url: typ === "starter-pack" ? `https://bsky.app/starter-pack/${by.handle}/${k}` : `https://bsky.app/profile/${by.handle}/${typ}/${k}`, title: r.displayName || r.name || rec.name || "", host: nm(by), thumb: r.avatar || "" } }
}

// Bryt upp texten i bitar så länkar och @namn går att trycka på.
// Bluesky anger positioner i UTF-8-byte, så vi räknar om till tecken.
function segments(rec) {
  const text = (rec && rec.text) || "", facets = (rec && rec.facets) || []
  if (!facets.length) return null
  const chars = Array.from(text), starts = []
  let b = 0
  for (const c of chars) { starts.push(b); const cp = c.codePointAt(0); b += cp < 0x80 ? 1 : cp < 0x800 ? 2 : cp < 0x10000 ? 3 : 4 }
  starts.push(b)
  const idx = (byte) => { let i = starts.indexOf(byte); return i < 0 ? starts.findIndex((x) => x >= byte) : i }
  const out = []; let pos = 0
  facets.slice().sort((x, y) => x.index.byteStart - y.index.byteStart).forEach((f) => {
    const s0 = idx(f.index.byteStart), e0 = idx(f.index.byteEnd)
    if (s0 < pos || e0 <= s0) return
    const ft = (f.features || [])[0] || {}
    const seg = { t: chars.slice(s0, e0).join("") }
    if ((ft.$type || "").endsWith("#link")) seg.url = ft.uri
    else if ((ft.$type || "").endsWith("#mention")) seg.did = ft.did
    else if ((ft.$type || "").endsWith("#tag")) seg.url = "https://bsky.app/hashtag/" + encodeURIComponent(ft.tag)
    else return
    if (s0 > pos) out.push({ t: chars.slice(pos, s0).join("") })
    out.push(seg); pos = e0
  })
  if (pos < chars.length) out.push({ t: chars.slice(pos).join("") })
  return out
}

function postOf(p, extra = {}) {
  if (!p || !p.author) return null
  POSTS[p.uri] = p
  const a = p.author
  return {
    uri: p.uri, did: a.did, name: nm(a), handle: a.handle, avatar: a.avatar || "",
    text: (p.record && p.record.text) || "", time: ago(p.indexedAt || (p.record && p.record.createdAt)),
    full: new Date(p.indexedAt || p.record.createdAt).toLocaleString("sv-SE", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }),
    replies: p.replyCount || 0, ts: new Date(p.indexedAt || p.record.createdAt).getTime(), embed: embedOf(p.embed), segs: segments(p.record), ...extra,
  }
}

function feedItem(it) {
  const extra = {}
  if (it.reason && it.reason.$type && it.reason.$type.includes("reasonRepost")) { const by = it.reason.by; extra.repost = nm(by); extra.repostBy = { did: by.did, handle: by.handle, avatar: by.avatar || "" } }
  const par = it.reply && it.reply.parent
  if (par && par.author) extra.parent = { uri: par.uri, did: par.author.did, handle: par.author.handle, name: nm(par.author), avatar: par.author.avatar || "", time: ago(par.indexedAt || (par.record && par.record.createdAt)), text: (par.record && par.record.text) || "", embed: inner(par.embed) }
  return postOf(it.post, extra)
}

// ---------- Sidor ----------

let CURSOR = null, PCURSOR = {}

let MODE = "all"

// Inlägg som leder till betaltjänster visas inte, inte heller när någon delar dem
const PAYWALL = ["patreon.com", "ko-fi.com", "buymeacoffee.com", "gumroad.com", "onlyfans.com", "fansly.com", "memberful.com", "subscribestar.com"]
function paywalled(p) {
  if (!p) return false
  const r = p.record || {}, e = p.embed || {}, out = [r.text || ""]
  const ext = e.external || (e.media && e.media.external)
  if (ext && ext.uri) out.push(ext.uri)
  if (r.embed && r.embed.external && r.embed.external.uri) out.push(r.embed.external.uri)
  if (r.embed && r.embed.media && r.embed.media.external) out.push(r.embed.media.external.uri || "")
  ;(r.facets || []).forEach((f) => (f.features || []).forEach((x) => { if (x.uri) out.push(x.uri) }))
  const h = out.join(" ").toLowerCase()
  return PAYWALL.some((d) => h.includes(d)) || promo(p) || hiddenLike(p)
}
// Egenreklam: en hashtag tillsammans med en uppmaning
function tagsOf(p) {
  const r = (p && p.record) || {}, t = []
  ;(r.facets || []).forEach((f) => (f.features || []).forEach((x) => { if (x.tag) t.push(x.tag.toLowerCase()) }))
  ;((r.text || "").match(/#[\p{L}\p{N}_]+/gu) || []).forEach((x) => t.push(x.slice(1).toLowerCase()))
  return [...new Set(t)]
}
function promo(p) {
  const tx = ((p.record && p.record.text) || "").toLowerCase()
  return tagsOf(p).length > 0 && (/\b(send|join|listen)\b/.test(tx) || tx.includes("use the hashtag"))
}
// Dölj sådana här: hashtaggar, länkens adress eller inläggets tydligaste ord sparas.
// Ett nytt inlägg döljs om det har samma hashtagg, samma adress eller minst tre av orden.
const STOP = new Set("about after again their there these those which while would could should being other where every first never still today right think great really"
  .split(" "))
function wordsOf(p) {
  const tx = ((p && p.record && p.record.text) || "").toLowerCase().replace(/https?:\/\/\S+|[@#]\S+/g, " ")
  return [...new Set(tx.match(/\p{L}{5,}/gu) || [])].filter((w) => !STOP.has(w))
}
function domOf(p) {
  const e = (p && p.embed) || {}, ext = e.external || (e.media && e.media.external)
  try { return ext && ext.uri ? ext.uri.split("/")[2].replace(/^www\./, "").toLowerCase() : "" } catch (er) { return "" }
}
function hiddenList() { try { return JSON.parse(Keychain.get("hidden") || "[]") } catch (e) { return [] } }
function hiddenLike(p) {
  const L = hiddenList(); if (!L.length) return false
  const tg = tagsOf(p), dm = domOf(p), ws = wordsOf(p)
  return L.some((h) => (h.tags || []).some((t) => tg.includes(t)) || (h.dom && h.dom === dm) ||
    ((h.words || []).length >= 3 && h.words.filter((w) => ws.includes(w)).length >= 3))
}
function hidePost(uri) {
  const p = POSTS[uri]; if (!p) return { toast: "Hittar inte inlägget" }
  const tags = tagsOf(p), dom = domOf(p) === "bsky.app" ? "" : domOf(p)
  const words = tags.length || dom ? [] : wordsOf(p).sort((a, b) => b.length - a.length).slice(0, 5)
  const L = hiddenList(); L.unshift({ tags, dom, words }); Keychain.set("hidden", JSON.stringify(L.slice(0, 200)))
  return { toast: "Döljs framöver", hide: uri }
}

function matches(it) {
  const p = it.post || {}, r = p.record || {}, e = p.embed || {}
  const hay = [r.text, p.author && p.author.displayName, p.author && p.author.handle,
    e.external && e.external.title, e.external && e.external.description,
    e.record && e.record.value && e.record.value.text,
    it.reason && it.reason.by && it.reason.by.displayName].join(" ").toLowerCase()
  return FILTER.some((w) => hay.includes(w))
}

// Samtal: svar i samma tråd blir ett block. Första inlägget överst, sedan svaren i tidsordning.
// Blocket hamnar där det senaste svaret kom i flödet. Ensamma svar visas som förut, med inlägget de svarar på ovanför.
function groupConvos(items) {
  // Första inlägget hör till samma block som svaren, annars syns det två gånger
  const roots = {}
  items.forEach((it) => { if (!it.reason && it.reply && it.reply.root && it.reply.root.uri) roots[it.reply.root.uri] = 1 })
  const keyOf = (it) => (it.reason || !it.reply || !it.reply.root || !it.reply.root.uri) ? (!it.reason && roots[it.post.uri] ? it.post.uri : "p:" + it.post.uri) : it.reply.root.uri
  const by = {}
  items.forEach((it) => { const k = keyOf(it); (by[k] = by[k] || []).push(it) })
  const out = [], done = {}
  items.forEach((it) => {
    const k = keyOf(it); if (done[k]) return; done[k] = 1
    const self = by[k].find((x) => x.post.uri === k), g = by[k].filter((x) => x !== self)
    if (self && g.length === 1 && !(g[0].post.author.did === self.post.author.did)) { [self, g[0]].forEach((x) => { const p = feedItem(x); if (p) out.push(p) }); return }
    if ((g.length < 2 && !self) || k.startsWith("p:")) { g.forEach((x) => { const p = feedItem(x); if (p) out.push(p) }); return }
    const root = self ? self.post : g[0].reply.root, seen = {}, rest = []
    const t = (p) => new Date(p.indexedAt || (p.record && p.record.createdAt) || 0).getTime()
    g.forEach((x) => { [x.reply.parent, x.post].forEach((p) => { if (p && p.author && p.uri !== root.uri && !seen[p.uri]) { seen[p.uri] = 1; rest.push(p) } }) })
    rest.sort((a, b) => t(a) - t(b))
    const head = root.author ? postOf(root) : postOf(rest.shift())
    if (!head) return
    // Skriver samma person en obruten kedja är det en tråd. Den visas som en enda text.
    const uris = [head.uri, ...rest.map((p) => p.uri)]
    if (root.author && rest.length && rest.every((p, i) => p.author.did === head.did && p.record && p.record.reply && p.record.reply.parent && p.record.reply.parent.uri === uris[i])) {
      head.thread = rest.map((p) => postOf(p)).filter(Boolean); head.has = by[k].map((x) => x.post.uri); out.push(head); return
    }
    head.convo = rest.map((p) => postOf(p)).filter(Boolean)
    head.has = by[k].map((x) => x.post.uri)
    out.push(head)
  })
  return out
}

// Den som delar sitt eget inlägg igen, utan att lägga till något, visas inte
function selfRepost(it) {
  const r = it.reason
  return !!(r && r.$type && r.$type.includes("reasonRepost") && r.by && it.post && it.post.author && r.by.did === it.post.author.did)
}

// Medan du var borta: har det gått mer än tre timmar hämtas resten av flödet tillbaka till förra besöket,
// högst fyra sidor, och de tre mest diskuterade inläggen läggs överst.
const BORTA = 3 * 3600e3
let FORRA = +(Keychain.get("last") || 0)
// Ring runt den som skrivit sedan förra besöket, tills man tryckt på hen. Utan förra besök räknas sex timmar.
let PREV = FORRA || Date.now() - 6 * 3600e3
const SETT = (() => { try { return JSON.parse(Keychain.get("sett") || "{}") } catch (e) { return {} } })()
window.__ny = (did, ts) => !!ts && ts > PREV && ts > (SETT[did] || 0)
window.__sett = (did) => { SETT[did] = Date.now(); for (const k in SETT) if (SETT[k] < Date.now() - 7 * 864e5) delete SETT[k]; Keychain.set("sett", JSON.stringify(SETT)) }
document.addEventListener("visibilitychange", () => { if (document.hidden) Keychain.set("last", Date.now()); else { FORRA = +(Keychain.get("last") || 0); if (Date.now() - FORRA > 6e5) PREV = FORRA } })
async function sedanSist(items) {
  const gap = Date.now() - FORRA; if (!FORRA || gap < BORTA) return null
  const since = Math.max(FORRA, Date.now() - 3 * 864e5); FORRA = 0
  const tid = (it) => new Date((it.reason && it.reason.indexedAt) || it.post.indexedAt).getTime()
  let all = items.slice(), c = CURSOR
  for (let i = 0; i < 4 && c && all.length && tid(all[all.length - 1]) > since; i++) {
    try { const j = await api("app.bsky.feed.getTimeline", { limit: 100, cursor: c }); all = all.concat(j.feed || []); c = j.cursor } catch (e) { break }
  }
  const seen = {}, me = SESSION && SESSION.did
  const top = all.filter((it) => it.post && it.post.author.did !== me && !it.reply && !paywalled(it.post) && new Date(it.post.indexedAt).getTime() > since && (it.post.replyCount || 0) >= 3 && !seen[it.post.uri] && (seen[it.post.uri] = 1))
    .sort((a, b) => b.post.replyCount - a.post.replyCount).slice(0, 3)
  if (top.length < 3) return null
  const h = Math.round(gap / 3600e3)
  return { label: h < 24 ? h + " timmar" : h < 48 ? "1 dag" : Math.round(h / 24) + " dagar", posts: top.map(feedItem).filter(Boolean) }
}
async function feedView(more) {
  let items = [], pages = 0
  do {
    const j = await api("app.bsky.feed.getTimeline", { limit: 50, cursor: more || pages ? CURSOR : null })
    CURSOR = j.cursor || null
    items = items.concat((MODE === "all" ? (j.feed || []) : (j.feed || []).filter(matches)).filter((it) => !paywalled(it.post) && !selfRepost(it)))
    pages++
  } while (MODE !== "all" && items.length < 10 && CURSOR && pages < 8)
  const posts = groupConvos(items)
  let seenAt = -1
  if (!more && MODE === "all") {
    const seen = Keychain.contains(K_SEEN) ? Keychain.get(K_SEEN) : null
    seenAt = seen ? posts.findIndex((p) => p.uri === seen || (p.has || []).includes(seen)) : -1
    if (items.length) Keychain.set(K_SEEN, items[0].post.uri)
  }
  const sedan = more ? null : await sedanSist(items)
  return { view: "feed", more: !!more, posts, seenAt, end: !CURSOR, mode: MODE, sedan, me: SESSION && SESSION.did }
}

async function postView(uri) {
  const j = await api("app.bsky.feed.getPostThread", { uri, depth: 1, parentHeight: 4 })
  const t = j.thread || {}
  const replies = (t.replies || []).map((r) => postOf(r.post)).filter(Boolean)
  // Det inlägget svarar på, äldst först
  const parents = []
  for (let q = t.parent; q && q.post; q = q.parent) parents.unshift(postOf(q.post))
  return { view: "post", post: postOf(t.post), replies, parents: parents.filter(Boolean) }
}

async function profileView(actor, more) {
  const [prof, f] = await Promise.all([
    more ? Promise.resolve(null) : api("app.bsky.actor.getProfile", { actor }),
    api("app.bsky.feed.getAuthorFeed", { actor, limit: 30, filter: "posts_no_replies", cursor: more ? PCURSOR[actor] : null }),
  ])
  PCURSOR[actor] = f.cursor || null
  const posts = (f.feed || []).map(feedItem).filter(Boolean)
  const p = prof && {
    did: prof.did, name: nm(prof), handle: prof.handle, avatar: prof.avatar || "",
    bio: prof.description || "", follows: prof.followsCount || 0, followers: prof.followersCount || 0,
  }
  return { view: "profile", actor, more: !!more, profile: p, posts, end: !PCURSOR[actor] }
}

// ---------- Explorer ----------
// Bluesky egna trender. För varje ämne: de mest lästa inläggen senaste dygnet, högst två röster.
// Först de som driver trenden, sedan folk du inte följer. Samma person syns bara under ett ämne.
// "/profile/did:plc:…/feed/abc" blir flödets adress
function feedUri(link) {
  const m = (link || "").match(/profile\/([^/]+)\/feed\/([^/?#]+)/)
  return m && m[1].startsWith("did:") ? `at://${m[1]}/app.bsky.feed.generator/${m[2]}` : ""
}
async function exploreView() {
  let trends = []
  try {
    const j = await api("app.bsky.unspecced.getTrends", { limit: 10 })
    trends = (j.trends || []).map((t) => ({ name: t.displayName || t.topic, q: t.displayName || t.topic, feed: feedUri(t.link), actors: (t.actors || []).map((x) => x.did) }))
  } catch (e) {
    const j = await api("app.bsky.unspecced.getTrendingTopics", { limit: 10 })
    trends = (j.topics || []).map((t) => ({ name: t.displayName || t.topic, q: t.topic, actors: [] }))
  }
  const since = new Date(Date.now() - 864e5).toISOString()
  const found = await Promise.all(trends.map(async (t) => {
    try {
      // Trendens eget flöde från Bluesky: inläggen som faktiskt handlar om ämnet. Sök bara om det saknas.
      let posts = []
      if (t.feed) { try { posts = ((await api("app.bsky.feed.getFeed", { feed: t.feed, limit: 30 })).feed || []).map((x) => x.post) } catch (e) {} }
      if (!posts.length) posts = (await api("app.bsky.feed.searchPosts", { q: t.q, sort: "top", since, limit: 25 })).posts || []
      const j = { posts }
      const rank = (p) => (t.actors.includes(p.author.did) ? 0 : !(p.author.viewer && p.author.viewer.following) ? 1 : 2)
      return (j.posts || []).filter((p) => p.author && p.record && !p.record.reply && !paywalled(p) && !/\btrend/i.test(p.record.text || "") && ((p.record.text || "").length >= 40 || p.embed))
        .map((p, i) => ({ p, i })).sort((a, b) => rank(a.p) - rank(b.p) || a.i - b.i).map((x) => x.p)
    } catch (e) { return [] }
  }))
  const used = {}, groups = []
  trends.forEach((t, k) => {
    const posts = []
    for (const p of found[k]) {
      if (posts.length >= 2) break
      if (used[p.author.did]) continue
      used[p.author.did] = 1; posts.push(postOf(p))
    }
    if (posts.length) groups.push({ name: t.name, posts })
  })
  return { view: "explore", groups }
}

// ---------- Spara och dela ----------

const webUrl = (p) => `https://bsky.app/profile/${p.author.handle}/post/${p.uri.split("/").pop()}`

async function savePost(uri) {
  const p = POSTS[uri]
  if (!p) return "Hittar inte inlägget"
  const fm = FileManager.iCloud()
  const dir = fm.joinPath(fm.documentsDirectory(), "Referenser")
  if (!fm.fileExists(dir)) fm.createDirectory(dir, true)
  const id = new Date().toISOString().replace(/[:.]/g, "-")
  const imgs = (p.embed && p.embed.images) || []
  const files = []
  for (let i = 0; i < imgs.length; i++) {
    try {
      const img = await new Request(imgs[i].fullsize || imgs[i].thumb).loadImage()
      const name = `${id}-${i + 1}.jpg`
      fm.writeImage(fm.joinPath(dir, name), img)
      files.push(name)
    } catch (e) {}
  }
  fm.writeString(fm.joinPath(dir, `${id}.json`), JSON.stringify({
    saved: new Date().toISOString(), source: "Bluesky", url: webUrl(p),
    author: p.author.displayName || p.author.handle, handle: p.author.handle,
    text: (p.record && p.record.text) || "", images: files,
  }, null, 2))
  return "Sparat"
}

async function sharePost(uri) {
  const p = POSTS[uri]
  if (p) await ShareSheet.present([webUrl(p)])
  return ""
}

// ---------- Gränssnitt ----------


async function run(a) {
  if (a === "feed") return await feedView(false)
  if (a === "explore") return await exploreView()
  if (a === "mode") {
    MODE = MODE === "all" ? "filter" : "all"
    Keychain.set(K_MODE, MODE)
    const o = await feedView(false)
    o.toast = MODE === "all" ? "Alla" : "Arsenal"
    return o
  }
  if (a === "more") return await feedView(true)
  if (a.startsWith("post:")) return await postView(a.slice(5))
  if (a.startsWith("profile:")) return await profileView(a.slice(8), false)
  if (a.startsWith("pmore:")) return await profileView(a.slice(6), true)
  if (a.startsWith("who:")) {
    const f = await api("app.bsky.feed.getAuthorFeed", { actor: a.slice(4), limit: 30, filter: "posts_and_author_threads" })
    return { view: "who", did: a.slice(4), posts: groupConvos((f.feed || []).filter((it) => !selfRepost(it))) }
  }
  if (a.startsWith("sok:")) {
    const q = a.slice(4)
    const [x, y] = await Promise.all([
      api("app.bsky.actor.searchActors", { q, limit: 5 }).catch(() => ({})),
      api("app.bsky.feed.searchPosts", { q, sort: "top", limit: 25 }).catch(() => ({})),
    ])
    if (!x.actors && !y.posts) throw new Error("Når inte Bluesky just nu")
    return { actors: (x.actors || []).map((p) => ({ did: p.did, name: nm(p), handle: p.handle, avatar: p.avatar || "" })), posts: (y.posts || []).filter((p) => !paywalled(p)).map((p) => postOf(p)).filter(Boolean) }
  }
  if (a.startsWith("unsave:")) { Keychain.set("saved", JSON.stringify(savedList().filter((x) => savedUri(x) !== a.slice(7)))); return { toast: "Borttaget", unsaved: a.slice(7) } }
  if (a.startsWith("save:")) return { toast: await savePost(a.slice(5)) }
  if (a.startsWith("hide:")) return hidePost(a.slice(5))
  if (a.startsWith("thr:")) {
    const uri = a.slice(4)
    const j = await api("app.bsky.feed.getPostThread", { uri, depth: 1, parentHeight: 0 })
    const t = j.thread || {}
    const reps = (t.replies || []).map((r) => r.post).filter((p) => p && p.author && !paywalled(p))
    const fol = (p) => (p.author.viewer && p.author.viewer.following ? 1 : 0)
    reps.sort((x, y) => fol(y) - fol(x) || (y.likeCount || 0) - (x.likeCount || 0))
    return { view: "thread", uri, total: (t.post && t.post.replyCount) || reps.length, replies: reps.slice(0, 80).map((p) => postOf(p)).filter(Boolean) }
  }
  if (a.startsWith("share:")) return { toast: await sharePost(a.slice(6)) }
  if (a.startsWith("kopiera:")) return { toast: await copyPost(a.slice(8)) }
  if (a.startsWith("open:")) {
    // Öppnas inne i appen. Stäng med Klar så är du tillbaka i flödet.
    try { await Safari.openInApp(a.slice(5), false) } catch (e) { Safari.open(a.slice(5)) }
    return {}
  }
  return {}
}



// Inloggning i appens egen stil i stället för Scriptables ruta
function askLogin(msg) {
  return new Promise((resolve) => {
    const el = document.getElementById("login")
    document.getElementById("lmsg").textContent = msg || "Användarnamn: det som står efter @ på din profil, eller din e-post. Lösenord: ett app-lösenord."
    document.getElementById("lid").value = Keychain.contains(K_ID) ? Keychain.get(K_ID) : ""
    document.getElementById("lpw").value = ""
    el.classList.add("on")
    document.getElementById("lform").onsubmit = (e) => {
      e.preventDefault()
      let id = document.getElementById("lid").value.trim().replace(/^@/, "").replace(/\s+/g, "").toLowerCase()
      if (id && !id.includes(".") && !id.includes("@")) id += ".bsky.social"
      Keychain.set(K_ID, id)
      LOSEN = document.getElementById("lpw").value.trim(); document.getElementById("lpw").value = ""
      el.classList.remove("on")
      resolve(true)
    }
  })
}
// ---------- Säker inloggning ----------
// App-lösenordet sparas aldrig. Det används en gång, för att hämta en inloggning från Bluesky, och glöms sedan.
// Inloggningen ligger krypterad i telefonen. Nyckeln skapas där och kan inte läsas ut, inte ens av appen själv.
let LOSEN = ""
const DBS = new Promise((ok) => { try { const q = indexedDB.open("bsky", 1); q.onupgradeneeded = () => q.result.createObjectStore("kv"); q.onsuccess = () => ok(q.result); q.onerror = () => ok(null) } catch (e) { ok(null) } })
async function dbx(mode, f) { const d = await DBS; if (!d) return null; return new Promise((ok) => { try { const t = d.transaction("kv", mode), q = f(t.objectStore("kv")); t.oncomplete = () => ok(q ? q.result : true); t.onerror = t.onabort = () => ok(null) } catch (e) { ok(null) } }) }
async function sakNyckel() {
  let k = await dbx("readonly", (s) => s.get("nyckel")); if (k) return k
  k = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"])
  await dbx("readwrite", (s) => { s.put(k, "nyckel") }); return dbx("readonly", (s) => s.get("nyckel"))
}
async function saveS() {
  if (!SESSION || !SESSION.refreshJwt) return false
  try {
    const k = await sakNyckel(); if (!k) return false
    const iv = crypto.getRandomValues(new Uint8Array(12)), c = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, k, new TextEncoder().encode(JSON.stringify({ accessJwt: SESSION.accessJwt, refreshJwt: SESSION.refreshJwt, did: SESSION.did, handle: SESSION.handle })))
    return !!(await dbx("readwrite", (s) => { s.put({ iv, c }, "session") }))
  } catch (e) { return false }
}
async function lasS() {
  try {
    const v = await dbx("readonly", (s) => s.get("session")); if (!v) return null
    return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: v.iv }, await sakNyckel(), v.c)))
  } catch (e) { return null }
}
const glomS = () => dbx("readwrite", (s) => { s.delete("session") })
// Bara en inloggning och en förnyelse i taget, även om flera delar av appen frågar samtidigt
let PAGAR = null, FORNYAR = null
function login() { return PAGAR || (PAGAR = logga().finally(() => { PAGAR = null })) }
function fornya() {
  return FORNYAR || (FORNYAR = (async () => {
    try { SESSION = await xrpc("com.atproto.server.refreshSession", {}, null, SESSION.refreshJwt); await saveS() }
    catch (e) { if (!e.code || e.code >= 500 || e.code === 429) throw e; await glomS(); SESSION = null; await login() }
  })().finally(() => { FORNYAR = null }))
}
async function logga() {
  // Det som äldre versioner sparade öppet flyttas till det krypterade och raderas
  let s = await lasS()
  const oppen = localStorage.getItem("bsky:session"), oppetLosen = localStorage.getItem("bsky:bsky_app_password")
  if (!s && oppen) { try { SESSION = JSON.parse(oppen); if (SESSION && SESSION.refreshJwt) { s = SESSION; await saveS() } } catch (e) {} }
  if (!s && oppetLosen) LOSEN = oppetLosen
  localStorage.removeItem("bsky:session")
  if (s && s.refreshJwt) {
    SESSION = s
    try { SESSION = await xrpc("com.atproto.server.refreshSession", {}, null, s.refreshJwt); await saveS(); localStorage.removeItem("bsky:bsky_app_password"); return true }
    catch (e) { if (!e.code || e.code >= 500 || e.code === 429) { localStorage.removeItem("bsky:bsky_app_password"); return true } SESSION = null; await glomS(); if (oppetLosen) LOSEN = oppetLosen }
  }
  localStorage.removeItem("bsky:bsky_app_password")
  for (let tries = 0; tries < 6; tries++) {
    if (!Keychain.contains(K_ID) || !LOSEN) { if (!(await askLogin())) return false }
    try {
      SESSION = await xrpc("com.atproto.server.createSession", {}, { identifier: Keychain.get(K_ID), password: LOSEN })
      LOSEN = ""; await saveS(); return true
    } catch (e) {
      if (e.code === 401 || e.err === "AuthenticationRequired") {
        LOSEN = ""
        if (!(await askLogin("Fel användarnamn eller app-lösenord. Användarnamnet är det efter @ på din profil."))) return false
      } else if (tries === 5) { const l = LOSEN; LOSEN = ""; if (l && !(await askLogin("Når inte Bluesky just nu. Försök igen."))) return false; tries = -1 }
      else await new Promise((r) => setTimeout(r, 1500))
    }
  }
  return false
}
async function api(method, params) {
  if (PAGAR || !SESSION) await login()
  const med = SESSION && SESSION.accessJwt
  try { return await xrpc(method, params) }
  catch (e) {
    if (e.code === 400 && e.err === "ExpiredToken" || e.code === 401) {
      if (!SESSION) await login()
      else if (SESSION.accessJwt === med) await fornya()
      return await xrpc(method, params)
    }
    throw e
  }
}
// Spara: läggs i en lista i telefonen. Äldre sparade inlägg har bara adress och text, de visas ändå.
function savedList() { try { return JSON.parse(Keychain.get("saved") || "[]") } catch (e) { return [] } }
function savedUri(x) { return x.uri || `at://${x.handle}/app.bsky.feed.post/${(x.url || "").split("/").pop()}` }
function savedPosts() {
  return savedList().map((x) => {
    const t = ago(x.saved)
    if (x.p) return { ...x.p, time: t, repost: "", repostBy: null, convo: null }
    return { uri: savedUri(x), did: x.handle, handle: x.handle, name: nm({ displayName: x.author, handle: x.handle }), avatar: "", text: x.text, time: t, full: "", replies: 0, embed: (x.images || []).length ? { images: x.images.map((u) => ({ src: u, full: u })) } : null }
  })
}
async function savePost(uri) {
  const p = POSTS[uri]
  if (!p) return "Hittar inte inlägget"
  const list = savedList().filter((x) => savedUri(x) !== uri)
  list.unshift({ saved: new Date().toISOString(), uri, url: webUrl(p), author: p.author.displayName || p.author.handle, handle: p.author.handle,
    text: (p.record && p.record.text) || "", p: postOf(p, { thread: (window.PD[uri] || {}).thread }) })
  Keychain.set("saved", JSON.stringify(list.slice(0, 500)))
  return "Sparat"
}
function linkOf(uri) { const s = savedList().find((x) => savedUri(x) === uri); return POSTS[uri] ? webUrl(POSTS[uri]) : s ? s.url : "" }
async function sharePost(uri) {
  const u = linkOf(uri); if (!u) return "Hittar inte inlägget"
  if (!navigator.share) return copyPost(uri)
  try { await navigator.share({ url: u }); return "" } catch (e) { return e && e.name === "AbortError" ? "" : copyPost(uri) }
}
async function copyPost(uri) {
  const u = linkOf(uri); if (!u) return "Hittar inte inlägget"
  try { await navigator.clipboard.writeText(u); return "Länken är kopierad" } catch (e) { return "Det gick inte att kopiera" }
}
  window.__link = linkOf
  window.__saved = (uri) => savedList().some((x) => savedUri(x) === uri)
  window.__savedPosts = savedPosts

  window.__run = run
  window.__login = login
})()
;(function(){
  var busy = false
  window.send = function(a){
    busy = true
    window.__run(a).then(function(d){ show(d || {}) }).catch(function(e){ show({ toast: e.message }) }).then(function(){ busy = false })
  }
  window.waitTap = function(){}
  window.__login().then(function(ok){
    if (ok) send("feed")
  })
})()
