import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import { generirajUmamiBeforeSend } from './skripte/generiraj-umami-before-send.mjs';

function umamiBeforeSendPlugin(): Plugin {
  let generiranje: Promise<string> | null = null;

  const osiguraj = () => {
    if (!generiranje) {
      generiranje = generirajUmamiBeforeSend().finally(() => {
        // dopusti ponovni build nakon promjene datoteka
        setTimeout(() => {
          generiranje = null;
        }, 0);
      });
    }
    return generiranje;
  };

  return {
    name: 'kaladont-umami-before-send',
    async buildStart() {
      await osiguraj();
    },
    async configureServer() {
      await osiguraj();
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const proxyCilj =
    env.VITE_PROXY_ADRESA_POSLUZITELJA || env.VITE_ADRESA_POSLUZITELJA || 'http://localhost:3000';

  return {
    plugins: [umamiBeforeSendPlugin(), sveltekit()],
    server: {
      proxy: {
        '/api': {
          target: proxyCilj,
          changeOrigin: true,
        },
        '/socket.io': {
          target: proxyCilj,
          changeOrigin: true,
          ws: true,
        },
        // Generirani avatari žive na poslužitelju; botovi/dijelovi ostaju u web/static.
        '/avatari/g': {
          target: proxyCilj,
          changeOrigin: true,
        },
      },
    },
  };
});
