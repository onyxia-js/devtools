import { devtoolsPlugin } from '@onyxia-js/devtools'

export default {
  bun: {
    plugins: [
      devtoolsPlugin({
        panels: ['@onyxia-js/devtools/workspace', '@onyxia-js/devtools/styles'],
      }),
    ],
  },

  app: {
    name: 'Onyxia DevTools',
    icon: './assets/icon.png',
  },
  ...(process.env.MACOS_BUNDLE_ID
    ? { native: { app: { ios: { bundleId: process.env.MACOS_BUNDLE_ID } } } }
    : {}),
  web: { defaultRenderMode: 'ssg' },
}
