# Desktop distribution preparation

The desktop release process is under development. The workflows described here have not yet been verified on GitHub Actions. Do not distribute their output until the native tests, signing, notarization, and update checks have passed.

## Build checks

`Desktop build check` is a manually triggered workflow that builds and tests on Linux x86_64 and macOS Apple Silicon. It saves the results as workflow artifacts for inspection; the macOS build is ad hoc signed and is not a distribution build. Linux testing uses One's headless Wayland runner, Sway, and Mesa's software Vulkan driver. A successful workflow should be followed by an installation and live-session test in a supported desktop environment.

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

The workflow imports the certificate into a temporary runner keychain, checks the Sparkle download digest, and asks One to sign, notarize, staple, and generate an appcast. It saves the output as an Actions artifact. This is not a publication step.

The update host must serve `appcast.xml` at the configured feed URL and each generated DMG at the URL in that feed. Choose durable hosting and separate beta/stable feeds before distributing the first app; an app's embedded feed URL determines where it checks for updates. Verify a downloaded, notarized build and a subsequent update on a clean Mac before considering the process ready. The current automatically generated bundle identifier also needs a deliberate distribution identity.

## Linux distribution

The proposed build check archives One's Linux output, including its launcher. It is not yet a verified Linux release package or update mechanism. The Linux viewer and relay connection must pass on native x86_64 first; then verify the archive in a supported Wayland environment with GTK, libadwaita, and Vulkan, and choose and validate an update mechanism such as a Flatpak repository.
