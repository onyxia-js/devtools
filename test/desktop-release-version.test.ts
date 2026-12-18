import { expect, test } from 'bun:test'
import { desktopReleaseVersion } from '../scripts/desktop-release-version.ts'

test('desktop release validates the tag and maps beta versions to numeric macOS versions', () => {
  expect(desktopReleaseVersion('v0.1.0-beta.0', '0.1.0-beta.0', '42')).toEqual({
    version: '0.1.0',
    buildNumber: '42',
  })

  expect(desktopReleaseVersion('v1.2.3', '1.2.3', '43').version).toBe('1.2.3')
  expect(() => desktopReleaseVersion('v0.1.0', '0.1.0-beta.0', '42')).toThrow()
  expect(() => desktopReleaseVersion('v1.2.3', '1.2.3', '0')).toThrow()
  expect(() => desktopReleaseVersion('v01.2.3', '01.2.3', '1')).toThrow()
})
