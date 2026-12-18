import { devtoolsPlugin } from '@onyxia-js/devtools'

export default {
  bun: {
    plugins: [
      devtoolsPlugin({
        root: import.meta.dir,
        modules: [
          '@onyxia-js/devtools/preview',
          '@onyxia-js/devtools/workspace',
          '@onyxia-js/devtools/styles',
        ],
      }),
    ],
  },
  app: { name: 'DevTools Sandbox' },
  web: { defaultRenderMode: 'ssg' },
  native: { app: { android: { applicationId: 'dev.onyxia.devtoolssandbox' } } },
}
