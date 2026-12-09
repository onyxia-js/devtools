import { devtoolsPlugin } from 'onyxia/devtools'

export default {
  bun: {
    plugins: [
      devtoolsPlugin({
        modules: ['onyxia/devtools/workspace', 'onyxia/devtools/styles'],
      }),
    ],
  },

  app: {
    name: 'Onyxia DevTools',
    icon: './assets/icon.png',
  },
  web: { defaultRenderMode: 'ssg' },
}
