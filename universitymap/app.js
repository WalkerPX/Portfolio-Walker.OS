(function () {
  'use strict'
  var $ = function (id) { return document.getElementById(id) }
  var KEY = 'universitymap.visited.v1'
  var W = 975, H = 610, U = 100 // map size, and shape units per map unit
  var LAND = MAP_DATA.land
  var byId = {}
  var teams = TEAMS.filter(function (t) { return LAND[t.id] })
  var calm = matchMedia('(prefers-reduced-motion: reduce)').matches

  teams.forEach(function (t) {
    var d = LAND[t.id]
    byId[t.id] = t
    t.path = new Path2D(d.p)
    t.box = d.b
    t.cx = d.c[0]; t.cy = d.c[1]; t.r = d.c[2]
    // Unvisited land is the team color with the color taken out, squeezed into light grays.
    var n = parseInt(t.color.slice(1), 16)
    var lum = (.299 * (n >> 16) + .587 * (n >> 8 & 255) + .114 * (n & 255)) / 255
    var g = Math.round(178 + lum * 58)
    t.gray = 'rgb(' + g + ',' + g + ',' + g + ')'
    t.light = lum > .6
  })
  var stateLines = new Path2D(MAP_DATA.states), countyLines = new Path2D(MAP_DATA.counties)

  /* ---------- saved visits ---------- */
  var visited = new Set(), canSave = true
  function read() {
    try { return (JSON.parse(localStorage.getItem(KEY)) || []).filter(function (i) { return Number.isInteger(i) }) } catch (e) { return [] }
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(Array.from(visited))); canSave = true } catch (e) { canSave = false }
  }
  read().forEach(function (i) { visited.add(i) })
  if (visited.size && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {})

  /* ---------- logos ---------- */
  function logoUrl(id, px) { return 'https://a.espncdn.com/combiner/i?img=/i/teamlogos/ncaa/500/' + id + '.png&w=' + px + '&h=' + px }
  var logos = {} // "id:size" -> {img, color, gray, failed}
  function logo(t, need) {
    var size = need > 170 ? 400 : 160, k = t.id + ':' + size, L = logos[k]
    if (!L) {
      L = logos[k] = { size: size }
      L.img = new Image()
      L.img.onload = function () { L.ready = true; draw() }
      L.img.onerror = function () { L.failed = true; draw() }
      L.img.src = logoUrl(t.id, size)
    }
    if (!L.ready && size === 400) { var s = logos[t.id + ':160']; if (s && s.ready) L = s }
    return L
  }
  function canvas(n) { var c = document.createElement('canvas'); c.width = c.height = n; return c }
  // Logo with a white outline, like a sticker, so it reads on any land color.
  function sticker(L, on) {
    var k = on ? 'color' : 'gray'
    if (L[k]) return L[k]
    var n = L.size, o = n * .035, c = canvas(n), x = c.getContext('2d'), m = canvas(n), y = m.getContext('2d')
    var fit = Math.min((n - 2 * o) / L.img.naturalWidth, (n - 2 * o) / L.img.naturalHeight)
    var w = L.img.naturalWidth * fit, h = L.img.naturalHeight * fit, l = (n - w) / 2, u = (n - h) / 2
    y.drawImage(L.img, l, u, w, h)
    y.globalCompositeOperation = 'source-in'; y.fillStyle = '#fff'; y.fillRect(0, 0, n, n)
    for (var i = 0; i < 16; i++) x.drawImage(m, Math.cos(i * Math.PI / 8) * o, Math.sin(i * Math.PI / 8) * o)
    if (on) x.drawImage(L.img, l, u, w, h)
    else {
      var g = canvas(n), z = g.getContext('2d')
      z.drawImage(L.img, l, u, w, h)
      z.globalCompositeOperation = 'saturation'; z.fillStyle = '#808080'; z.fillRect(0, 0, n, n)
      z.globalCompositeOperation = 'destination-in'; z.drawImage(L.img, l, u, w, h)
      x.globalAlpha = .62; x.drawImage(g, 0, 0)
    }
    return L[k] = c
  }

  /* ---------- drawing ---------- */
  var cv = $('map'), ctx = cv.getContext('2d'), stage = $('stage')
  var vw = 0, vh = 0, dpr = 1, fit = 1, view = { k: 1, x: 0, y: 0 } // k is zoom over fit; x,y is the map's corner in px
  var waves = {}, queued = false
  function scale() { return fit * view.k }
  function clamp() {
    view.k = Math.max(1, Math.min(60, view.k))
    var w = W * scale(), h = H * scale()
    view.x = w <= vw ? (vw - w) / 2 : Math.min(0, Math.max(vw - w, view.x))
    view.y = h <= vh ? (vh - h) / 2 : Math.min(0, Math.max(vh - h, view.y))
    cv.classList.toggle('zoomed', view.k > 1.01 || document.body.classList.contains('full'))
  }
  function resize() {
    var oldFit = fit, cx = vw ? (vw / 2 - view.x) / scale() : W / 2, cy = vw ? (vh / 2 - view.y) / scale() : H / 2
    vw = stage.clientWidth; vh = stage.clientHeight; dpr = Math.min(3, window.devicePixelRatio || 1)
    cv.width = Math.round(vw * dpr); cv.height = Math.round(vh * dpr)
    fit = Math.min(vw / W, vh / H) * .985
    view.x = vw / 2 - cx * scale(); view.y = vh / 2 - cy * scale()
    clamp(); draw()
  }
  function draw() { if (!queued) { queued = true; requestAnimationFrame(paint) } }
  function paint(now) {
    queued = false
    var s = scale(), q = s * dpr / U, seen = [], more = false
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, cv.width, cv.height)
    ctx.setTransform(q, 0, 0, q, view.x * dpr, view.y * dpr)
    var x0 = -view.x / s * U, y0 = -view.y / s * U, x1 = x0 + vw / s * U, y1 = y0 + vh / s * U
    teams.forEach(function (t) {
      if (t.box[2] < x0 || t.box[0] > x1 || t.box[3] < y0 || t.box[1] > y1) return
      seen.push(t)
      var on = visited.has(t.id), w = waves[t.id]
      if (w) {
        if (!w.start) w.start = now
        var p = Math.min(1, (now - w.start) / 420)
        if (p >= 1) { delete waves[t.id]; w = null }
        else {
          more = true
          ctx.fillStyle = on ? t.gray : t.color; ctx.fill(t.path, 'evenodd')
          ctx.save(); ctx.clip(t.path, 'evenodd')
          ctx.beginPath(); ctx.arc(w.x, w.y, w.far * (1 - Math.pow(1 - p, 3)), 0, 7)
          ctx.fillStyle = on ? t.color : t.gray; ctx.fill(); ctx.restore()
        }
      }
      if (!w) { ctx.fillStyle = on ? t.color : t.gray; ctx.fill(t.path, 'evenodd') }
    })
    ctx.lineJoin = 'round'
    ctx.lineWidth = .5 / s * U; ctx.strokeStyle = 'rgba(0,0,0,.16)'; ctx.stroke(countyLines)
    ctx.lineWidth = Math.min(1.4, .5 + s * .3) / s * U; ctx.strokeStyle = '#fff'
    seen.forEach(function (t) { ctx.stroke(t.path) })
    ctx.lineWidth = Math.min(2, .5 + s * .5) / s * U; ctx.strokeStyle = 'rgba(0,0,0,.72)'; ctx.stroke(stateLines)

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    seen.forEach(function (t) {
      var size = Math.min(t.r / U * s * 1.75, 260)
      if (size < 7) return
      var x = view.x + t.cx / U * s, y = view.y + t.cy / U * s, on = visited.has(t.id)
      if (x < -size || y < -size || x > vw + size || y > vh + size) return
      var L = logo(t, size * dpr)
      if (L.ready) ctx.drawImage(sticker(L, on), x - size / 2, y - size / 2, size, size)
      else if (L.failed && size > 16) {
        ctx.font = '700 ' + size * .36 + 'px Barlow, sans-serif'
        ctx.fillStyle = on && !t.light ? '#fff' : '#222'; ctx.fillText(t.abbr, x, y)
      }
    })
    if (more) draw()
  }

  /* ---------- moving around ---------- */
  function zoomAt(f, x, y) {
    var k0 = view.k
    view.k = Math.max(1, Math.min(60, k0 * f))
    var r = view.k / k0
    view.x = x - (x - view.x) * r; view.y = y - (y - view.y) * r
    clamp(); draw()
  }
  var fly = 0
  function flyBy(f, x, y) {
    cancelAnimationFrame(fly)
    if (calm) return zoomAt(f, x, y)
    var done = 0, start = 0
    fly = requestAnimationFrame(function step(now) {
      start = start || now
      var p = Math.min(1, (now - start) / 280), e = 1 - Math.pow(1 - p, 3)
      zoomAt(Math.pow(f, e - done), x, y); done = e
      if (p < 1) fly = requestAnimationFrame(step)
    })
  }
  function at(x, y) {
    var mx = (x - view.x) / scale() * U, my = (y - view.y) / scale() * U
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    for (var i = 0; i < teams.length; i++) {
      var t = teams[i], b = t.box
      if (mx >= b[0] && mx <= b[2] && my >= b[1] && my <= b[3] && ctx.isPointInPath(t.path, mx, my, 'evenodd')) return { t: t, x: mx, y: my }
    }
  }
  var ptrs = new Map(), moved = false, gap = 0
  function pos(e) { var r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top } }
  cv.addEventListener('pointerdown', function (e) {
    if (e.button) return
    cancelAnimationFrame(fly)
    if (!ptrs.size) moved = false
    var p = pos(e); p.x0 = p.x; p.y0 = p.y
    ptrs.set(e.pointerId, p)
    if (ptrs.size > 1) { moved = true; gap = 0 }
    try { cv.setPointerCapture(e.pointerId) } catch (x) {}
    $('tip').hidden = true
  })
  cv.addEventListener('pointermove', function (e) {
    var p = pos(e), o = ptrs.get(e.pointerId)
    if (!o) { if (e.pointerType === 'mouse') hover(p); return }
    if (!moved && Math.hypot(p.x - o.x0, p.y - o.y0) < (e.pointerType === 'mouse' ? 4 : 9)) return
    moved = true
    if (ptrs.size === 1) { view.x += p.x - o.x; view.y += p.y - o.y; clamp(); draw() }
    var before = mid()
    o.x = p.x; o.y = p.y
    if (ptrs.size === 2) {
      var after = mid()
      if (gap) { view.x += after.x - before.x; view.y += after.y - before.y; zoomAt(after.d / gap, after.x, after.y) }
      gap = after.d
    }
  })
  function mid() {
    var a = Array.from(ptrs.values()), p = a[0], q = a[1] || p
    return { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, d: Math.max(1, Math.hypot(p.x - q.x, p.y - q.y)) }
  }
  cv.addEventListener('pointerup', function (e) {
    var had = ptrs.delete(e.pointerId); gap = 0
    if (had && !ptrs.size && !moved) tap(pos(e), e.pointerType !== 'mouse')
  })
  cv.addEventListener('pointercancel', function (e) { ptrs.delete(e.pointerId); gap = 0; moved = true })
  cv.addEventListener('pointerleave', function () { $('tip').hidden = true })
  // Safari sends its own pinch events; stop them from zooming the page too.
  cv.addEventListener('gesturestart', function (e) { e.preventDefault() })
  cv.addEventListener('touchmove', function (e) { if (e.touches.length > 1) e.preventDefault() }, { passive: false })
  cv.addEventListener('wheel', function (e) {
    var full = document.body.classList.contains('full')
    if (!e.ctrlKey && !e.metaKey && !full) return // plain scrolling still scrolls the page
    e.preventDefault()
    var p = pos(e), d = e.deltaMode ? e.deltaY * 16 : e.deltaY
    zoomAt(Math.exp(-Math.max(-60, Math.min(60, d)) * .01), p.x, p.y)
  }, { passive: false })

  function tap(p, touch) {
    var hit = at(p.x, p.y)
    if (!hit) return
    // Land too small to hit on purpose: zoom in on it instead of guessing.
    var px = hit.t.r / U * scale(), least = touch ? 8 : 3
    if (px < least && view.k < 59) return flyBy(Math.max(2.2, Math.min(7, least * 2 / px)), p.x, p.y)
    toggle(hit.t.id, hit)
  }
  function hover(p) {
    var h = at(p.x, p.y), tip = $('tip')
    tip.hidden = !h
    if (!h) return
    tip.textContent = h.t.name + (visited.has(h.t.id) ? ' \u2713' : '')
    tip.style.transform = 'translate(' + Math.max(4, Math.min(vw - tip.offsetWidth - 4, p.x + 12)) + 'px,' + Math.max(4, p.y - 34) + 'px)'
  }
  $('zin').onclick = function () { flyBy(2, vw / 2, vh / 2) }
  $('zout').onclick = function () { flyBy(.5, vw / 2, vh / 2) }
  $('full').onclick = function () { setFull(!document.body.classList.contains('full')) }
  function setFull(on) {
    document.body.classList.toggle('full', on)
    $('full').setAttribute('aria-pressed', on)
    $('full').setAttribute('aria-label', on ? 'Exit full screen map' : 'Full screen map')
    resize()
  }
  addEventListener('keydown', function (e) { if (e.key === 'Escape' && document.body.classList.contains('full')) setFull(false) })

  /* ---------- checking schools off ---------- */
  function toggle(id, from, quiet) {
    var t = byId[id], on = !visited.has(id)
    if (on) visited.add(id); else visited.delete(id)
    save()
    if (!calm) {
      var x = from ? from.x : t.cx, y = from ? from.y : t.cy, b = t.box
      waves[id] = { x: x, y: y, far: Math.hypot(Math.max(x - b[0], b[2] - x), Math.max(y - b[1], b[3] - y)) }
    }
    draw(); list()
    if (!quiet) toast(!canSave ? "This browser is blocking storage, so visits won't be kept" : t.name + (on ? ' visited' : ' removed'), id)
  }
  var hide
  function toast(msg, id) {
    var el = $('toast')
    el.firstElementChild.textContent = msg
    $('undo').hidden = id == null
    $('undo').onclick = function () { el.hidden = true; toggle(id, null, true) }
    el.hidden = false
    clearTimeout(hide); hide = setTimeout(function () { el.hidden = true }, 5000)
  }

  /* ---------- conference list ---------- */
  var showAll = false, confs = Array.from(new Set(teams.map(function (t) { return t.conf }))).sort(function (a, b) { return a.localeCompare(b) })
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n }
  function plain(s) { return s.normalize('NFD').replace(/[\u0300-\u036f'\u2019.]/g, '').toLowerCase() }
  function list() {
    var total = $('total'), box = $('list'), q = plain($('find').value.trim()), focus = document.activeElement && document.activeElement.dataset.id
    var count = teams.filter(function (t) { return visited.has(t.id) }).length
    total.textContent = count + '/' + teams.length + ' '
    total.appendChild(el('span', '', 'visited'))
    box.textContent = ''
    confs.forEach(function (c) {
      var all = teams.filter(function (t) { return t.conf === c }), been = all.filter(function (t) { return visited.has(t.id) })
      var rows = showAll ? all : been
      if (q) rows = plain(c).indexOf(q) >= 0 ? all : all.filter(function (t) { return plain(t.name + ' ' + t.nick + ' ' + t.abbr).indexOf(q) >= 0 })
      if (q && !rows.length) return
      var s = el('section', 'conf' + (been.length ? '' : ' none')), h = el('h3', '', c)
      h.appendChild(el('b', '', been.length + '/' + all.length)); s.appendChild(h)
      var strip = el('div', 'strip'); strip.setAttribute('aria-hidden', 'true')
      been.forEach(function (t) { var i = el('i'); i.style.background = t.color; strip.appendChild(i) })
      for (var i = been.length; i < all.length; i++) strip.appendChild(el('i'))
      s.appendChild(strip)
      var ul = el('ul')
      rows.forEach(function (t) {
        var li = el('li'), b = el('button', 'school'), im = new Image(), bx = el('span', 'bx')
        im.alt = ''; im.loading = 'lazy'; im.width = im.height = 30; im.src = logoUrl(t.id, 160)
        im.onerror = function () { im.style.visibility = 'hidden' }
        bx.innerHTML = '<svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="' + (t.light ? '#111' : '#fff') + '" stroke-width="2.4"><path d="M2 7.5 5.5 11 12 3"/></svg>'
        b.dataset.id = t.id; b.style.setProperty('--c', t.color)
        b.setAttribute('aria-pressed', visited.has(t.id))
        b.append(im, el('span', 'nm', t.name), bx)
        b.onclick = function () { toggle(t.id) }
        li.appendChild(b); ul.appendChild(li)
      })
      s.appendChild(ul); box.appendChild(s)
    })
    if (!box.children.length) box.appendChild(el('p', 'empty', 'No school or conference matches that.'))
    if (focus) { var f = box.querySelector('[data-id="' + focus + '"]'); if (f) f.focus({ preventScroll: true }) }
  }
  function mode(all) {
    showAll = all
    $('showAll').setAttribute('aria-pressed', all); $('showVisited').setAttribute('aria-pressed', !all)
    list()
  }
  $('showAll').onclick = function () { mode(true) }
  $('showVisited').onclick = function () { mode(false) }
  $('find').oninput = list

  /* ---------- backup link ---------- */
  $('backup').onclick = function () {
    if (!visited.size) return toast('Check off a school first')
    var url = location.origin + location.pathname + '#visited=' + Array.from(visited).join('.')
    var ok = function () { toast('Backup link copied') }, no = function () { prompt('Copy this link:', url) }
    if (navigator.clipboard) navigator.clipboard.writeText(url).then(ok, no); else no()
  }
  function incoming() {
    var m = /^#visited=([\d.]+)$/.exec(location.hash)
    if (!m) return
    history.replaceState(null, '', location.pathname)
    var add = Array.from(new Set(m[1].split('.').map(Number))).filter(function (i) { return byId[i] && !visited.has(i) })
    if (!add.length) return toast('Everything in that link is already on this map')
    $('restoreText').textContent = 'This link has ' + add.length + (add.length === 1 ? ' school' : ' schools') + ' not on this map yet.'
    $('restore').hidden = false
    $('restoreYes').onclick = function () { add.forEach(function (i) { visited.add(i) }); save(); $('restore').hidden = true; list(); draw() }
    $('restoreNo').onclick = function () { $('restore').hidden = true }
  }
  addEventListener('hashchange', incoming)
  addEventListener('storage', function (e) { if (e.key === KEY) { visited = new Set(read()); list(); draw() } })

  list(); incoming()
  new ResizeObserver(resize).observe(stage)
  resize()
})()
