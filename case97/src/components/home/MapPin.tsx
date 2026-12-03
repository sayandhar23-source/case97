'use client'

// Small “India” pill on story cards: flies the homepage map to that country.
export function MapPin({ code, name, label }: { code: string; name: string; label: string }) {
  return (
    <button
      type="button"
      className="pin"
      aria-label={label}
      onClick={(e) => {
        e.preventDefault()
        e.stopPropagation()
        window.dispatchEvent(new CustomEvent('c97:focus', { detail: code }))
      }}
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <path d="M12 22s7-7.2 7-12a7 7 0 0 0-14 0c0 4.8 7 12 7 12z" />
        <circle cx="12" cy="10" r="2.5" />
      </svg>
      {name}
    </button>
  )
}
