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
  web: { defaultRenderMode: 'ssg' },
}
