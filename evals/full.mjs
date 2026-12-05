import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdtemp, readFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {profiles} from './profiles.mjs';
import {run} from './run.mjs';

const execute = promisify(execFile);
const backend = fileURLToPath(new URL('../backend/',import.meta.url));
const labels = {mobile:'Customer',admin:'Admin',delivery:'Delivery',load:'Backend load'};

async function backendTests(row, integration) {
  const env = {...process.env};
  if (integration) {
    if (!env.CI_SUPABASE_URL || !env.CI_SUPABASE_SERVICE_ROLE_KEY) {
      row.status = 'blocked';
      row.detail = 'Configure CI_SUPABASE_URL and CI_SUPABASE_SERVICE_ROLE_KEY for a disposable test database.';
      return;
    }
    Object.assign(env,{DB_PROVIDER:'supabase',SUPABASE_URL:env.CI_SUPABASE_URL,SUPABASE_SERVICE_ROLE_KEY:env.CI_SUPABASE_SERVICE_ROLE_KEY});
  }
  const dir = await mkdtemp(join(tmpdir(),'easycart-tests-'));
  const report = join(dir,'results.json');
  try {
    let failed = false;
    try {
      await execute(process.execPath,['node_modules/vitest/vitest.mjs','run','--config',integration?'vitest-integration.config.js':'vitest-unit.config.js','--reporter=json','--outputFile',report],{cwd:backend,env,timeout:900000});
    } catch { failed = true; }
    const result = JSON.parse(await readFile(report,'utf8'));
    row.detail = result.numPassedTests+' passed, '+result.numFailedTests+' failed, '+result.numPendingTests+' pending';
    row.tests = result.testResults.flatMap(file=>file.assertionResults.map(test=>({name:test.fullName,status:test.status})));
    row.status = !failed && result.success && result.numTotalTests>0?'passed':'failed';
  } finally { await rm(dir,{recursive:true,force:true}); }
}

export async function full(state, journey) {
  state.started = Date.now();
  state.status = 'running';
  state.steps = Object.entries(labels).flatMap(([suite,label])=>profiles[suite].map(profile=>({
    suite,profile,name:label+' · '+profile.name,status:'queued'
  })));
  state.steps.push({suite:'unit',name:'Backend unit tests',status:'queued'},{suite:'integration',name:'Backend database integration',status:'queued'});
  for (const row of state.steps) {
    row.started = Date.now();
    row.status = 'running';
    try {
      if (row.profile) {
        const child = await journey(row.suite,row.profile);
        row.runId = child.id;
        row.status = child.status;
        row.detail = child.error?.split('\n')[0] || child.steps.at(-1)?.detail;
      } else await backendTests(row,row.suite==='integration');
    } catch(error) {
      row.status = 'failed';
      row.detail = error.message;
    } finally { row.ended = Date.now(); }
  }
  state.status = state.steps.some(s=>s.status==='failed')?'failed':state.steps.some(s=>s.status==='blocked')?'blocked':'passed';
  state.ended = Date.now();
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const state = {};
  await full(state,async (suite,profile)=>{
    const child = {profile,steps:[]};
    await run(suite,child);
    return child;
  });
  console.log(JSON.stringify(state,null,2));
  process.exitCode = Number(state.status!=='passed');
}
