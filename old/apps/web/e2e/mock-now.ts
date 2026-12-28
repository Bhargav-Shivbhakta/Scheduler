/**
 * The fixed start of the mock app's clock in every e2e run (Tuesday 2027-03-02, 09:00 PST). The
 * e2e server is built with it as `VITE_MOCK_NOW`, so no test depends on the time of day it runs
 * at. A test that needs "now" uses this, never the real clock.
 */
export const MOCK_NOW = Date.UTC(2027, 2, 2, 17, 0, 0);
