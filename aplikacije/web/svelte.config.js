import adapter from '@sveltejs/adapter-node';

/** @type {import('@sveltejs/kit').Config} */
const config = {
  kit: {
    adapter: adapter(),
    version: {
      // Nakon deploya klijent vidi novu verziju i pri navigaciji radi puni reload.
      pollInterval: 60_000,
    },
  },
};

export default config;
