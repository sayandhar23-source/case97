'use client'

import Link from 'next/link'
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { createAtlas, type AtlasCountry, type AtlasEngine } from '@/lib/atlasEngine'
import type { AtlasStat } from '@/lib/payload'
import type { AppLocale } from '@/lib/locales'
import type { Dict } from '@/lib/i18n'

type Labels = Dict['map']

// Other names people type for a country.
const ALIAS: Record<string, string[]> = {
  GBR: ['UK', 'England', 'Scotland', 'Wales', 'Britain', 'Great Britain'],
  USA: ['US', 'USA', 'America', 'United States of America'],
  IND: ['Bharat', 'Hindustan', 'Bharot'],
  ARE: ['UAE', 'Emirates'],
  KOR: ['Korea', 'South Korea'],
  PRK: ['North Korea'],
  CZE: ['Czech Republic', 'Czech'],
  NLD: ['Holland'],
  RUS: ['Russian Federation'],
}

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ''))

function Pips({ n }: { n: number | null }) {
  const v = n ?? 0
  return (
    <span className="pips" role="img" aria-label={`${v} / 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <i key={i} className={i <= v ? 'on' : undefined} />
      ))}
    </span>
  )
}

export function WorldAtlas({ locale, stats, t }: { locale: AppLocale; stats: AtlasStat[]; t: Labels }) {
  const id = useId().replace(/:/g, '')
  const hostRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const tipRef = useRef<HTMLDivElement>(null)
  const engine = useRef<AtlasEngine | null>(null)
  const [countries, setCountries] = useState<AtlasCountry[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [sel, setSel] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [act, setAct] = useState(0)

  const byStat = useMemo(() => Object.fromEntries(stats.map((s) => [s.code, s])), [stats])
  const counts = useMemo(() => Object.fromEntries(stats.map((s) => [s.code, s.count])), [stats])
  const num = useMemo(() => new Intl.NumberFormat(locale === 'bn' ? 'bn-IN' : locale), [locale])
  const compact = useMemo(() => new Intl.NumberFormat(locale === 'bn' ? 'bn-IN' : locale, { notation: 'compact' }), [locale])

  // Country names in the reader's language (falls back to English).
  const names = useMemo(() => {
    const out: Record<string, string> = {}
    if (!countries) return out
    let dn: Intl.DisplayNames | null = null
    try {
      dn = new Intl.DisplayNames([locale === 'bn' ? 'bn-IN' : locale], { type: 'region' })
    } catch {}
    for (const c of countries) {
      let n = c.n
      if (locale !== 'en' && dn && c.i) {
        try {
          n = dn.of(c.i) || c.n
        } catch {}
      }
      out[c.a] = n
    }
    return out
  }, [countries, locale])
  const nameOf = useCallback((a: string) => names[a] ?? a, [names])

  // Load the country shapes once.
  useEffect(() => {
    let stale = false
    fetch('/data/world.json')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: AtlasCountry[]) => !stale && setCountries(d))
      .catch(() => !stale && setFailed(true))
    return () => {
      stale = true
    }
  }, [])

  // Start the map once shapes and names are ready.
  useEffect(() => {
    if (!countries || !hostRef.current || !canvasRef.current || !tipRef.current) return
    const storyWord = (n: number) => (n === 1 ? t.story : t.stories)
    const e = createAtlas({
      host: hostRef.current,
      canvas: canvasRef.current,
      tip: tipRef.current,
      countries,
      counts,
      name: (a) => names[a] ?? a,
      tipHtml: (a) => {
        const n = counts[a] ?? 0
        const nm = (names[a] ?? a).replace(/[<>&]/g, '')
        return n ? `${nm} · <em>${num.format(n)} ${storyWord(n)}</em>` : `${nm} · <span class="soon">${t.soon}</span>`
      },
      onPick: (a) => setSel(a),
    })
    engine.current = e
    return () => {
      e.destroy()
      engine.current = null
    }
  }, [countries, counts, names, num, t])

  const choose = useCallback((a: string, scroll = true) => {
    setSel(a)
    setOpen(false)
    engine.current?.focus(a)
    const host = hostRef.current
    if (scroll && host) {
      const r = host.getBoundingClientRect()
      if (r.top < 0 || r.bottom > window.innerHeight - 40) {
        const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
        host.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' })
      }
    }
  }, [])

  // “Show on map” buttons elsewhere on the page.
  useEffect(() => {
    const onFocus = (e: Event) => {
      const a = (e as CustomEvent<string>).detail
      if (!a) return
      setQ(nameOf(a))
      choose(a)
    }
    window.addEventListener('c97:focus', onFocus)
    return () => window.removeEventListener('c97:focus', onFocus)
  }, [choose, nameOf])

  // Search index: English name, local name, and common alternatives.
  const index = useMemo(
    () =>
      (countries ?? []).map((c) => ({
        a: c.a,
        keys: [c.n, names[c.a], ...(ALIAS[c.a] ?? [])].filter(Boolean).map((k) => norm(k as string)),
      })),
    [countries, names],
  )
  const results = useMemo(() => {
    const nq = norm(q)
    if (!nq) return []
    const out: [number, string][] = []
    for (const c of index) {
      let sc = -1
      for (const k of c.keys) {
        if (k.startsWith(nq)) sc = Math.max(sc, 3)
        else if (k.split(/[\s-]+/).some((w) => w.startsWith(nq))) sc = Math.max(sc, 2)
        else if (k.includes(nq)) sc = Math.max(sc, 1)
      }
      if (sc >= 0) out.push([sc + (counts[c.a] ? 0.5 : 0), c.a])
    }
    return out
      .sort((x, y) => y[0] - x[0] || nameOf(x[1]).localeCompare(nameOf(y[1])))
      .slice(0, 8)
      .map((x) => x[1])
  }, [q, index, counts, nameOf])

  const onKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      setOpen(true)
      setAct((i) => Math.min(results.length - 1, i + 1))
      e.preventDefault()
    } else if (e.key === 'ArrowUp') {
      setAct((i) => Math.max(0, i - 1))
      e.preventDefault()
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const a = results[act] ?? results[0]
      if (a) {
        setQ(nameOf(a))
        choose(a)
      }
    } else if (e.key === 'Escape') setOpen(false)
  }

  const chips = stats.slice().sort((a, b) => b.count - a.count).slice(0, 6)
  const stat = sel ? byStat[sel] : null
  const storyWord = (n: number) => (n === 1 ? t.story : t.stories)
  const listId = `${id}-list`

  return (
    <div className="atlas-wrap">
      <div className="seek">
        <label className="sr-only" htmlFor={`${id}-q`}>{t.searchLabel}</label>
        <div className="seek-box">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input
            id={`${id}-q`}
            type="search"
            autoComplete="off"
            role="combobox"
            aria-expanded={open && q.trim() !== ''}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={open && results[act] ? `${id}-o${act}` : undefined}
            placeholder={t.search}
            value={q}
            onChange={(e) => {
              setQ(e.target.value)
              setAct(0)
              setOpen(true)
            }}
            onFocus={() => setOpen(true)}
            onBlur={() => setTimeout(() => setOpen(false), 120)}
            onKeyDown={onKey}
          />
        </div>
        {open && q.trim() !== '' && (
          <ul className="seek-list" id={listId} role="listbox">
            {results.length ? (
              results.map((a, i) => {
                const n = counts[a] ?? 0
                return (
                  <li
                    key={a}
                    id={`${id}-o${i}`}
                    role="option"
                    aria-selected={i === act}
                    onMouseDown={(e) => {
                      e.preventDefault()
                      setQ(nameOf(a))
                      choose(a)
                    }}
                  >
                    <span>{nameOf(a)}</span>
                    {n ? <small>{num.format(n)} {storyWord(n)}</small> : <small className="soon">{t.soon}</small>}
                  </li>
                )
              })
            ) : (
              <li className="none" role="option" aria-selected={false} aria-disabled="true">{fill(t.noMatch, { q: q.trim() })}</li>
            )}
          </ul>
        )}
        {chips.length > 0 && (
          <div className="seek-chips">
            <span>{t.hasStories}</span>
            {chips.map((c) => (
              <button
                key={c.code}
                type="button"
                aria-pressed={sel === c.code}
                onClick={() => {
                  setQ(nameOf(c.code))
                  choose(c.code)
                }}
              >
                {nameOf(c.code)} · {num.format(c.count)}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="atlas-frame">
        <div className="atlas" ref={hostRef}>
          <canvas ref={canvasRef} role="img" aria-label={t.mapLabel} />
          {!countries && <p className="atlas-loading">{failed ? '' : t.loading}</p>}
          <div className="atlas-ctl">
            <button type="button" aria-label={t.zoomIn} onClick={() => engine.current?.zoomBy(1.8)}>+</button>
            <button type="button" aria-label={t.zoomOut} onClick={() => engine.current?.zoomBy(1 / 1.8)}>&minus;</button>
            <button
              type="button"
              aria-label={t.world}
              onClick={() => {
                setSel(null)
                engine.current?.reset()
              }}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <circle cx="12" cy="12" r="9" />
                <path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18" />
              </svg>
            </button>
          </div>
          <div className="atlas-tip" ref={tipRef} hidden />
          <p className="atlas-hint">{t.hint}</p>

          {sel && (
            <aside className="atlas-panel" aria-live="polite" key={sel}>
              <button
                type="button"
                className="ap-x"
                aria-label={t.close}
                onClick={() => {
                  setSel(null)
                  engine.current?.setSelected(null)
                }}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M6 6l12 12M18 6 6 18" />
                </svg>
              </button>
              {stat ? (
                <>
                  <p className="ap-k">{t.caseFiles}</p>
                  <h3 className="ap-h">{nameOf(sel)}</h3>
                  <p className="ap-n">
                    {num.format(stat.count)} {storyWord(stat.count)}
                    {stat.reads ? ` · ${compact.format(stat.reads)} ${t.reads}` : ''}
                  </p>
                  <div className="ap-lvl">
                    <b>{t.horrorLevel}</b>
                    <span>
                      {stat.horror == null ? '–' : num.format(Math.round(stat.horror * 10) / 10)} <small>/ {num.format(5)}</small>
                    </span>
                  </div>
                  <div className="ap-meter" aria-hidden="true">
                    {[0, 1, 2, 3, 4].map((i) => (
                      <i key={i}>
                        <b style={{ ['--f' as string]: `${Math.max(0, Math.min(1, (stat.horror ?? 0) - i)) * 100}%`, animationDelay: `${i * 0.08}s` }} />
                      </i>
                    ))}
                  </div>
                  <p className="ap-cap">
                    {stat.horror == null
                      ? t.noLevel
                      : `${t.levels[Math.min(4, Math.max(0, Math.round(stat.horror) - 1))]} · ${stat.count === 1 ? t.basedOne : fill(t.basedMany, { n: num.format(stat.count) })}`}
                  </p>
                  {stat.cats.length > 0 && (
                    <div className="bars">
                      {stat.cats.map((c) => (
                        <div className="bar" key={c.name}>
                          <span>{c.name}</span>
                          <s>
                            <i style={{ ['--f' as string]: `${(c.count / stat.cats[0].count) * 100}%` }} />
                          </s>
                          <em>{num.format(c.count)}</em>
                        </div>
                      ))}
                    </div>
                  )}
                  <ul className="ap-list">
                    {stat.top.map((s) => (
                      <li key={s.slug}>
                        {s.img ? <img src={s.img} alt="" /> : <span className="ap-noimg" />}
                        <div>
                          <Link href={`/${locale}/stories/${s.slug}`}>{s.title}</Link>
                          <small>
                            {s.cat}
                            {s.cat ? ' · ' : ''}
                            <Pips n={s.horror} />
                          </small>
                        </div>
                      </li>
                    ))}
                  </ul>
                  <Link className="ap-more" href={stat.count === 1 ? `/${locale}/stories/${stat.top[0]?.slug}` : `/${locale}/stories?country=${sel}`}>
                    {stat.count === 1 ? t.openOne : fill(t.seeAll, { n: num.format(stat.count) })}
                  </Link>
                </>
              ) : (
                <div className="ap-soon">
                  <svg viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <rect x="10" y="14" width="44" height="38" rx="2" />
                    <path d="M10 22h44M22 8v10M42 8v10" />
                    <circle cx="32" cy="37" r="9" />
                    <path d="M32 32v5l3 2" />
                  </svg>
                  <p className="ap-k">{nameOf(sel)}</p>
                  <h3 className="ap-h">{t.soon}</h3>
                  <p>{fill(t.soonBody, { c: nameOf(sel) })}</p>
                  <Link className="ap-ghost" href={`/${locale}/register`}>{t.soonCta}</Link>
                </div>
              )}
            </aside>
          )}
        </div>
      </div>
    </div>
  )
}
