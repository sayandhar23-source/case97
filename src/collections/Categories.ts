import type { CollectionConfig } from 'payload'
import { isAdmin } from '../access'
import { formatSlug } from '../hooks/slug'
import { themeOptions } from '../lib/themes'

export const Categories: CollectionConfig = {
  slug: 'categories',
  admin: {
    useAsTitle: 'name',
    defaultColumns: ['name', 'showOnHomepage', 'homepageOrder', 'slug'],
    description: 'Stories can have several categories. Tick “Show on homepage” to give a category its own row of stories there.',
  },
  access: { read: () => true, create: isAdmin, update: isAdmin, delete: isAdmin },
  fields: [
    { name: 'name', type: 'text', required: true, localized: true },
    {
      name: 'slug',
      type: 'text',
      required: true,
      unique: true,
      index: true,
      admin: { position: 'sidebar' },
      hooks: { beforeValidate: [formatSlug('name', 'category')] },
    },
    { name: 'description', type: 'textarea', localized: true },
    {
      name: 'defaultTheme',
      type: 'select',
      options: themeOptions,
      admin: { description: 'Pre-selected theme for new stories in this category.' },
    },
    { name: 'coverImage', type: 'relationship', relationTo: 'media' },
    {
      name: 'showOnHomepage',
      label: 'Show on homepage',
      type: 'checkbox',
      defaultValue: false,
      admin: { position: 'sidebar', description: 'Adds a row of this category’s stories to the homepage.' },
    },
    {
      name: 'homepageOrder',
      label: 'Homepage order',
      type: 'number',
      defaultValue: 10,
      admin: {
        position: 'sidebar',
        description: 'Lower numbers appear higher on the homepage.',
        condition: (data) => Boolean(data?.showOnHomepage),
      },
    },
  ],
}
