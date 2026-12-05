import {readFile} from 'node:fs/promises';
import {parseEnv} from 'node:util';
import { profiles } from '../profiles.mjs';

export async function load(step, record = () => {}, {requests, workers} = profiles.load[0]) {
  let configuredPort = process.env.EVAL_BACKEND_PORT || process.env.PORT;
  if (!configuredPort) {
    try {
      configuredPort = parseEnv(await readFile(new URL('../../backend/.env',import.meta.url),'utf8')).PORT;
    } catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  const port = Number(configuredPort || 5000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Invalid EVAL_BACKEND_PORT');
  const endpoint = 'http://127.0.0.1:'+port+'/api/health';
  await step(requests+' local health requests · concurrency '+workers, async () => {
    try {
      const probe = await fetch(endpoint,{signal:AbortSignal.timeout(3000),redirect:'error'});
      if (!probe.ok) throw Error('HTTP '+probe.status);
      if ((await probe.json()).status !== 'ok') throw Error('Unexpected health response');
    } catch (cause) {
      const error = Error('Health check unavailable at '+endpoint+' ('+(cause.cause?.code || cause.message)+'). Load measurement did not start.');
      error.code = 'EVAL_BLOCKED';
      throw error;
    }
    const times = [];
    let errors = 0;
    let next = 0;
    async function worker() {
      while (next++ < requests) {
        const start = performance.now();
        let status = 0;
        let ok = false;
        try {
          const response = await fetch(endpoint, {signal: AbortSignal.timeout(3000), redirect: 'error'});
          status = response.status;
          ok = response.ok && (await response.json()).status === 'ok';
        } catch { /* A timeout or invalid response counts as a failed sample. */ }
        const ms = Math.round(performance.now() - start);
        if (!ok) errors++;
        times.push(ms);
        record({ ms, ok, status, at: Date.now() });
      }
    }
    await Promise.all(Array.from({length:workers},worker));
    const p95 = Math.ceil(times.sort((a,b) => a-b)[Math.ceil(requests*.95)-1]);
    const summary = errors + '/'+requests+' failed · p95 ' + p95 + ' ms';
    if (errors) throw Error(summary+' at '+endpoint+'. Check the backend port and database readiness.');
    if (p95 > 1000) throw Error(summary+' exceeds the 1,000 ms budget');
    return summary+' at '+endpoint;
  });
}
