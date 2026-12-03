# Case97

Real stories of historical and haunted places, in English, Français, Español and বাংলা.
Next.js 16 + Payload CMS 3 + MongoDB Atlas.

## Quick start

Requires **Node.js 22.23.4+ or 24.22.1+** (`node -v`).

```bash
npm install
cp .env.example .env     # fill in DATABASE_URI and PAYLOAD_SECRET at minimum
npm run dev
```

1. Open **http://localhost:3000/admin** and create your admin account (email + password).
   This is the only admin that can ever exist. Nobody can create a second one.
2. Stop the server, then load the demo stories:
   ```bash
   npm run seed            # 5 demo stories with illustrations
   npm run seed -- --fresh # wipe the demo content and add it again
   ```
3. `npm run dev` again and open **http://localhost:3000**.

What you only need to fill in `.env` to start: `DATABASE_URI`, `PAYLOAD_SECRET`, `NEXT_PUBLIC_SERVER_URL`.
Everything else is optional while developing:

| Not set yet | What happens instead |
|---|---|
| Cloudinary keys | Only affects audio: files are saved in the project's `/audio` folder (local only). Images never need keys |
| Brevo SMTP key | Emails aren't sent. Their links (confirm email, reset password) are printed in the terminal, so you can click them |
| Google Maps key | A basic Google map embed is used |
| AdSense IDs | No ads. In development, a dashed box shows where ads will go |

## Accounts

- **Admin (you)**: logs in only at `/admin`. Your account sees drafts, never sees ads and has Premium access.
- **Readers**: register at `/en/register` with email confirmation. They can save stories, choose a reading
  language and (later) subscribe. Readers can never open the admin panel or change their own plan.
- To give someone free Premium: Admin › Readers › open the reader › Subscription › tick *Granted manually*.

## Homepage

From top to bottom:

1. **Map hero**: “Where do you dare to go tonight?”, a country search, “Has stories” pills and an ancient world map.
   - Countries with published stories get a glowing wax seal with the number of stories.
   - Searching or clicking a country zooms the map in on it and opens a panel: horror level (the average
     *Horror level* of its stories), bars per category, its top stories and a “See all” link.
   - A country with no stories yet shows **Coming soon**.
   - The map uses Natural Earth’s India point-of-view borders (`public/data/world.json`): Jammu & Kashmir
     and Ladakh are part of India.
2. **Featured**: stories picked in *Site Settings › Featured stories*, then stories with *Is featured* ticked.
3. **Newly added**: the six newest stories, journal style.
4. **Most read**: sorted by *Times read*.
5. **One row per category** that has *Show on homepage* ticked, in *Homepage order*.
6. Premium box (hidden for Premium readers).

Every story card has a small country pill: tapping it flies the map to that country.

## Stories: categories, country, times read

In *Admin › Stories › Categories & place*:

- **Categories**: pick one or more, for example *Horror* + *Documentaries*. Stories saved before this change
  had a single category; it is carried over automatically and appears in *Categories*.
- **Country**: required. Type to search all 244 countries. This is what lights the country up on the map.
- **Horror level** (0–5): shown on cards and averaged per country on the map.

In the sidebar:

- **Times read**: type the number yourself. Used for the *Most read* row.
- **Is featured**: adds the story to the *Featured* row.

In *Admin › Categories*, tick **Show on homepage** to give a category its own row, and set **Homepage order**
(lower numbers appear higher). New categories such as *Horror* or *Documentaries* can be added any time.

## Writing stories (Admin › Stories)

- Every story editor starts with **language tabs**: English · Français · Español · বাংলা. Each tab shows
  *✓ Written* or *○ Not written yet*. Click a tab, write that language's title, excerpt and text, save, then
  switch tabs. Untranslated languages show the English version, with a notice for readers.
- Click **Publish changes** (not *Save draft*) to make every language live.
- The ⋯ menu at the top right has **Copy to locale**: it copies one language into another so you can translate in place.
- You can start a story in any language. If the title has no Latin letters (for example Bengali), the web address
  becomes something like `story-m3k9x2`; type your own in the *Slug* box to change it.
- The Stories list shows titles in the language you last used. If titles look blank, set *Locale* (top right) to English.
- Use the **+** menu in the story text to add: Image (5 layouts), Gallery, Fact box, Pull quote,
  **Chapter / page break** (starts a new page in book mode) and Narration pause (audio only).
- *Place & theme*: pick the theme (Haunted, History, Unsolved, Legend, Field guide). It changes the colours,
  fonts and mood of the whole story page.
- Tick **Premium only** to lock a story after its opening paragraphs.
- Case numbers (Case No. 006…) are given automatically.

## Ambient light

Slow, theme-coloured lights drift over the site (a flickering candle on Haunted stories, fireflies on Legends,
a warm lamp on History), and each cover image glows softly behind itself. (The light that followed the mouse was removed.)
Readers can switch it off with the lightbulb button in the header; it is remembered, and it is automatically
calmer for visitors who have "reduce motion" turned on. Colours are in `src/app/(frontend)/styles.css`
under *Ambient light*.

## Site settings (Admin › Site Settings)

Featured story, tagline, social links, Discord invite, AdSense client ID and ad unit IDs, display prices.
**Replace the demo social links and Discord invite.**

## Pages

| URL | Page |
|---|---|
| `/en` (`/fr`, `/es`, `/bn`) | Homepage |
| `/en/stories` | All stories, filter by category |
| `/en/stories/<slug>` | Story: scroll or book mode, wishlist, map, related |
| `/en/register`, `/en/login`, `/en/forgot-password` | Reader accounts (Haunted Mirror design) |
| `/en/account` | Saved stories and plan |
| `/en/premium` | Premium plans (checkout comes in the payments phase) |
| `/admin` | Your admin panel |

## Free-tier services

**MongoDB Atlas**: M0 cluster, add your IP under Network Access (`0.0.0.0/0` later for hosting).
If you see `querySrv ECONNREFUSED`, keep `DNS_SERVERS=1.1.1.1,8.8.8.8` in `.env`.

**Images (Cloudinary)**: images are not uploaded through the site. You upload them in Cloudinary and paste the link:
1. In Cloudinary, open **Media Library** and upload your image.
2. Open the image and click **Copy URL**. It starts with `https://res.cloudinary.com/`.
3. In the admin panel, open **Images → Create new**, paste the link into *Image link* (a preview appears), add a description, and save.
4. Pick that image as a story cover or inside a story's text.

The site makes every size it needs (cards, pages, the homepage hero) from that one link, in WebP/AVIF, through
Cloudinary. No API keys are needed for images. The demo images live in `public/demo` and ship with the site.

**Audio (optional, for Premium narration)**: the `CLOUDINARY_*` keys in `.env` are only used to store the private
audio files. Leave them empty until you add narration.

**Cloudflare R2** (optional, audio only): a private `case97-audio` bucket and an API token with *Object Read & Write*. Used only when the Cloudinary keys are empty.

**Brevo**: SMTP & API › SMTP key. Authenticate your sending domain (SPF + DKIM).

## Not built yet

Payments checkout (Razorpay + Paddle). The webhooks that switch Premium on and off are already in
`src/app/webhooks/`. Also still to come: AI narration generation and the explore map page.
