// Predeploy guard for deploy/preview/firebase.json: the mock preview may only be published by
// .github/workflows/deploy-preview.yml to a preview channel, which sets CEO_PREVIEW_CHANNEL=1.
if (process.env.CEO_PREVIEW_CHANNEL !== '1') {
  console.error('preview config: channel deploys from deploy-preview.yml only (T-68)');
  process.exit(1);
}
