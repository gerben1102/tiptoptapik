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
  // deploy-pages looks the artifact up by name; right after an upload in the same job it can find
  // nothing (actions/deploy-pages#451), so the upload happens in an earlier job that this one needs.
  const [buildName] = Object.entries(deploy.jobs).find(([, j]) => steps(j).includes(up));
  assert.notEqual(deploy.jobs[buildName], job, 'upload and deploy in separate jobs');
  assert.deepEqual([].concat(job.needs), [buildName]);
  assert.ok(!steps(job).some((s) => s.uses?.startsWith('actions/checkout')), 'the deploy job only deploys');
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
  const needs = [].concat(cj.needs);
  assert.equal(needs.length, 1);
  const procName = needs[0];
  const pj = gallery.jobs[procName];
  assert.ok(pj && !pj.uses, 'needs a real processing job');
  assert.equal(pj.permissions.contents, 'write');
  assert.deepEqual(cj.permissions, { contents: 'read', pages: 'write', 'id-token': 'write' });
  // deploy only when something was added
  assert.match(cj.if, new RegExp(`needs\\.${procName}\\.outputs\\.added\\s*!=\\s*'0'`));
  const m = /^\$\{\{\s*steps\.([\w-]+)\.outputs\.added\s*\}\}$/.exec(pj.outputs.added);
  assert.ok(m, 'added output maps to a step output');
  const parseStep = steps(pj).find((s) => s.id === m[1]);
  assert.ok(parseStep.run.includes('process-upload.mjs'));
  assert.match(parseStep.run, /GITHUB_OUTPUT/);
  assert.match(parseStep.run, /\.added \| length/);

  const checkout = steps(pj).find((s) => s.uses === 'actions/checkout@v7');
  assert.equal(checkout.with.ref, 'main');
  const commit = steps(pj).find((s) => s.run?.includes('git commit'));
  assert.ok(commit.run.includes("user.name 'github-actions[bot]'"));
  assert.ok(commit.run.includes("user.email '41898282+github-actions[bot]@users.noreply.github.com'"));
  assert.ok(commit.run.includes('git add data/gallery.json images/gallery'));
  assert.match(commit.run, /git diff --cached --quiet \|\| git commit/);
  assert.match(commit.run, /for attempt in 1 2 3/);
  assert.match(commit.run, /git pull --rebase && git push && exit 0/);
  const loopEnd = commit.run.indexOf('done');
  assert.match(commit.run.slice(loopEnd), /exit 1/);

  const allRuns = runs(gallery);
  const installs = allRuns.filter((r) => r.includes('apt-get install'));
  assert.ok(installs.some((r) => r.includes('libheif-examples') && r.includes('libheif-plugin-libde265')));
  // The payload holds Drive links: it goes to a file via jq, never through env (shown in the public log) or ${{ }}.
  const payloadStep = steps(pj).find((s) => s.run?.includes('$GITHUB_EVENT_PATH'));
  assert.ok(payloadStep, 'payload read from the event file');
  assert.equal(payloadStep.run.trim(), `jq '.client_payload' "$GITHUB_EVENT_PATH" > "$RUNNER_TEMP/payload.json"`);
  assert.ok(!payloadStep.env, 'no env on the payload step');
  assert.ok(!JSON.stringify(gallery).includes('PAYLOAD'), 'no PAYLOAD env anywhere');
  assert.ok(!allRuns.some((r) => /echo\s+"\$result"/.test(r)), 'the CLI output line is not echoed');
  for (const r of allRuns) assert.ok(!r.includes('${{'), `expression in run: ${r}`);
  assert.ok(allRuns.some((r) => r.includes('process-upload.mjs')));
});

test('ci.yml', () => {
  const o = on(ci);
  assert.ok('pull_request' in o);
  assert.deepEqual(o.push['branches-ignore'], ['main']);
  const st = steps(ci.jobs.test);
  const idx = (pred) => {
    const k = st.findIndex(pred);
    assert.ok(k >= 0, 'step missing');
    return k;
  };
  const heif = idx((x) => x.run?.includes('libheif-examples') && x.run.includes('libheif-plugin-libde265'));
  const unit = idx((x) => x.run === 'npm test');
  const pw = idx((x) => x.run === 'npx playwright install --with-deps chromium');
  const e2e = idx((x) => x.run === 'npm run test:e2e');
  assert.ok(heif < unit && unit < pw && pw < e2e, 'ci step order');
  const up = st.find((x) => x.uses === 'actions/upload-artifact@v7');
  assert.equal(up.if, 'failure()');
  assert.equal(up.with.path, 'test-results/');
});
