import { defineConfig, type Plugin } from 'vite';

function chinaCdnImportMapPlugin(): Plugin {
  return {
    name: 'china-cdn-importmap',
    apply: 'build',
    transformIndexHtml() {
      return [
        { tag: 'link', attrs: { rel: 'dns-prefetch', href: 'https://s4.zstatic.net' }, injectTo: 'head-prepend' },
        { tag: 'link', attrs: { rel: 'preconnect', href: 'https://s4.zstatic.net', crossorigin: '' }, injectTo: 'head-prepend' },
        {
          tag: 'link',
          attrs: {
            rel: 'modulepreload',
            href: 'https://s4.zstatic.net/ajax/libs/three.js/0.174.0/three.module.min.js',
            crossorigin: '',
          },
          injectTo: 'head-prepend',
        },
        {
          tag: 'link',
          attrs: {
            rel: 'modulepreload',
            href: 'https://s4.zstatic.net/ajax/libs/three.js/0.174.0/three.core.min.js',
            crossorigin: '',
          },
          injectTo: 'head-prepend',
        },
        {
          tag: 'script',
          attrs: { type: 'importmap' },
          children: JSON.stringify({
            imports: {
              three: 'https://s4.zstatic.net/ajax/libs/three.js/0.174.0/three.module.min.js',
            },
          }),
          injectTo: 'head-prepend',
        },
      ];
    },
  };
}

export default defineConfig(({ command }) => {
  const isBuild = command === 'build';

  return {
    base: './',
    plugins: isBuild ? [chinaCdnImportMapPlugin()] : [],
    server: {
      port: 5173,
      host: true,
    },
    esbuild: {
      drop: ['console', 'debugger'],
      legalComments: 'none',
    },
    build: {
      target: 'es2022',
      sourcemap: false,
      cssMinify: true,
      modulePreload: { polyfill: false },
      rollupOptions: {
        external: isBuild ? ['three'] : [],
        output: {
          manualChunks(id) {
            if (id.includes('node_modules/gsap') || id.includes('node_modules/lenis')) {
              return 'motion-vendor';
            }
            if (id.includes('node_modules/three/examples/jsm')) {
              return 'three-addons';
            }
            return undefined;
          },
        },
      },
    },
  };
});
