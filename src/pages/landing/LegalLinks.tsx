export function LegalLinks() {
  const termsUrl = import.meta.env.VITE_TERMS_URL?.trim()
  return (
    <nav aria-label="Legal" className="flex flex-wrap items-center gap-x-5 gap-y-2">
      <a href="/privacy" className="underline-offset-4 hover:text-ink hover:underline">
        Privacy policy
      </a>
      <a href="/cookies" className="underline-offset-4 hover:text-ink hover:underline">
        Cookies and browser storage
      </a>
      {termsUrl && (
        <a href={termsUrl} className="underline-offset-4 hover:text-ink hover:underline">
          Terms of service
        </a>
      )}
    </nav>
  )
}
