import { expect, test } from 'bun:test'
import { linuxCachePath } from '../src/ui/linux-cache-path.ts'

test('Linux discovery uses the host cache inside a Flatpak sandbox', () => {
  expect(linuxCachePath('/home/test', '/sandbox/cache', 'org.example.App', '/custom/cache')).toBe('/custom/cache')
  expect(linuxCachePath('/home/test', '/sandbox/cache', 'org.example.App', null)).toBe('/home/test/.cache')
  expect(linuxCachePath('/home/test', '/custom/cache', null, '/ignored')).toBe('/custom/cache')
  expect(linuxCachePath('/home/test', 'relative', null, null)).toBe('/home/test/.cache')
})
