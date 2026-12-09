# Onyxia DevTools app

Install the repository dependencies, then start the connected sandbox from the repository root. The launcher starts One and the local relay and opens a paired sandbox tab.

```sh
bun install --frozen-lockfile
bun run devtools:sandbox
```

In a second terminal, open the native DevTools window.

```sh
cd devtools-app
one dev --target macos
```

The window selects the only connected session automatically. In **Tweaks**, click **Increase Step** once. In **Actions**, click **Run** next to **Increment**. The sandbox should show `Count 2`. Reload the paired tab to reconnect to its session with fresh app state.

For a web preview with sample data or the headless smoke test, run these commands from `devtools-app/`.

```sh
one dev
one test
```
