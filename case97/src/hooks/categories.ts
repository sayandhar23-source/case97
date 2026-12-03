import type { CollectionAfterReadHook, CollectionBeforeValidateHook } from 'payload'

// Stories used to have one “category”. They now have “categories” (one or more).
// These hooks carry an old single category over, so nothing needs migrating by hand.

type Rel = string | number | { id: string | number } | null | undefined

const isEmpty = (v: unknown) => !Array.isArray(v) || v.length === 0

// When a story is saved, an old single category becomes its first category.
export const carryOverLegacyCategory: CollectionBeforeValidateHook = ({ data, originalDoc }) => {
  if (!data) return data
  const legacy = (data.category ?? originalDoc?.category) as Rel
  const current = data.categories ?? originalDoc?.categories
  if (isEmpty(current) && legacy) {
    data.categories = [typeof legacy === 'object' ? legacy.id : legacy]
  }
  return data
}

// When an old story is read (website or admin), show its single category as “categories”.
export const legacyCategoryOnRead: CollectionAfterReadHook = ({ doc }) => {
  if (doc && isEmpty(doc.categories) && doc.category) doc.categories = [doc.category]
  return doc
}
