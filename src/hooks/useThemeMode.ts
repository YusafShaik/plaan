/** Mercury migration is light-only. Hook kept for call-site compatibility. */
export function useThemeMode() {
  return {
    isDark: false,
    toggle: () => {
      document.documentElement.classList.remove('dark')
      localStorage.setItem('plaan_theme', 'light')
      window.dispatchEvent(new Event('plaan_theme_change'))
    },
  }
}
