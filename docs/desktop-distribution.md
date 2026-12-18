# Desktop distribution preparation

The desktop release process is under development. Do not distribute its output until the applicable signing, installation, and update checks have passed.

## Build checks

`Desktop build check` is a manually triggered workflow for Linux x86_64 and macOS Apple Silicon. Its macOS build and native tests passed; the saved build is ad hoc signed and is not a distribution build. The published One 3.11.0 runtime does not include Linux build support, so its Linux job cannot currently complete. A separate source-build experiment and app test use an Ubuntu 26.04 runner, headless Wayland, Sway, and Mesa's software Vulkan driver. The Linux app started, discovered a local relay, invoked an action, and received a successful result in [run 50237325430](https://github.com/onyxia-js/devtools/actions/runs/50237325430). A successful headless test should be followed by installation and a live-session test in a supported desktop environment.

The current One macOS target requires Apple Silicon and macOS 26.0 or later. The tested Linux path is x86_64 on Wayland. Intel Mac and Linux ARM64 builds have not been established; do not advertise those platforms as supported.

## macOS release build

`Prepare macOS release` accepts a version tag present in the repository. The tag must equal `v` followed by the checked-out package version. Its numeric `MAJOR.MINOR.PATCH` portion becomes the macOS marketing version; the GitHub workflow run number becomes the build number. Re-runs are rejected because they reuse that number; start a new run instead. Keep this workflow's numbering continuous when changing release infrastructure, and do not distribute older builds after newer ones.

Before running the workflow, configure these repository Actions variables:

| Variable | Value |
| --- | --- |
| `MACOS_UPDATE_FEED` | Stable HTTPS URL ending in `/appcast.xml`. |
| `SPARKLE_PUBLIC_KEY` | Base64 Ed25519 public key corresponding to the Sparkle private key. |

Configure these repository Actions secrets through GitHub's secret interface. Never commit or paste private key values into workflow files, logs, issues, or reports.

| Secret | Value |
| --- | --- |
| `MACOS_SIGNING_IDENTITY` | Developer ID Application signing identity. |
| `MACOS_CERTIFICATE_P12_BASE64` | Base64-encoded PKCS#12 export containing that certificate and private key. |
| `MACOS_CERTIFICATE_PASSWORD` | Password for the PKCS#12 export. |
| `APPLE_API_KEY_P8_BASE64` | Base64-encoded App Store Connect team API private key file. |
| `APPLE_API_KEY` | App Store Connect key ID. |
| `APPLE_API_ISSUER` | App Store Connect issuer ID. |
| `SPARKLE_PRIVATE_KEY_BASE64` | Base64-encoded file containing the Sparkle Ed25519 private key. |

The workflow imports the certificate into a temporary runner keychain, checks the Sparkle download digest, and asks One to sign, notarize, staple, and generate an appcast. It saves the output as an Actions artifact, including a provenance file with the tag, source and workflow commits, version, build number, and SHA-256 hashes of the DMG and appcast. This is not a publication step.

`Attach macOS release assets` takes an existing published GitHub release tag and a successful `Prepare macOS release` run ID. It checks the run's workflow and repository, matches the recorded tag and commits to the release and run, and verifies the DMG and appcast checksums before attaching them and the provenance file. It refuses to replace existing assets. The attached appcast is a release snapshot; the stable update-feed host still needs the appcast and its referenced DMG.

The update host must serve `appcast.xml` at the configured feed URL and each generated DMG at the URL in that feed. Choose durable hosting and separate beta/stable feeds before distributing the first app; an app's embedded feed URL determines where it checks for updates. Verify a downloaded, notarized build and a subsequent update on a clean Mac before considering the process ready. The current automatically generated bundle identifier also needs a deliberate distribution identity.

## Linux distribution

The experimental app artifact is an Actions artifact, not a release package. The source-build experiment requires Ubuntu 26.04 because One's bundled engine requires glibc 2.43; the artifact's compatibility with other distributions has not been established. A [source build with locked JavaScript dependencies](https://github.com/onyxia-js/devtools/actions/runs/50237737986) passed the Linux live-session tests. The One CLI download is checksum-pinned, as are the One and Skia source revisions and One's JavaScript dependencies. The operating system packages and toolchain are not pinned in that build, so it is not yet reproducible. The quicker app-test workflow downloads a runtime from a specific Actions run, whose artifact will expire; the source-build workflow builds its own runtime instead.

An [environment experiment](https://github.com/onyxia-js/devtools/actions/runs/50251595740) built the runtime using a dated Ubuntu package snapshot in a digest-pinned container, then built the app and passed its Linux tests in a separate runner. A [second run](https://github.com/onyxia-js/devtools/actions/runs/50253052125) recorded the same 594 installed package versions, but comparing the runtime archives showed different `peach-linux.node` binaries. The host binary matched; `runtime.json` differed because it records the native module's hash. The cause of the native module difference is not established, so the build is not yet verified as reproducible.

Sorting the native linker's library and object inputs was tested in [two further builds](https://github.com/onyxia-js/devtools/actions/runs/50261580532), [and a second run](https://github.com/onyxia-js/devtools/actions/runs/50261580186). Their native module binaries still differed, so fixed linker input order alone does not establish reproducibility.

After also sorting Yoga and Skia paragraph source enumeration, [two independent builds](https://github.com/onyxia-js/devtools/actions/runs/50266997086) and [the repeat](https://github.com/onyxia-js/devtools/actions/runs/50266996603) produced runtime archives with matching file contents, modes, and link targets. Archive timestamps were not compared. Both runs passed the Linux app tests. This verifies those runtime outputs, not reproducibility of the complete desktop package.

The app experiment archives the build as a tarball and runs the live-session tests from a fresh extraction, including checks that the launcher and host remain executable. Before release, establish a reproducible runtime build and test installation, relay access, and updates in supported Wayland environments. A Flatpak repository is a candidate for distributing dependencies and updates. The [Freedesktop 26.08 SDK](https://gitlab.com/freedesktop-sdk/freedesktop-sdk/-/tags/freedesktop-sdk-26.08.1) includes glibc 2.44, which meets the known glibc minimum, and its [support period](https://freedesktop-sdk.gitlab.io/documentation/wiki/Releases.html) runs through September 2028. That alone does not establish compatibility: other native libraries must be supplied and tested. Flatpak denies network and host filesystem access by default, so [sandbox permissions](https://docs.flatpak.org/en/latest/sandbox-permissions.html) for the discovery directory and loopback relay, as well as update behavior, must be verified before choosing it. When `FLATPAK_ID` is set, discovery uses `HOST_XDG_CACHE_HOME` or the host default `~/.cache` instead of Flatpak's private `XDG_CACHE_HOME`; the package still needs to grant read access to `xdg-cache/onyxia-devtools` and network access.

The [Flatpak runtime probe](https://github.com/onyxia-js/devtools/actions/runs/50240351446) found that the GNOME 51 runtime resolves the host executable's shared libraries, but the native module also requires `libvte-2.91-gtk4.so.0`, which that runtime does not provide. A [source-built experimental package](https://github.com/onyxia-js/devtools/actions/runs/50251490289) builds VTE from pinned source, exports a desktop launcher, and passes shared-library, headless live-session, and local update tests. The manifest disables debug extraction for the app to preserve One's embedded host runtime, and the workflow checks the executable's checksum. This does not verify production signing or hosting.

A separate [local signing test](https://github.com/onyxia-js/devtools/actions/runs/50250818139) used a temporary key to install and update a signed package. OSTree accepted the signed commit and rejected a visible unsigned commit; Flatpak kept the signed revision installed. This tests the update mechanism, not a production key or hosted repository.

For an independently hosted Flatpak repository, choose a durable repository URL and protect a production signing key before distributing the first build. Flathub is a different distribution path: its [submission requirements](https://docs.flathub.org/docs/for-app-authors/requirements) prohibit AI-assisted Flathub manifests and require disclosure of other AI-generated material. The experimental manifest in this repository is AI-assisted and must not be submitted to Flathub. Flathub also requires source builds and a stable initial release, and its acceptance of developer tools depends on the sandboxing tradeoffs. A human would need to prepare any Flathub submission and assess these requirements; no submission is prepared here.

To run the current Flatpak experiment, first run `Linux runtime source build experiment`, then supply its successful run ID to `Linux Flatpak build experiment`. The latter checks that the run belongs to this repository and source-build workflow, checks out its exact commit, and downloads its app archive. Its artifact includes a provenance file with the source and workflow commits, run IDs, package version, and bundle SHA-256. Actions artifacts expire, so start a new source build when needed. This is not a release package; test installation and updates in a supported desktop environment before distribution.

To test the pinned runtime path, supply a successful `Linux build environment experiment` run ID to `Linux app from pinned runtime experiment`, then supply the successful app run ID to `Linux Flatpak build experiment`. The app artifact records the runtime run and source commit; the Flatpak provenance includes that record. The Flatpak workflow selects its named packaging tools from a dated Ubuntu snapshot, but its GitHub runner image and other host dependencies are not pinned.

The [pinned-runtime Flatpak run](https://github.com/onyxia-js/devtools/actions/runs/50276831284) passed the headless live-viewer, local update, and temporary-key signed-update tests. Its downloaded bundle checksum and app-to-runtime provenance were verified. Production signing, hosting, and installation on a supported desktop remain to be verified.

Two app builds using the same runtime and app source ([first](https://github.com/onyxia-js/devtools/actions/runs/50275850315), [repeat](https://github.com/onyxia-js/devtools/actions/runs/50278150307)) passed their Linux tests but produced different `app.js` files. The other archive entries matched by contents, mode, and link target. Removing 617 generated `//# debugId=...` lines from each `app.js` made their remaining bytes match; the actual shipped files remain different. Archive timestamps were not compared. Do not treat this as byte-for-byte reproducibility of the app or Flatpak.

The app workflow removes those generated comments only when the bundle has no source maps, fails if the expected format changes, and tests the resulting app. [Two earlier builds](https://github.com/onyxia-js/devtools/actions/runs/50278749812), [using independently built matching runtimes](https://github.com/onyxia-js/devtools/actions/runs/50278749901), passed the Linux tests and produced app archives whose entries match in content, mode, and link target; their archive metadata was not compared.

The [normalized app's Flatpak run](https://github.com/onyxia-js/devtools/actions/runs/50279189619) also passed the headless viewer and local signed-update checks. It remains an experimental package, with no production update host or signing key configured.

A [repeat Flatpak run](https://github.com/onyxia-js/devtools/actions/runs/50280325581) using the same app artifact also passed those checks, but its bundle SHA-256 differed from the first run. An [OSTree comparison](https://github.com/onyxia-js/devtools/actions/runs/50281805404) found differences in the generated icon and embedded manifest; the manifest's `source-date-epoch` and the OSTree commit timestamps differed between runs. Those builds also used a rolling SDK and tools.

After stripping generated icon metadata and fixing the build and export timestamps to the source commit, [two builds](https://github.com/onyxia-js/devtools/actions/runs/50283740639) and [their repeat](https://github.com/onyxia-js/devtools/actions/runs/50283740493) passed the viewer and signed-update checks. The [comparison](https://github.com/onyxia-js/devtools/actions/runs/50284996209) imported both bundles as the same OSTree commit with the same content checksum, but the bundle files themselves still had different hashes. A Flatpak bundle is an OSTree static delta, which includes a generation timestamp; whether that explains the remaining binary difference has not been verified.

The workflow now selects the exact GNOME 51 SDK and runtime commits recorded by those builds and checks they remain installed after packaging. [Two builds](https://github.com/onyxia-js/devtools/actions/runs/50285794747) and [their repeat](https://github.com/onyxia-js/devtools/actions/runs/50285844908) passed the viewer and signed-update tests with those revisions. Their [comparison](https://github.com/onyxia-js/devtools/actions/runs/50287025296) again found identical OSTree commits and content checksums, but different bundle hashes. The bundles have equal lengths and differ by one byte, in the static delta's generation timestamp: 11:34:26 and 11:34:15 UTC on December 18, 2026. The selected SDK and runtime commits depend on continued availability from Flathub.

In a [follow-up experiment](https://github.com/onyxia-js/devtools/actions/runs/50287782309), regenerating both bundles with a fixed clock produced identical bundle hashes. The experimental build now fixes the clock only for bundle generation and checks that the resulting bundle imports to the original OSTree commit. [Two full builds](https://github.com/onyxia-js/devtools/actions/runs/50288674460) and [their repeat](https://github.com/onyxia-js/devtools/actions/runs/50288674429) passed the viewer, bundle-import, and signed-update checks; their bundle files matched byte for byte. Those runs used unpinned host tools.

The app build now runs in the same digest-pinned Ubuntu base and dated package snapshot as the runtime build, with checksum-pinned Node.js and One CLI. Its archive uses fixed ownership, entry order, and timestamps. [Two builds](https://github.com/onyxia-js/devtools/actions/runs/50291499619) and [their repeat](https://github.com/onyxia-js/devtools/actions/runs/50291499805), using independently built matching runtimes, passed the extracted-app live-viewer tests and produced byte-identical app archives. Their recorded 508 installed package versions also match. The test runners are not pinned; the archive is uploaded as a tested artifact only after those tests pass.

The [downstream Flatpak build](https://github.com/onyxia-js/devtools/actions/runs/50292463895) accepted that tested app artifact and passed its live-viewer, bundle-import, and signed-update checks.

The Flatpak workflow now installs its named host tools at versions selected from the December 17 Ubuntu snapshot and records the full installed package inventory alongside a checksum in its provenance. [Two builds](https://github.com/onyxia-js/devtools/actions/runs/50293935211) and [their repeat](https://github.com/onyxia-js/devtools/actions/runs/50293934933) passed the viewer, bundle-import, and signed-update checks. Their bundles matched byte for byte and all 1,420 recorded package versions matched. The GitHub runner image and host dependencies outside the explicitly selected tools can still change, so these results do not establish reproducibility across runner updates.
