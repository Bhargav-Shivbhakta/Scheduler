import { clientsClaim } from 'workbox-core';
import { cleanupOutdatedCaches, matchPrecache, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { NetworkFirst } from 'workbox-strategies';

type Manifest = Array<string | { url: string; revision: string | null }>;
declare const self: { __WB_MANIFEST: Manifest; skipWaiting: () => Promise<void> };

void self.skipWaiting();
clientsClaim();
cleanupOutdatedCaches();
// offline.html is in the injected manifest (public/ files match globPatterns).
precacheAndRoute(self.__WB_MANIFEST);

const pages = new NetworkFirst({ cacheName: 'pages', networkTimeoutSeconds: 4 });

registerRoute(
  new NavigationRoute(async (options) => {
    try {
      return await pages.handle(options);
    } catch {
      return (await matchPrecache('offline.html')) ?? Response.error();
    }
  }),
);
