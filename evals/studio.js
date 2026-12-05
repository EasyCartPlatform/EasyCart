import { mobileCases, cases } from './mobile-cases.mjs';
import { profiles } from './profiles.mjs';
const nextProfile = Object.fromEntries(Object.entries(profiles).map(([suite,choices])=>[suite,choices[0]]));
function currentRun() {
  return runs.find(r=>r.suite===view && (selected ? r.id===selected : r.profile?.name===nextProfile[view].name));
}
function describe(profile) {
  return profile.width ? profile.width+' × '+profile.height : profile.requests+' requests · '+profile.workers+' workers';
}
function drawChoices() {
  $('#choices').replaceChildren(...profiles[view].map(profile=>{
    const button = element('button',profile.name);
    button.append(element('small',describe(profile)));
    button.setAttribute('aria-pressed',String(profile===nextProfile[view]));
    button.onclick=()=>{nextProfile[view]=profile;selected=undefined;inspecting=undefined;drawChoices();render();$('#choices button[aria-pressed=true]').focus()};
    return button;
  }));
}
const $ = selector => document.querySelector(selector);
const names = {mobile:'Customer',admin:'Admin',delivery:'Delivery',load:'Backend load'};
let inspecting, gallerySignature, requestSignature;
const dialog = $('dialog');
let view = 'mobile', selected, runs = [], connected = false, submitting = false;
let tabKey = '', launchError = '', lastFrame = '', historySignature = '';
const duration = ms => ms < 1000 ? ms+' ms' : (ms/1000).toFixed(1)+' s';
function element(tag,text,cls) {
  const node = document.createElement(tag);
  node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
function percentile(samples) {
  const values = samples.map(s=>s.ms).sort((a,b)=>a-b);
  return values[Math.ceil(values.length*.95)-1];
}
function showHistory() {
  const list = runs.filter(r=>r.suite===view);
  const signature = JSON.stringify([view,selected,nextProfile[view].name,list.map(r=>[r.id,r.status])]);
  if (signature === historySignature) return;
  historySignature = signature;
  $('#history').replaceChildren(...list.map(r=>{
    const button = element('button',names[r.suite]+' · '+(r.profile?.name || 'Standard'));
    button.setAttribute('aria-current',String(r.id===currentRun()?.id));
    button.append(element('span',r.status,r.status),element('small',new Date(r.started).toLocaleTimeString()));
    button.onclick = ()=>{selected=r.id;nextProfile[view]=profiles[view].find(p=>p.name===r.profile?.name)||profiles[view][0];drawChoices();render()};
    return button;
  }));
  if (!list.length) $('#history').append(element('p','Runs from this studio session will appear here.','empty'));
}
let batchSignature = '';
function renderBatch() {
  const batch = runs.find(run=>run.suite==='full');
  $('#runAll').disabled = !connected || submitting || runs.some(run=>run.status==='running');
  const signature = JSON.stringify([batch?.id,batch?.status,batch?.steps.map(s=>s.status)]);
  if (signature===batchSignature) return;
  batchSignature = signature;
  $('#batchStatus').textContent = batch ? batch.status+' · '+batch.steps.filter(s=>s.ended).length+' / '+batch.steps.length+' completed' : '';
  $('#batchResults').replaceChildren(...(batch?.steps || []).map(s=>{
    const row = element('details','');
    row.append(element('summary',s.name+' · '+s.status),element('p',s.detail || s.status));
    if (s.runId && runs.some(run=>run.id===s.runId)) {
      const link = element('a','Inspect run');
      link.href='#'+s.suite;
      link.onclick=()=>{nextProfile[s.suite]=profiles[s.suite].find(p=>p.name===s.profile.name)};
      row.append(link);
    }
    for (const test of s.tests || []) row.append(element('div',test.status+' · '+test.name));
    return row;
  }));
}
$('#runAll').onclick=async()=>{
  submitting=true;renderBatch();
  try {
    const response=await fetch('/full',{method:'POST'});
    if (!response.ok) throw Error('Full suite could not start (HTTP '+response.status+'). Restart the studio if its runner has changed.');
    $('#batchStatus').textContent='Starting full suite…';
  } catch(error) { $('#batchStatus').textContent=error.message; }
  finally {submitting=false}
};
function render() {
  renderBatch();
  const mobile = view!=='load';
  $('#suiteWorkspace').dataset.suite = view;
  const r = currentRun();
  const profile = r?.profile || nextProfile[view];
  $('#profileHelp').textContent = mobile ? 'Viewport for your next journey' : 'Traffic for your next load test';
  $('#export').disabled = !r || r.status==='running';
  const steps = r?.steps || [], samples = r?.samples || [], passed = steps.filter(s=>s.status==='passed').length;
  const failures = samples.filter(s=>!s.ok).length;
  $('#title').textContent = names[view];
  $('#description').textContent = mobile?({mobile:'Customer sign-in and registration',admin:'Admin user directory using synthetic accounts',delivery:'Delivery partner registration and sign-in'})[view]:'Measure the local health endpoint under concurrent requests.';
  $('#start').disabled = !connected || submitting || runs.some(run=>run.status==='running');
  $('#start').textContent = runs.some(run=>run.status==='running') && runs[0].suite===view?'Running…':'▶  Run suite';
  $('#connection').textContent = connected?'Studio online':'Disconnected';
  $('#connection').classList.toggle('online',connected);
  const status = r?.status || 'idle';
  $('#status').textContent = status;
  $('#status').className = status;
  const metrics = [
    ['Run status',status],['Duration',r?duration((r.ended || Date.now())-r.started):'—'],
    mobile?['Steps passed',r?passed+' / '+(cases[view]?.length || 0):'—']:['Completed',r?samples.length+' / '+profile.requests:'—'],
    mobile?['Frames captured',r?r.frameVersion || 0:'—']:['p95 latency',samples.length?duration(percentile(samples)):'—']
  ];
  $('#metrics').replaceChildren(...metrics.map(([label,value])=>{
    const box = element('div','','metric');
    box.append(element('label',label),element('strong',value));
    return box;
  }));
  $('#visualTitle').textContent = mobile?'Device monitor':'Request latency';
  $('#visualMeta').textContent = mobile?'Chromium · '+describe(profile):'GET /api/health';
  if (mobile) {
    $('.phone').style.aspectRatio = profile.width+' / '+profile.height;
    $('.phone').style.width = 'min(100%, '+Math.round(profile.width * 0.58)+'px)';
  }
  $('#device').hidden = !mobile;
  $('#plot').hidden = mobile;
  const checkpoint = mobile && inspecting?.run === r?.id && inspecting ? inspecting.index : undefined;
  let frame = '';
  if (mobile && r) {
    if (checkpoint !== undefined) frame = '/frame/'+r.id+'?case='+checkpoint;
    else if (r.status === 'running') frame = '/live/'+r.id;
    else if (r.frameVersion) frame = '/frame/'+r.id;
  }
  const captures = mobile ? steps.filter(step => step.checkpoint !== undefined) : [];
  $('#gallery').hidden = !captures.length;
  const signature = JSON.stringify([r?.id,captures.length,checkpoint]);
  if (gallerySignature !== signature) {
    gallerySignature = signature;
    $('#shotCount').textContent = captures.length+' / '+(cases[view]?.length || 0);
    $('#shots').replaceChildren(...captures.map(step => {
      const button = element('button','');
      const image = document.createElement('img');
      image.src = '/frame/'+r.id+'?case='+step.checkpoint;
      image.alt = '';
      button.setAttribute('aria-pressed',String(checkpoint === step.checkpoint));
      button.append(image,element('span',step.name),element('small',step.status,step.status));
      button.onclick = () => {
        inspecting = {run:r.id,index:step.checkpoint};
        render();
        $('#shots [aria-pressed=true]')?.focus({preventScroll:true});
      };
      return button;
    }));
  }
  $('#follow').hidden = checkpoint === undefined;
  $('#previewMode').textContent = !mobile ? '' : checkpoint !== undefined
    ? 'Screenshot · '+steps.find(s=>s.checkpoint===checkpoint)?.name
    : r?.status==='running' ? 'Live screen' : r?.frameVersion ? 'Final screenshot' : '';
  if (frame !== lastFrame) {
    lastFrame = frame;
    $('iframe').srcdoc = frame ? '<style>*{margin:0}img{width:100%;display:block}</style><img alt="Captured mobile screen" src="'+frame+'">' : '';
  }
  $('#waiting').hidden = Boolean(frame && r?.frameVersion);
  $('#waiting').textContent = status==='running'?'Connecting to Chromium…':status==='failed'?'Capture unavailable. See error details.':'Waiting for a mobile run';
  if (!mobile) {
    const requestKey = JSON.stringify([r?.id,samples.length]);
    if (requestSignature !== requestKey) {
      requestSignature = requestKey;
      $('#requests').replaceChildren(...samples.map((sample,index) => {
        const row = document.createElement('tr');
        row.append(element('td',index+1),element('td',sample.status || 'No response'),
          element('td',duration(sample.ms)),element('td',sample.ok?'Passed':'Failed',sample.ok?'passed':'failed'));
        return row;
      }));
    }
    $('#chart').style.setProperty('--requests',profile.requests);
    const max = Math.max(1,...samples.map(s=>s.ms));
    $('.axis').textContent = samples.length?'Response time · 0–'+max+' ms':'Response time (ms)';
    $('#chart').replaceChildren(...samples.map((s,i)=>{
      const bar = element('i','',s.ok?'':'bad');
      bar.style.height = Math.max(1,100*s.ms/max)+'%';
      bar.title = 'Request '+(i+1)+' · '+s.ms+' ms · '+(s.status || 'Network error');
      return bar;
    }));
    if (!samples.length) $('#chart').append(element('p','Waiting for request samples','empty'));
  }
  const plan = mobile
    ? cases[view]
    : [describe(profile)];
  const progress = $('#progress');
  progress.max = mobile ? plan.length : profile.requests;
  progress.value = mobile ? steps.filter(s => s.ended).length : samples.length;
  progress.setAttribute('aria-label', mobile ? 'Completed journey steps' : 'Completed health requests');
  $('#steps').replaceChildren(...plan.map((name,index) => {
    const step = steps[index];
    const row = element('article',step?.name || name);
    row.dataset.state = step?.status || 'pending';
    const detail = step
      ? [step.status, duration((step.ended || Date.now()) - step.started), step.detail].filter(Boolean).join(' · ')
      : status === 'failed' ? 'Skipped' : 'Pending';
    row.append(element('small',detail,'time'));
    if (step?.checkpoint !== undefined) {
      const button = element('button','View screenshot','checkpoint');
      button.setAttribute('aria-pressed',String(checkpoint===step.checkpoint));
      button.onclick = ()=>{ inspecting={run:r.id,index:step.checkpoint};render() };
      row.append(button);
    }
    return row;
  }));
  $('#insight').textContent = !r?(mobile?cases[view].join(' · '):'The suite passes when all '+profile.requests+' health checks succeed and p95 is at or below 1,000 ms.'):mobile?
    (r.status==='failed'?'Inspect '+(steps.find(s=>s.status==='failed')?.name || 'browser startup')+' in the error details.':passed+' of '+(cases[view]?.length || 0)+' mobile checks passed.'):
    (status==='blocked'?r.error:samples.length?failures+' failed responses across '+samples.length+' requests. The p95 budget is 1,000 ms.':'Waiting for the backend to respond.');
  const error = launchError || r?.error || '';
  $('#debug').hidden = !error;
  $('pre').textContent = error;
  showHistory();
}
function navigate() {
  const route = location.hash.slice(1);
  const suiteOpen = Object.hasOwn(names, route);
  $('#overview').hidden = suiteOpen;
  $('#suiteWorkspace').hidden = !suiteOpen;
  if (suiteOpen) {
    view = route;
    selected = undefined;
    inspecting = undefined;
    launchError = '';
    drawChoices();
    render();
  }
  document.querySelectorAll('.suite-links nav a').forEach(link => {
    if (link.hash === location.hash) link.setAttribute('aria-current','page');
    else link.removeAttribute('aria-current');
  });
  window.scrollTo(0,0);
}
$('#caseIndex').replaceChildren(...mobileCases.map(name => element('li',name)));
window.addEventListener('hashchange',navigate);
$('#start').onclick = async ()=>{
  submitting=true;launchError='';render();
  try {
    const response=await fetch('/'+view,{method:'POST', headers:{'X-Run-Profile':nextProfile[view].name}});
    if (!response.ok) throw Error('Run request failed (HTTP '+response.status+').');
    selected=await response.text();
  } catch(error) {launchError=error.message;$('#debug').open=true}
  finally {submitting=false;render()}
};
$('#settings').onclick=()=>{
  $('#key').value='';
  $('#keyStatus').textContent=tabKey?'A key is set for this tab.':'No key configured.';
  dialog.returnValue='';
  dialog.showModal();
};
dialog.addEventListener('close',()=>{
  if (dialog.returnValue==='save' && $('#key').value.trim()) tabKey=$('#key').value.trim();
  if (dialog.returnValue==='clear') tabKey='';
  $('#key').value='';
});
async function poll() {
  try {
    const response=await fetch('/state');
    if (!response.ok) throw Error();
    runs=await response.json();connected=true;
  } catch {connected=false}
  render();
  setTimeout(poll,450);
}
$('#export').onclick = ()=>{
  const run = currentRun();
  if (!run || run.status==='running') return;
  const url = URL.createObjectURL(new Blob([JSON.stringify(run,null,2)],{type:'application/json'}));
  const link = document.createElement('a');
  link.href=url;link.download=view+'-'+run.id+'.json';link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
};
$('#follow').onclick = ()=>{inspecting=undefined;render()};
navigate();poll();
