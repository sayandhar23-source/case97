import type { CollectionConfig } from 'payload'
import { BlocksFeature, lexicalEditor } from '@payloadcms/richtext-lexical'
import { isAdmin, publishedOrAdmin } from '../access'
import { storyBlocks } from '../blocks/storyBlocks'
import { formatSlug } from '../hooks/slug'
import { setCaseNumber, setPublishedAt, setReadingTime } from '../hooks/stories'
import { themeOptions } from '../lib/themes'
import { COUNTRY_OPTIONS } from '../lib/countries'
import { carryOverLegacyCategory, legacyCategoryOnRead } from '../hooks/categories'

export const Stories: CollectionConfig = {
  slug: 'stories',
  admin: {
    useAsTitle: 'title',
    defaultColumns: ['title', 'categories', 'country', 'readCount', '_status', 'updatedAt'],
  },
  versions: { drafts: true, maxPerDoc: 25 }, // draft / publish + version history
  access: { read: publishedOrAdmin, create: isAdmin, update: isAdmin, delete: isAdmin },
  hooks: {
    beforeValidate: [carryOverLegacyCategory],
    beforeChange: [setCaseNumber, setReadingTime, setPublishedAt],
    afterRead: [legacyCategoryOnRead],
  },
  fields: [
    // Always-visible language tabs (English · Français · Español · বাংলা) with written/empty status.
    { name: 'languageTabs', type: 'ui', admin: { components: { Field: '/components/admin/LanguageTabs#LanguageTabs' } } },
    {
      type: 'tabs',
      tabs: [
        {
          label: 'Story',
          fields: [
            { name: 'title', type: 'text', required: true, localized: true },
            {
              name: 'excerpt',
              type: 'textarea',
              required: true,
              localized: true,
              admin: { description: 'Shown on cards and in Google results (≈160 characters).' },
            },
            { name: 'coverImage', type: 'relationship', relationTo: 'media', required: true },
            {
              name: 'body',
              type: 'richText',
              required: true,
              localized: true,
              editor: lexicalEditor({
                features: ({ defaultFeatures }) => [
                  ...defaultFeatures,
                  BlocksFeature({ blocks: storyBlocks }),
                ],
              }),
            },
          ],
        },
        {
          label: 'Categories & place',
          fields: [
            {
              name: 'categories',
              type: 'relationship',
              relationTo: 'categories',
              hasMany: true,
              required: true,
              admin: {
                description:
                  'Pick one or more (for example Haunted + Documentary). Categories set to “Show on homepage” get their own row on the homepage.',
              },
            },
            {
              // Older stories had a single category. It is copied into “Categories” automatically.
              name: 'category',
              type: 'relationship',
              relationTo: 'categories',
              admin: { hidden: true },
            },
            {
              name: 'country',
              type: 'select',
              required: true,
              index: true,
              options: COUNTRY_OPTIONS,
              admin: {
                description:
                  'The story’s country. It lights up on the homepage map. Type to search; Jammu & Kashmir and Ladakh are part of India.',
              },
            },
            { name: 'place', type: 'relationship', relationTo: 'places', admin: { description: 'Optional: the exact place, for the map on the story page.' } },
            { name: 'theme', type: 'select', required: true, defaultValue: 'chronicle', options: themeOptions },
            {
              name: 'creepinessLevel',
              label: 'Horror level',
              type: 'number',
              min: 0,
              max: 5,
              admin: {
                description: '0 = calm, 5 = sleep with the lights on. Also used for each country’s horror level on the map.',
                step: 1,
              },
            },
            { name: 'tags', type: 'text', hasMany: true },
            {
              name: 'relatedStories',
              type: 'relationship',
              relationTo: 'stories',
              hasMany: true,
              admin: { description: 'Optional. Leave empty to auto-suggest by category and country.' },
            },
          ],
        },
        {
          label: 'Audio',
          fields: [
            {
              name: 'audio',
              type: 'group',
              localized: true, // a separate narration per language
              fields: [
                { name: 'file', type: 'upload', relationTo: 'audio' },
                {
                  name: 'source',
                  type: 'select',
                  options: [
                    { label: 'AI narration (TTS)', value: 'tts' },
                    { label: 'Recorded narration', value: 'recorded' },
                  ],
                },
                { name: 'voice', type: 'text', admin: { description: 'TTS voice or narrator name' } },
                { name: 'durationSeconds', type: 'number' },
                { name: 'generatedAt', type: 'date', admin: { readOnly: true } },
              ],
            },
          ],
        },
        {
          label: 'SEO',
          fields: [
            {
              name: 'seo',
              type: 'group',
              fields: [
                { name: 'metaTitle', type: 'text', localized: true },
                { name: 'metaDescription', type: 'textarea', localized: true },
                { name: 'ogImage', type: 'relationship', relationTo: 'media' },
              ],
            },
          ],
        },
      ],
    },
    // Sidebar
    {
      name: 'slug',
      type: 'text',
      required: true,
      unique: true,
      index: true,
      admin: { position: 'sidebar' },
      hooks: { beforeValidate: [formatSlug('title', 'story')] },
    },
    {
      name: 'caseNumber',
      type: 'number',
      unique: true,
      admin: { position: 'sidebar', description: 'Shown as “Case No. 014”. Assigned automatically.' },
    },
    { name: 'publishedAt', type: 'date', admin: { position: 'sidebar' } },
    {
      name: 'readCount',
      label: 'Times read',
      type: 'number',
      min: 0,
      defaultValue: 0,
      index: true,
      admin: {
        position: 'sidebar',
        step: 1,
        description: 'Type the number yourself. Used for “Most read” on the homepage.',
      },
    },
    {
      name: 'isFeatured',
      type: 'checkbox',
      defaultValue: false,
      admin: { position: 'sidebar', description: 'Show in the “Featured” row on the homepage.' },
    },
    {
      name: 'premiumOnly',
      type: 'checkbox',
      defaultValue: false,
      admin: { position: 'sidebar', description: 'Whole story locked for free readers (audio is always premium).' },
    },
    {
      name: 'readingTimeMinutes',
      type: 'number',
      localized: true,
      admin: { position: 'sidebar', readOnly: true },
    },
  ],
}
