/** Convert a package release tag to the numeric version accepted by macOS. */
export function desktopReleaseVersion(tag: string, packageVersion: string, buildNumber: string) {
  if (tag !== `v${packageVersion}`) {
    throw new Error('Release tag does not match the package version')
  }

  const match =
    /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/.exec(
      packageVersion,
    )

  if (!match || !/^[1-9]\d*$/.test(buildNumber)) {
    throw new Error('Expected a semantic version and a positive build number')
  }

  return { version: `${match[1]}.${match[2]}.${match[3]}`, buildNumber }
}

if (import.meta.main) {
  const pkg = await Bun.file('package.json').json()

  console.log(
    JSON.stringify(
      desktopReleaseVersion(process.argv[2] ?? '', pkg.version, process.argv[3] ?? ''),
    ),
  )
}
