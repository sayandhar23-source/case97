import Link from 'next/link'
import type { Category, Place, Story } from '@/payload-types'
import type { AppLocale } from '@/lib/locales'
import type { Dict } from '@/lib/i18n'
import { COUNTRY_BY_CODE } from '@/lib/countries'
import { imageUrl } from '@/lib/payload'
import { MapPin } from './MapPin'

const nf = (locale: AppLocale, compact = false) =>
  new Intl.NumberFormat(locale === 'bn' ? 'bn-IN' : locale, compact ? { notation: 'compact' } : undefined)

// Country name in the reader's language.
export function countryName(code: string | null | undefined, locale: AppLocale): string {
  if (!code) return ''
  const c = COUNTRY_BY_CODE[code]
  if (!c) return code
  if (locale !== 'en' && c.a2) {
    try {
      return new Intl.DisplayNames([locale === 'bn' ? 'bn-IN' : locale], { type: 'region' }).of(c.a2) || c.name
    } catch {}
  }
  return c.name
}

function Pips({ n }: { n: number | null | undefined }) {
  const v = n ?? 0
  return (
    <span className="pips" role="img" aria-label={`${v} / 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <i key={i} className={i <= v ? 'on' : undefined} />
      ))}
    </span>
  )
}

const firstCat = (s: Story) => {
  const c = (s.categories ?? [])[0]
  return c && typeof c === 'object' ? (c as Category).name : ''
}
const region = (s: Story, locale: AppLocale) => {
  const p = typeof s.place === 'object' ? (s.place as Place | null) : null
  return p?.region || countryName(s.country, locale)
}

function Meta({ s, locale, t }: { s: Story; locale: AppLocale; t: Dict }) {
  const cn = countryName(s.country, locale)
  return (
    <p className="card-meta">
      {s.readingTimeMinutes ? <span>{nf(locale).format(s.readingTimeMinutes)} {t.common.minRead}</span> : null}
      {typeof s.creepinessLevel === 'number' ? <Pips n={s.creepinessLevel} /> : null}
      {s.readCount ? <span>{nf(locale, true).format(s.readCount)} {t.map.reads}</span> : null}
      {s.country ? <MapPin code={s.country} name={cn} label={t.home.showOnMap.replace('{c}', cn)} /> : null}
    </p>
  )
}

// Big image card used in the sliders (Featured, Most read, category rows).
export function SlideCard({ s, locale, t, rank }: { s: Story; locale: AppLocale; t: Dict; rank?: number }) {
  const img = imageUrl(s.coverImage, 'card')
  const kicker = [firstCat(s), region(s, locale)].filter(Boolean).join(' · ')
  return (
    <article className="slide">
      {img ? <img src={img} alt="" loading="lazy" /> : null}
      <span className="slide-shade" aria-hidden="true" />
      <Link href={`/${locale}/stories/${s.slug}`} className="slide-link" tabIndex={-1} aria-hidden="true" />
      {rank ? <span className="slide-rank" aria-hidden="true">{nf(locale).format(rank)}</span> : null}
      <div className="slide-body">
        {kicker ? <p className="slide-k">{kicker}</p> : null}
        <h3>
          <Link href={`/${locale}/stories/${s.slug}`}>{s.title}</Link>
        </h3>
        <Meta s={s} locale={locale} t={t} />
      </div>
    </article>
  )
}

// Journal-style entry used for “Newly added”.
export function JournalCard({ s, locale, t }: { s: Story; locale: AppLocale; t: Dict }) {
  const img = imageUrl(s.coverImage, 'thumbnail')
  const kicker = [firstCat(s), region(s, locale)].filter(Boolean).join(' · ')
  return (
    <article className="jcard">
      <Link href={`/${locale}/stories/${s.slug}`} className="jphoto" tabIndex={-1} aria-hidden="true">
        {img ? <img src={img} alt="" loading="lazy" /> : null}
      </Link>
      <div>
        {kicker ? <p className="jk">{kicker}</p> : null}
        <h3>
          <Link href={`/${locale}/stories/${s.slug}`}>{s.title}</Link>
        </h3>
        <p className="jex">{s.excerpt}</p>
        <Meta s={s} locale={locale} t={t} />
      </div>
    </article>
  )
}
