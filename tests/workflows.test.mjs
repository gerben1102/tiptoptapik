import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';

const load = (n) => {
  const raw = readFileSync(new URL(`../.github/workflows/${n}.yml`, import.meta.url), 'utf8');
  return parse(raw);
};
const ci = load('ci');
const deploy = load('deploy');
const gallery = load('gallery');
// `on` is a plain key in YAML 1.2 (yaml package), but be tolerant.
const on = (w) => w.on ?? w[true];
const steps = (job) => job.steps ?? [];
const runs = (w) => Object.values(w.jobs).flatMap((j) => steps(j).map((s) => s.run).filter(Boolean));

const ALLOWED = new Set([
  'actions/checkout@v7',
  'actions/setup-node@v7',
  'actions/configure-pages@v6',
  'actions/upload-pages-artifact@v5',
  'actions/deploy-pages@v5',
  'actions/upload-artifact@v7',
]);

test('all uses: references are in the allowed set', () => {
  for (const w of [ci, deploy, gallery]) {
    for (const job of Object.values(w.jobs)) {
      if (job.uses) {
        assert.equal(job.uses, './.github/workflows/deploy.yml');
        continue;
      }
      for (const s of steps(job)) {
        if (s.uses) assert.ok(ALLOWED.has(s.uses), `unexpected action ${s.uses}`);
      }
    }
  }
});

test('every job has a timeout (except reusable-workflow callers)', () => {
  for (const w of [ci, deploy, gallery]) {
    for (const [name, job] of Object.entries(w.jobs)) {
      if (job.uses) continue;
      assert.ok(job['timeout-minutes'] > 0, `${name} lacks timeout-minutes`);
    }
  }
});

test('deploy.yml', () => {
  const o = on(deploy);
  assert.deepEqual(o.push.branches, ['main']);
  assert.ok('workflow_dispatch' in o);
  assert.ok('workflow_call' in o);
  assert.ok(!(o.push['paths-ignore'] ?? []).includes('data/**'));
  assert.deepEqual(deploy.permissions, { contents: 'read', pages: 'write', 'id-token': 'write' });
  assert.equal(deploy.concurrency.group, 'pages');
  assert.equal(deploy.concurrency['cancel-in-progress'], false);
  const all = Object.values(deploy.jobs).flatMap(steps);
  const checkout = all.find((s) => s.uses?.startsWith('actions/checkout'));
  assert.equal(checkout.with.ref, 'main');
  const up = all.find((s) => s.uses?.startsWith('actions/upload-pages-artifact'));
  assert.equal(up.with.path, 'dist');
  const dp = all.find((s) => s.uses?.startsWith('actions/deploy-pages'));
  assert.ok(dp);
  assert.ok(runs(deploy).includes('npm ci'));
  assert.ok(runs(deploy).includes('npm run build'));
  const job = Object.values(deploy.jobs).find((j) => steps(j).includes(dp));
  assert.equal(job.environment.name, 'github-pages');
  assert.equal(job.environment.url, '${{ steps.deployment.outputs.page_url }}');
});

test('gallery.yml', () => {
  const o = on(gallery);
  assert.deepEqual(o.repository_dispatch.types, ['gallery-upload']);
  assert.equal(gallery.concurrency.group, 'gallery');
  assert.equal(gallery.concurrency['cancel-in-progress'], false);
  assert.equal(gallery.permissions.contents, 'read');

  const caller = Object.entries(gallery.jobs).find(([, j]) => j.uses === './.github/workflows/deploy.yml');
  assert.ok(caller, 'deploy caller job');
  const [, cj] = caller;
  const proc = Object.entries(gallery.jobs).find(([, j]) => j !== cj);
  const [procName, pj] = proc;
  assert.equal(pj.permissions.contents, 'write');
  assert.ok([].concat(cj.needs).includes(procName));
  assert.deepEqual(cj.permissions, { contents: 'read', pages: 'write', 'id-token': 'write' });
  assert.ok(cj.if, 'deploy only when something was added');

  const allRuns = runs(gallery);
  const installs = allRuns.filter((r) => r.includes('apt-get install'));
  assert.ok(installs.some((r) => r.includes('libheif-examples') && r.includes('libheif-plugin-libde265')));
  const payloadStep = steps(pj).find((s) => s.env?.PAYLOAD === '${{ toJson(github.event.client_payload) }}');
  assert.ok(payloadStep, 'payload via env');
  assert.match(payloadStep.run, /\$RUNNER_TEMP\/payload\.json/);
  for (const r of allRuns) assert.ok(!r.includes('${{'), `expression in run: ${r}`);
  assert.ok(allRuns.some((r) => r.includes('process-upload.mjs')));
});

test('ci.yml', () => {
  const o = on(ci);
  assert.ok('pull_request' in o);
  assert.deepEqual(o.push['branches-ignore'], ['main']);
  const r = runs(ci).join('\n');
  assert.match(r, /libheif-examples/);
  assert.match(r, /npm test/);
  assert.match(r, /npm run test:e2e/);
  assert.match(r, /playwright install --with-deps chromium/);
});
