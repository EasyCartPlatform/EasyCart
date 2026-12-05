import { profiles } from './profiles.mjs';
import { chromium } from 'playwright';
import { pathToFileURL } from 'node:url';
import { admin, delivery } from './scenarios/roles.mjs';
import { mobile } from './scenarios/mobile.mjs';
import { load } from './scenarios/load.mjs';

export async function run(kind, state, onFrame = () => {}) {
  let browser, page, timer, pendingCapture;
  state.profile ??= profiles[kind]?.[0];
  state.started = Date.now();
  state.samples = [];
  state.checkpoints = [];
  async function capture() {
    if (!page) return;

    try {
      const shot = await page.screenshot({type:'jpeg', quality:65, timeout:1500});
      state.frame = shot;
      onFrame(shot);
      state.frameVersion = (state.frameVersion || 0) + 1;
    } catch { /* Navigation can temporarily interrupt capture. */ }

  }
  async function captureCheckpoint(row) {
    const version = state.frameVersion;
    await capture();
    if (state.frameVersion !== version) {
      row.checkpoint = state.checkpoints.push(state.frame) - 1;
    }
  }
  function startCapture() {
    timer = setInterval(() => {
      if (!pendingCapture) pendingCapture = capture().finally(() => {pendingCapture = undefined});
    }, 160);
  }
  async function step(name, action) {
    const row = {name, status:'running', started:Date.now()};
    state.steps.push(row);
    try {
      row.detail = await action();
      row.status = 'passed';
    } catch (error) {
      row.status = error.code === 'EVAL_BLOCKED' ? 'blocked' : 'failed';
      throw error;
    } finally {
      row.ended = Date.now();
      if (page) {
        clearInterval(timer);
        await pendingCapture;
        await captureCheckpoint(row);
        startCapture();
      }
    }
  }
  try {
    const journeys = {mobile,admin,delivery};
    if (Object.hasOwn(journeys,kind)) {
      browser = await chromium.launch();
      page = await browser.newPage({viewport:{width:state.profile.width,height:state.profile.height}, isMobile:true, hasTouch:true});
      page.setDefaultTimeout(10000);
      startCapture();
      await journeys[kind](page, step);
    } else if (kind === 'load') await load(step, sample => state.samples.push(sample), state.profile);
    else throw Error('Unknown suite');
    state.status = 'passed';
  } catch (error) {
    state.status = error.code === 'EVAL_BLOCKED' ? 'blocked' : 'failed';
    state.error = error.message;
  } finally {
    clearInterval(timer);
    state.ended = Date.now();
    await browser?.close();
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const state = {steps:[]};
  await run(process.argv[2], state);
  delete state.frame;
  delete state.checkpoints;
  console.log(JSON.stringify(state,null,2));
  process.exitCode = Number(state.status !== 'passed');
}
