// The ancient world map on the homepage: a canvas with parchment, inked
// country borders and glowing wax seals on countries that have stories.
// Browser-only. Country shapes come from /data/world.json (Natural Earth,
// India point-of-view boundaries: Jammu & Kashmir and Ladakh are part of India).

export type AtlasCountry = {
  a: string // country code, e.g. IND
  n: string // English name
  i?: string // two-letter code, for names in the reader's language
  c: [number, number] // label point [lon, lat]
  b: [number, number, number, number] // main bounding box [lonMin, latMin, lonMax, latMax]
  r: number[][] // rings: flat [lon*20, lat*20, ...]
}

export type AtlasEngine = {
  focus: (code: string) => void
  reset: () => void
  zoomBy: (f: number) => void
  setSelected: (code: string | null) => void
  destroy: () => void
}

type Opts = {
  host: HTMLElement
  canvas: HTMLCanvasElement
  tip: HTMLElement
  countries: AtlasCountry[]
  counts: Record<string, number>
  name: (code: string) => string
  tipHtml: (code: string) => string
  onPick: (code: string) => void
}

const T = {
  paper: ['#f1dfb0', '#dcbf86', '#9c7640'],
  ink: '#3a2410',
  soft: 'rgba(58,36,16,.22)',
  land: 'rgba(150,110,55,.17)',
  story: 'rgba(150,32,24,.2)',
  hover: 'rgba(150,32,24,.16)',
  sel: 'rgba(150,32,24,.34)',
  grat: 'rgba(70,45,20,.14)',
  seal: '#9b1d17',
  glow: '200,45,30',
  sealTxt: '#fbe9d0',
  vign: 0.55,
}

type Shape = { p: Path2D; bb: [number, number, number, number] }

function seeded(seed: number) {
  let s = seed
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}

function makePaper(w: number, h: number, dpr: number) {
  const c = document.createElement('canvas')
  c.width = Math.max(1, w * dpr)
  c.height = Math.max(1, h * dpr)
  const x = c.getContext('2d')!
  x.scale(dpr, dpr)
  const g = x.createRadialGradient(w * 0.45, h * 0.42, Math.min(w, h) * 0.1, w * 0.5, h * 0.5, Math.max(w, h) * 0.75)
  g.addColorStop(0, T.paper[0])
  g.addColorStop(0.65, T.paper[1])
  g.addColorStop(1, T.paper[2])
  x.fillStyle = g
  x.fillRect(0, 0, w, h)
  const R = seeded(97)
  for (let i = 0; i < 16; i++) {
    const sx = R() * w, sy = R() * h, sr = 20 + R() * Math.min(w, h) * 0.22
    const sg = x.createRadialGradient(sx, sy, 0, sx, sy, sr)
    sg.addColorStop(0, `rgba(110,70,25,${0.05 + R() * 0.08})`)
    sg.addColorStop(0.7, `rgba(110,70,25,${0.02 + R() * 0.04})`)
    sg.addColorStop(1, 'rgba(110,70,25,0)')
    x.fillStyle = sg
    x.beginPath()
    x.arc(sx, sy, sr, 0, 7)
    x.fill()
  }
  // fold creases
  x.strokeStyle = 'rgba(90,60,25,.12)'
  x.lineWidth = 1
  ;[w / 3, (2 * w) / 3].forEach((fx) => {
    x.beginPath()
    x.moveTo(fx + R() * 4, 0)
    x.lineTo(fx - R() * 4, h)
    x.stroke()
  })
  x.beginPath()
  x.moveTo(0, h / 2)
  x.lineTo(w, h / 2 + R() * 4)
  x.stroke()
  // grain
  const nw = Math.max(1, Math.min(512, (w * dpr) | 0)), nh = Math.max(1, Math.min(512, (h * dpr) | 0))
  const nc = document.createElement('canvas')
  nc.width = nw
  nc.height = nh
  const nx = nc.getContext('2d')!
  const n = nx.createImageData(nw, nh)
  for (let i = 0; i < n.data.length; i += 4) {
    const v = R() * 255
    n.data[i] = n.data[i + 1] = n.data[i + 2] = v
    n.data[i + 3] = 14
  }
  nx.putImageData(n, 0, 0)
  x.setTransform(1, 0, 0, 1, 0, 0)
  x.globalCompositeOperation = 'multiply'
  x.fillStyle = x.createPattern(nc, 'repeat')!
  x.fillRect(0, 0, c.width, c.height)
  x.globalCompositeOperation = 'source-over'
  return c
}

function makeVignette(w: number, h: number, dpr: number) {
  const c = document.createElement('canvas')
  c.width = Math.max(1, w * dpr)
  c.height = Math.max(1, h * dpr)
  const x = c.getContext('2d')!
  x.scale(dpr, dpr)
  const g = x.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.hypot(w, h) * 0.62)
  g.addColorStop(0, 'rgba(40,20,5,0)')
  g.addColorStop(1, `rgba(40,20,5,${T.vign})`)
  x.fillStyle = g
  x.fillRect(0, 0, w, h)
  return c
}

function compass(x: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  x.save()
  x.translate(cx, cy)
  x.strokeStyle = T.ink
  x.fillStyle = T.ink
  x.globalAlpha = 0.75
  x.lineWidth = 1
  x.beginPath()
  x.arc(0, 0, r * 1.08, 0, 7)
  x.stroke()
  x.beginPath()
  x.arc(0, 0, r * 0.92, 0, 7)
  x.stroke()
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8
    const L = i % 4 === 0 ? r : i % 2 ? r * 0.42 : r * 0.66
    const wd = i % 4 === 0 ? r * 0.16 : r * 0.09
    x.save()
    x.rotate(a)
    x.beginPath()
    x.moveTo(0, -L)
    x.lineTo(wd, 0)
    x.lineTo(0, wd * 0.4)
    x.lineTo(-wd, 0)
    x.closePath()
    if (i % 2) x.stroke()
    else x.fill()
    x.restore()
  }
  x.font = `600 ${r * 0.42}px "IM Fell English", Georgia, serif`
  x.textAlign = 'center'
  x.textBaseline = 'bottom'
  x.fillText('N', 0, -r * 1.12)
  x.restore()
}

export function createAtlas(o: Opts): AtlasEngine {
  const { host, canvas: cv, tip, countries, counts } = o
  const ctx = cv.getContext('2d')!
  const hit = document.createElement('canvas').getContext('2d')!
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  // Build country shapes once, in world units (x = lon, y = -lat).
  const shapes: Record<string, Shape> = {}
  const all = new Path2D()
  const story = new Path2D()
  const byCode: Record<string, AtlasCountry> = {}
  for (const c of countries) {
    byCode[c.a] = c
    const p = new Path2D()
    let x0 = 999, y0 = 999, x1 = -999, y1 = -999
    for (const r of c.r) {
      for (let i = 0; i < r.length; i += 2) {
        const x = r[i] / 20, y = -r[i + 1] / 20
        if (i) p.lineTo(x, y)
        else p.moveTo(x, y)
        if (x < x0) x0 = x
        if (x > x1) x1 = x
        if (y < y0) y0 = y
        if (y > y1) y1 = y
      }
      p.closePath()
    }
    shapes[c.a] = { p, bb: [x0, y0, x1, y1] }
    all.addPath(p)
    if (counts[c.a]) story.addPath(p)
  }
  const grat = new Path2D()
  for (let l = -180; l <= 180; l += 15) {
    grat.moveTo(l, -84)
    grat.lineTo(l, 60)
  }
  for (let a = -60; a <= 84; a += 15) {
    grat.moveTo(-180, -a)
    grat.lineTo(180, -a)
  }
  const sealCodes = Object.keys(counts).filter((c) => byCode[c])

  let W = 1, H = 1, dpr = 1, s0 = 1
  let paper: HTMLCanvasElement | null = null, vign: HTMLCanvasElement | null = null, cache: HTMLCanvasElement | null = null
  let dirty = true, raf = 0, alive = true
  let hov: string | null = null, sel: string | null = null
  let anim: { a: View; b: View; t0: number; d: number } | null = null
  type View = { x: number; y: number; s: number }
  const V: View = { x: 12, y: 14, s: 1 }
  const HOME = { x: 12, y: 14 }

  const fit = () => Math.min(W / 360, H / 140)
  const toS = (lo: number, la: number): [number, number] => [W / 2 + (lo - V.x) * V.s, H / 2 - (la - V.y) * V.s]
  const toW = (px: number, py: number): [number, number] => [V.x + (px - W / 2) / V.s, V.y - (py - H / 2) / V.s]
  const world = (x: CanvasRenderingContext2D) =>
    x.setTransform(dpr * V.s, 0, 0, dpr * V.s, dpr * (W / 2 - V.x * V.s), dpr * (H / 2 + V.y * V.s))

  function clamp() {
    V.x = Math.max(-180, Math.min(180, V.x))
    V.y = Math.max(-58, Math.min(84, V.y))
    if (V.s <= s0 * 1.001) {
      V.x = HOME.x
      V.y = HOME.y
    }
  }
  function touchMode() {
    cv.style.touchAction = V.s > s0 * 1.05 ? 'none' : 'pan-y'
  }
  function size() {
    const r = host.getBoundingClientRect()
    if (!r.width || !r.height) return
    const wasHome = !paper || Math.abs(V.s - s0) < 1e-6
    dpr = Math.min(window.devicePixelRatio || 1, 2)
    W = r.width
    H = r.height
    cv.width = W * dpr
    cv.height = H * dpr
    s0 = fit()
    if (wasHome) {
      V.s = s0
      V.x = HOME.x
      V.y = HOME.y
    } else V.s = Math.max(V.s, s0)
    paper = makePaper(W, H, dpr)
    vign = makeVignette(W, H, dpr)
    cache = document.createElement('canvas')
    cache.width = cv.width
    cache.height = cv.height
    dirty = true
    touchMode()
  }

  function renderBase() {
    if (!cache || !paper) return
    const x = cache.getContext('2d')!
    x.setTransform(1, 0, 0, 1, 0, 0)
    x.clearRect(0, 0, cache.width, cache.height)
    x.drawImage(paper, 0, 0)
    world(x)
    const px = 1 / V.s
    x.strokeStyle = T.grat
    x.lineWidth = px * 0.8
    x.stroke(grat)
    x.fillStyle = T.land
    x.fill(all, 'evenodd')
    x.fillStyle = T.story
    x.fill(story, 'evenodd')
    x.lineJoin = 'round'
    x.strokeStyle = T.soft
    x.lineWidth = px * 2.6
    x.stroke(all)
    x.strokeStyle = T.ink
    x.lineWidth = px * (V.s > s0 * 3 ? 1 : 0.75)
    x.stroke(all)
    x.setTransform(dpr, 0, 0, dpr, 0, 0)
    compass(x, W - 58, H - 70, Math.min(44, W * 0.045))
    dirty = false
  }

  function labels(x: CanvasRenderingContext2D) {
    if (V.s < s0 * 2.1) return
    let n = 0
    x.textAlign = 'center'
    x.textBaseline = 'top'
    for (const c of countries) {
      const S = shapes[c.a]
      const bw = (S.bb[2] - S.bb[0]) * V.s
      if (bw < 70 && c.a !== sel) continue
      const [sx, sy] = toS(c.c[0], c.c[1])
      if (sx < -50 || sx > W + 50 || sy < -20 || sy > H + 20) continue
      const big = c.a === sel
      x.font = `italic ${big ? '600 20px' : '13px'} "IM Fell English", "Tiro Bangla", Georgia, serif`
      x.fillStyle = T.ink
      x.globalAlpha = big ? 1 : 0.7
      x.fillText(o.name(c.a), sx, sy + (counts[c.a] ? 14 : -6))
      if (++n > 60) break
    }
    x.globalAlpha = 1
  }

  function seals(x: CanvasRenderingContext2D, t: number) {
    sealCodes.forEach((a, i) => {
      const c = byCode[a]
      const [sx, sy] = toS(c.c[0], c.c[1])
      if (sx < -30 || sx > W + 30 || sy < -30 || sy > H + 30) return
      const on = a === sel || a === hov
      const z = Math.min(1.6, 1 + (V.s / s0 - 1) * 0.06)
      const r = (on ? 10 : 7.5) * z
      const pr = reduce ? 0.5 : (t * 0.65 + i * 0.31) % 1
      const gr = r + 6 + pr * (on ? 26 : 18)
      const g = x.createRadialGradient(sx, sy, r * 0.4, sx, sy, gr)
      g.addColorStop(0, `rgba(${T.glow},${0.55 * (1 - pr * 0.7)})`)
      g.addColorStop(1, `rgba(${T.glow},0)`)
      x.fillStyle = g
      x.beginPath()
      x.arc(sx, sy, gr, 0, 7)
      x.fill()
      x.fillStyle = T.seal
      x.beginPath()
      x.arc(sx, sy, r, 0, 7)
      x.fill()
      x.strokeStyle = 'rgba(255,220,190,.55)'
      x.lineWidth = 1
      x.beginPath()
      x.arc(sx, sy, r - 2, 0, 7)
      x.stroke()
      const label = counts[a] > 99 ? '99+' : String(counts[a])
      x.fillStyle = T.sealTxt
      x.font = `700 ${Math.round(r * (label.length > 2 ? 0.8 : 1.15))}px Inter, system-ui, sans-serif`
      x.textAlign = 'center'
      x.textBaseline = 'middle'
      x.fillText(label, sx, sy + 0.5)
    })
  }

  function frame(ms: number) {
    if (!alive) return
    const t = ms / 1000
    if (anim) {
      const u = Math.min(1, (ms - anim.t0) / anim.d)
      const e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2
      V.x = anim.a.x + (anim.b.x - anim.a.x) * e
      V.y = anim.a.y + (anim.b.y - anim.a.y) * e
      V.s = anim.a.s * Math.pow(anim.b.s / anim.a.s, e)
      dirty = true
      if (u >= 1) {
        anim = null
        touchMode()
      }
    }
    if (dirty) renderBase()
    if (cache && vign) {
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, cv.width, cv.height)
      ctx.drawImage(cache, 0, 0)
      world(ctx)
      const px = 1 / V.s
      if (hov && hov !== sel && shapes[hov]) {
        ctx.fillStyle = T.hover
        ctx.fill(shapes[hov].p, 'evenodd')
      }
      if (sel && shapes[sel]) {
        ctx.fillStyle = T.sel
        ctx.fill(shapes[sel].p, 'evenodd')
        ctx.strokeStyle = T.ink
        ctx.lineWidth = px * 2
        ctx.stroke(shapes[sel].p)
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      labels(ctx)
      seals(ctx, t)
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.drawImage(vign, 0, 0)
    }
    raf = requestAnimationFrame(frame)
  }

  function pick(px: number, py: number): string | null {
    const [lo, la] = toW(px, py)
    const wx = lo, wy = -la
    for (const a in shapes) {
      const b = shapes[a].bb
      if (wx < b[0] || wx > b[2] || wy < b[1] || wy > b[3]) continue
      if (hit.isPointInPath(shapes[a].p, wx, wy, 'evenodd')) return a
    }
    // small countries: snap to a nearby seal
    let best: string | null = null, bd = 22
    for (const a of sealCodes) {
      const [sx, sy] = toS(byCode[a].c[0], byCode[a].c[1])
      const d = Math.hypot(sx - px, sy - py)
      if (d < bd) {
        bd = d
        best = a
      }
    }
    return best
  }

  function animateTo(b: View, d = 950) {
    anim = { a: { ...V }, b, t0: performance.now(), d: reduce ? 1 : d }
  }
  // The story panel covers the right side (desktop) or the bottom (phone).
  function inset() {
    if (W > 720) {
      const pw = Math.min(340, W * 0.46) + 24
      return { dx: pw / 2, dy: 0, w: W - pw, h: H }
    }
    const ph = Math.min(H * 0.6, H - 80)
    return { dx: 0, dy: ph / 2, w: W, h: H - ph }
  }
  function focus(a: string) {
    const c = byCode[a]
    if (!c) return
    sel = a
    const [lo0, la0, lo1, la1] = c.b
    const bw = Math.max(lo1 - lo0, 7), bh = Math.max(la1 - la0, 5)
    const ins = inset()
    const s = Math.max(s0 * 1.2, Math.min(s0 * 16, Math.min(ins.w / (bw * 1.7), ins.h / (bh * 1.7))))
    const cx = (lo0 + lo1) / 2, cy = (la0 + la1) / 2
    animateTo({ x: cx + ins.dx / s, y: cy - ins.dy / s, s })
  }
  function reset() {
    sel = null
    animateTo({ x: HOME.x, y: HOME.y, s: s0 })
  }
  function zoomBy(f: number, px = W / 2, py = H / 2) {
    const [lo, la] = toW(px, py)
    const s = Math.max(s0, Math.min(s0 * 18, V.s * f))
    if (s <= s0 * 1.001) return animateTo({ x: HOME.x, y: HOME.y, s: s0 }, 500)
    animateTo({ x: lo - (px - W / 2) / s, y: la + (py - H / 2) / s, s }, 500)
  }

  // ---- pointer handling ----
  let down: { x: number; y: number; vx: number; vy: number } | null = null
  let drag = false
  const off: Array<() => void> = []
  const on = <K extends keyof HTMLElementEventMap>(t: HTMLElement, e: K, f: (ev: HTMLElementEventMap[K]) => void) => {
    t.addEventListener(e, f as EventListener)
    off.push(() => t.removeEventListener(e, f as EventListener))
  }
  on(cv, 'pointerdown', (e) => {
    down = { x: e.clientX, y: e.clientY, vx: V.x, vy: V.y }
    drag = false
  })
  on(cv, 'pointermove', (e) => {
    const r = cv.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top
    if (down && (e.buttons || e.pointerType !== 'mouse')) {
      const dx = e.clientX - down.x, dy = e.clientY - down.y
      if (!drag && Math.hypot(dx, dy) > 5 && V.s > s0 * 1.02) {
        drag = true
        cv.setPointerCapture(e.pointerId)
        cv.classList.add('drag')
        anim = null
      }
      if (drag) {
        V.x = down.vx - dx / V.s
        V.y = down.vy + dy / V.s
        clamp()
        dirty = true
        tip.hidden = true
        return
      }
    }
    const a = pick(px, py)
    hov = a
    cv.classList.toggle('over', !!a)
    if (a && e.pointerType === 'mouse') {
      tip.innerHTML = o.tipHtml(a)
      tip.style.left = `${px}px`
      tip.style.top = `${py}px`
      tip.hidden = false
    } else tip.hidden = true
  })
  on(cv, 'pointerup', (e) => {
    const was = drag
    drag = false
    cv.classList.remove('drag')
    if (!down) return
    down = null
    if (was) return
    const r = cv.getBoundingClientRect()
    const a = pick(e.clientX - r.left, e.clientY - r.top)
    if (a) {
      focus(a)
      o.onPick(a)
    }
  })
  on(cv, 'pointerleave', () => {
    if (!drag) {
      hov = null
      tip.hidden = true
    }
  })
  on(cv, 'pointercancel', () => {
    down = null
    drag = false
    cv.classList.remove('drag')
  })
  on(cv, 'dblclick', (e) => {
    const r = cv.getBoundingClientRect()
    zoomBy(2, e.clientX - r.left, e.clientY - r.top)
  })

  const ro = new ResizeObserver(size)
  ro.observe(host)
  size()
  raf = requestAnimationFrame(frame)

  return {
    focus,
    reset,
    zoomBy: (f) => zoomBy(f),
    setSelected: (a) => {
      sel = a
    },
    destroy() {
      alive = false
      cancelAnimationFrame(raf)
      ro.disconnect()
      off.forEach((f) => f())
    },
  }
}
