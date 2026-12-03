import Link from 'next/link'
import type { Story } from '@/payload-types'
import { Ad } from '@/components/Ad'
import { IconCheck } from '@/components/Icons'
import { JournalCard, SlideCard } from '@/components/home/HomeCards'
import { Slider } from '@/components/home/Slider'
import { WorldAtlas } from '@/components/home/WorldAtlas'
import { getDict, toLocale, type Dict } from '@/lib/i18n'
import type { AppLocale } from '@/lib/locales'
import { getAtlasStats, getHomeCategories, getSettings, getStories, getViewer } from '@/lib/payload'

function Row({ title, href, stories, locale, t, ranked }: {
  title: string
  href?: string
  stories: Story[]
  locale: AppLocale
  t: Dict
  ranked?: boolean
}) {
  if (!stories.length) return null
  return (
    <section className="hrow wrap">
      <div className="hrow-head">
        <h2>{title}</h2>
        {href ? <Link href={href}>{t.home.seeAll}</Link> : null}
      </div>
      <Slider label={title} prev={t.home.prev} next={t.home.next}>
        {stories.map((s, i) => (
          <SlideCard key={s.id} s={s} locale={locale} t={t} rank={ranked ? i + 1 : undefined} />
        ))}
      </Slider>
    </section>
  )
}

export default async function Home({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const [settings, viewer, stats, homeCats, newest, mostRead, flagged] = await Promise.all([
    getSettings(locale),
    getViewer(),
    getAtlasStats(locale),
    getHomeCategories(locale),
    getStories(locale, { limit: 6, sort: '-publishedAt' }),
    getStories(locale, { limit: 10, sort: '-readCount' }),
    getStories(locale, { limit: 10, featured: true }),
  ])
  const catRows = await Promise.all(
    homeCats.map(async (c) => ({ c, docs: (await getStories(locale, { categoryId: c.id, limit: 12 })).docs })),
  )

  // Featured: stories picked in Site Settings first, then stories ticked “Is featured”.
  const picked = (settings.featuredStories ?? []).filter(
    (s): s is Story => typeof s === 'object' && s !== null && s._status === 'published',
  )
  const featured = [...picked, ...flagged.docs.filter((s) => !picked.some((p) => p.id === s.id))]
  const popular = mostRead.docs.filter((s) => (s.readCount ?? 0) > 0)
  const pricing = settings.pricing

  return (
    <div className="home">
      <section className="h-hero">
        <div className="wrap">
          <h1>{t.home.heroTitle}</h1>
          <p className="h-lede">{t.home.heroLede}</p>
          <WorldAtlas locale={locale} stats={stats} t={t.map} />
        </div>
      </section>

      <div className="h-ad">
        <Ad settings={settings} viewer={viewer} slot="slotHomeBanner" label={t.common.ad} />
      </div>

      <Row title={t.home.featured} stories={featured} locale={locale} t={t} />

      {newest.docs.length > 0 && (
        <section className="journal">
          <div className="wrap">
            <h2>{t.home.newTitle}</h2>
            <p className="journal-sub">{t.home.newSub}</p>
            <div className="journal-grid">
              {newest.docs.map((s) => (
                <JournalCard key={s.id} s={s} locale={locale} t={t} />
              ))}
            </div>
            <Link className="journal-more" href={`/${locale}/stories`}>{t.home.viewAll}</Link>
          </div>
        </section>
      )}

      <Row title={t.home.mostRead} stories={popular} locale={locale} t={t} ranked />

      {catRows.map(({ c, docs }) => (
        <Row key={c.id} title={c.name} href={`/${locale}/stories?category=${c.slug}`} stories={docs} locale={locale} t={t} />
      ))}

      {!featured.length && !newest.docs.length && (
        <section className="wrap section"><p className="empty">{t.home.empty}</p></section>
      )}

      {!viewer.isPremium && (
        <section className="wrap section band-grid h-premium">
          <div>
            <h2>{t.home.premiumTitle}</h2>
            <p>{t.home.premiumBody}</p>
          </div>
          <div className="price-card">
            <div className="price">₹{pricing?.inrMonthly ?? 299}<small>{t.premium.perMonth} {t.premium.india}</small></div>
            <div style={{ color: 'var(--bone-2)' }}>${pricing?.usdMonthly ?? 4.99} · €{pricing?.eurMonthly ?? 4.99} {t.premium.perMonth} {t.premium.intl}</div>
            <ul className="ticks">
              {t.premium.features.map((f) => <li key={f}><IconCheck />{f}</li>)}
            </ul>
            <Link className="btn btn-ember" href={`/${locale}/premium`}>{t.home.premiumCta}</Link>
          </div>
        </section>
      )}
    </div>
  )
}
