import { clientsClaim } from 'workbox-core';
import { cleanupOutdatedCaches, matchPrecache, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { NetworkFirst } from 'workbox-strategies';

type Manifest = Array<string | { url: string; revision: string | null }>;
declare const self: { __WB_MANIFEST: Manifest; skipWaiting: () => Promise<void> };

void self.skipWaiting();
clientsClaim();
cleanupOutdatedCaches();
precacheAndRoute([...self.__WB_MANIFEST, { url: '/offline.html', revision: 'v1' }]);

const pages = new NetworkFirst({ cacheName: 'pages', networkTimeoutSeconds: 4 });

registerRoute(
  new NavigationRoute(async (options) => {
    try {
      return await pages.handle(options);
    } catch {
      return (await matchPrecache('/offline.html')) ?? Response.error();
    }
  }),
);
