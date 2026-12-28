import { writeFileSync } from 'node:fs';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { credentialProject } from './credential';
import { firestorePurgePort } from './firestore-port';
import {
  CONFIRM_TEXT,
  ownerListRefusals,
  productionRefusals,
  resolveTarget,
  STAGING_PROJECT,
  type TrialToolEnv,
} from './guards';
import { purgeTrialOrg } from './purge';
import { bootstrapOrg, seedDemo, setOwnerList, verifyOwnerList } from './bootstrap';

/**
 * `bootstrap`, `seed` and `purge [--rehearsal]` for the trial org. Run only from the
 * `trial-admin` workflow, which needs approval in the `staging-admin` environment. Every command
 * runs the production guards first and exits non-zero before any write if one fails.
 */
async function main(argv: readonly string[], env = process.env): Promise<number> {
  const [command, ...flags] = argv;
  if (getApps().length === 0) initializeApp();
  const db = getFirestore();
  const projectId = env['GCLOUD_PROJECT'] ?? '';
  const kind = (await db.doc('system/environment').get()).data()?.['kind'] as string | undefined;
  const guardEnv: TrialToolEnv = {
    projectId,
    // From the credential file itself: a project set in the environment proves nothing.
    credentialProjectId: credentialProject(env) ?? '',
    environmentKind: command === 'bootstrap' && kind === undefined ? 'staging' : kind,
    emulatorHost: env['FIRESTORE_EMULATOR_HOST'],
    live: flags.includes('--live'),
  };
  if (command === 'owner-list') {
    const none = ownerListRefusals(projectId, guardEnv.credentialProjectId);
    return none.length > 0
      ? fail(`refused: ${none.join('; ')}`)
      : done(await setOwnerList(db, env));
  }
  if (command === 'owner-list-verify') {
    const ok = await verifyOwnerList(db, env);
    // The release workflow hands this file to the release gate: proof that the check really ran.
    const out = env['OWNER_LIST_PROOF_OUT'] ?? '';
    if (out !== '')
      writeFileSync(
        out,
        JSON.stringify({ ok, project: guardEnv.credentialProjectId, at: new Date().toISOString() }),
      );
    return ok
      ? done({ ownerList: 'ok' })
      : fail('the owner list or its canary is missing or wrong');
  }
  const bad = productionRefusals(guardEnv);
  if (bad.length > 0) return fail(`refused: ${bad.join('; ')}`);
  const { orgId, tenantId } = resolveTarget(env, flags.includes('--rehearsal'));
  if (command === 'bootstrap') return done(await bootstrapOrg(db, { orgId, tenantId, env }));
  if (command === 'seed') return done(await seedDemo(db, orgId));
  if (command === 'purge') return purge(db, { orgId, tenantId, flags, guardEnv, env });
  return fail('usage: bootstrap | seed | owner-list | owner-list-verify | purge [--rehearsal]');
}

async function purge(
  db: ReturnType<typeof getFirestore>,
  o: {
    orgId: string;
    tenantId: string;
    flags: readonly string[];
    guardEnv: TrialToolEnv;
    env: NodeJS.ProcessEnv;
  },
): Promise<number> {
  const rehearsal = o.flags.includes('--rehearsal');
  const counts = await purgeTrialOrg(firestorePurgePort(db, { tenantId: o.tenantId }), {
    orgId: o.orgId,
    confirm: o.env['CONFIRM'] ?? '',
    rehearsal,
    env: o.guardEnv,
    now: () => new Date(),
  });
  return done(counts);
}

const done = (counts: object): number => {
  console.log(JSON.stringify(counts));
  return 0;
};
const fail = (message: string): number => {
  console.error(message);
  return 1;
};

if (process.argv[1]?.endsWith('cli.ts') || process.argv[1]?.endsWith('cli.js')) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (e: unknown) => {
      console.error(e instanceof Error ? e.message : 'failed');
      process.exit(1);
    },
  );
}
export { CONFIRM_TEXT, STAGING_PROJECT };
