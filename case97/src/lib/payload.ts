import 'server-only'
import { cache } from 'react'
import { headers } from 'next/headers'
import { getPayload, type Where } from 'payload'
import config from '@payload-config'
import type { Category, Media, Reader, SiteSetting, Story } from '@/payload-types'
import { hasPremium, type AppUser } from '@/access'
import { locales, type AppLocale } from './locales'

export const getPayloadClient = () => getPayload({ config })

export type Viewer = {
  user: AppUser
  reader: Reader | null
  isAdmin: boolean
  isPremium: boolean
}

// Who is looking at the page (a reader, the admin, or nobody). Cached per request.
export const getViewer = cache(async (): Promise<Viewer> => {
  const payload = await getPayloadClient()
  const { user } = await payload.auth({ headers: await headers() })
  const u = (user ?? null) as unknown as AppUser
  return {
    user: u,
    reader: u?.collection === 'readers' ? (user as unknown as Reader) : null,
    isAdmin: u?.collection === 'admins',
    isPremium: hasPremium(u),
  }
})

export const getSettings = cache(async (locale: AppLocale): Promise<SiteSetting> => {
  const payload = await getPayloadClient()
  return payload.findGlobal({ slug: 'site-settings', locale, depth: 2 })
})

export const getCategories = cache(async (locale: AppLocale): Promise<Category[]> => {
  const payload = await getPayloadClient()
  const res = await payload.find({ collection: 'categories', locale, limit: 50, sort: 'name', depth: 0 })
  return res.docs
})

// Matches stories in a category, including older stories saved with a single category.
const inCategory = (by: { slug?: string; id?: string | number }): Where =>
  by.slug
    ? { or: [{ 'categories.slug': { equals: by.slug } }, { 'category.slug': { equals: by.slug } }] }
    : { or: [{ categories: { in: [by.id] } }, { category: { equals: by.id } }] }

export type StoryQuery = {
  limit?: number
  page?: number
  category?: string // category slug
  categoryId?: string | number
  country?: string // country code, e.g. IND
  sort?: string
  featured?: boolean
}

export const getStories = cache(async (locale: AppLocale, opts: StoryQuery = {}) => {
  const payload = await getPayloadClient()
  const and: Where[] = [{ _status: { equals: 'published' } }]
  if (opts.category) and.push(inCategory({ slug: opts.category }))
  if (opts.categoryId) and.push(inCategory({ id: opts.categoryId }))
  if (opts.country) and.push({ country: { equals: opts.country } })
  if (opts.featured) and.push({ isFeatured: { equals: true } })
  return payload.find({
    collection: 'stories',
    locale,
    depth: 1,
    limit: opts.limit ?? 12,
    page: opts.page ?? 1,
    sort: opts.sort ?? '-publishedAt',
    where: { and },
  })
})

// Categories that have a row on the homepage, in the order set in the admin panel.
export const getHomeCategories = cache(async (locale: AppLocale): Promise<Category[]> => {
  const payload = await getPayloadClient()
  const res = await payload.find({
    collection: 'categories',
    locale,
    depth: 0,
    limit: 30,
    sort: 'homepageOrder',
    where: { showOnHomepage: { equals: true } },
  })
  return res.docs
})

// ---------- Map: one entry per country that has published stories ----------
export type AtlasStory = { title: string; slug: string; img: string | null; horror: number | null; cat: string }
export type AtlasStat = {
  code: string
  count: number
  reads: number
  horror: number | null
  cats: { name: string; count: number }[]
  top: AtlasStory[]
}

export const getAtlasStats = cache(async (locale: AppLocale): Promise<AtlasStat[]> => {
  const payload = await getPayloadClient()
  const res = await payload.find({
    collection: 'stories',
    locale,
    depth: 1,
    limit: 1000,
    pagination: false,
    where: { _status: { equals: 'published' } },
    select: {
      title: true,
      slug: true,
      country: true,
      categories: true,
      category: true,
      creepinessLevel: true,
      readCount: true,
      coverImage: true,
    },
  })
  const by = new Map<string, Story[]>()
  for (const s of res.docs as Story[]) {
    if (!s.country) continue
    const list = by.get(s.country) ?? []
    list.push(s)
    by.set(s.country, list)
  }
  const catName = (c: unknown) => (c && typeof c === 'object' ? ((c as Category).name ?? '') : '')
  return [...by.entries()].map(([code, list]) => {
    const levels = list.map((s) => s.creepinessLevel).filter((n): n is number => typeof n === 'number')
    const counts = new Map<string, number>()
    list.forEach((s) => (s.categories ?? []).forEach((c) => {
      const n = catName(c)
      if (n) counts.set(n, (counts.get(n) ?? 0) + 1)
    }))
    const top = list
      .slice()
      .sort((a, b) => (b.creepinessLevel ?? 0) - (a.creepinessLevel ?? 0) || (b.readCount ?? 0) - (a.readCount ?? 0))
      .slice(0, 4)
      .map((s) => ({
        title: s.title,
        slug: s.slug,
        img: imageUrl(s.coverImage, 'thumbnail'),
        horror: s.creepinessLevel ?? null,
        cat: catName((s.categories ?? [])[0]),
      }))
    return {
      code,
      count: list.length,
      reads: list.reduce((n, s) => n + (s.readCount ?? 0), 0),
      horror: levels.length ? levels.reduce((a, b) => a + b, 0) / levels.length : null,
      cats: [...counts.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count).slice(0, 5),
      top,
    }
  })
})

export const getStoryBySlug = cache(async (locale: AppLocale, slug: string): Promise<Story | null> => {
  const payload = await getPayloadClient()
  const res = await payload.find({
    collection: 'stories',
    locale,
    depth: 2,
    limit: 1,
    where: { slug: { equals: slug }, _status: { equals: 'published' } },
  })
  return res.docs[0] ?? null
})

export const getRelated = cache(async (locale: AppLocale, story: Story): Promise<Story[]> => {
  const picked = (story.relatedStories ?? []).filter((s): s is Story => typeof s === 'object')
  if (picked.length) return picked.slice(0, 3)
  const payload = await getPayloadClient()
  const catIds = (story.categories ?? []).map((c) => (typeof c === 'object' ? c.id : c))
  const similar: Where[] = []
  if (catIds.length) similar.push({ categories: { in: catIds } })
  if (story.country) similar.push({ country: { equals: story.country } })
  const res = similar.length
    ? await payload.find({
        collection: 'stories',
        locale,
        depth: 1,
        limit: 3,
        sort: '-publishedAt',
        where: { and: [{ _status: { equals: 'published' } }, { id: { not_equals: story.id } }, { or: similar }] },
      })
    : { docs: [] as Story[] }
  if (res.docs.length >= 3) return res.docs
  const more = await payload.find({
    collection: 'stories',
    locale,
    depth: 1,
    limit: 3,
    sort: '-publishedAt',
    where: { _status: { equals: 'published' }, id: { not_in: [story.id, ...res.docs.map((d) => d.id)] } },
  })
  return [...res.docs, ...more.docs].slice(0, 3)
})

// Cloudinary resizes on the fly: we insert a transformation into the image link.
// f_auto/q_auto serve WebP or AVIF at the best quality for each visitor's device.
const SIZES = {
  thumbnail: 'c_fill,g_auto,w_400,h_300',
  card: 'c_fill,g_auto,w_768,h_512',
  page: 'c_limit,w_1200',
  hero: 'c_limit,w_1920',
} as const
const CLOUDINARY = /^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(.+)$/

export const imageUrl = (
  media: Media | string | number | null | undefined,
  size: keyof typeof SIZES = 'card',
): string | null => {
  if (!media || typeof media !== 'object' || !media.url) return null
  const m = media.url.match(CLOUDINARY)
  return m ? `${m[1]}${SIZES[size]},f_auto,q_auto/${m[2]}` : media.url
}

export const asMedia = (m: unknown): Media | null => (m && typeof m === 'object' ? (m as Media) : null)

// Which languages a story is really written in (title and text both filled in).
// Without this check, untranslated stories silently fall back to English.
export const getAvailableLocales = cache(async (id: string | number): Promise<AppLocale[]> => {
  const payload = await getPayloadClient()
  const doc = await payload.findByID({ collection: 'stories', id, locale: 'all', fallbackLocale: false, depth: 0 })
  const title = (doc.title ?? {}) as unknown as Record<string, string | null | undefined>
  const body = (doc.body ?? {}) as unknown as Record<string, { root?: { children?: unknown[] } } | null | undefined>
  return locales.filter((l) => Boolean(title[l]?.trim()) && (body[l]?.root?.children?.length ?? 0) > 0)
})
