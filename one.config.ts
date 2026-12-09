import { devtoolsPlugin } from 'onyxia/devtools'

export default {
  bun: {
    plugins: [
      devtoolsPlugin({
        modules: [
          'onyxia/devtools/workspace',
          'onyxia/devtools/styles',
          'onyxia/devtools/coreframe',
          'onyxia/devtools/queries',
        ],
      }),
    ],
  },

  app: { name: 'Onyxia DevTools' },
  web: { defaultRenderMode: 'ssg' },
}
