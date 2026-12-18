import { expect, it } from 'vitest';
import { createAuthSeam } from './seam';

it('[R-SEC-060] the seam gives the transport one sign-in and one App Check provider, with no token yet', async () => {
  const seam = createAuthSeam();
  await expect(seam.auth.token()).rejects.toMatchObject({ failure: 'FAILED' });
  expect(await seam.appCheck()).toBeUndefined();
});
