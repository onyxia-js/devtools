export function linuxCachePath(home: string, cache: string | null, flatpakId: string | null, hostCache: string | null) {
  // Flatpak replaces XDG_CACHE_HOME with its private cache; the relay writes to the host cache.
  const candidate = flatpakId ? hostCache : cache
  return candidate?.startsWith('/') ? candidate.replace(/\/$/, '') || '/' : `${home}/.cache`
}
