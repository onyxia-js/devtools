# Onyxia DevTools app

Build the local Onyxia package from the repository root, then start the app on macOS.

```sh
bun install --frozen-lockfile
bun run build
cd devtools-app
one dev --target macos
```

For the web preview or the headless smoke test, run these commands from `devtools-app/`.

```sh
one dev
one test
```
