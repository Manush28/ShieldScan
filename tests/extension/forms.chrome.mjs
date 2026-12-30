// Run from the repository root with node tests/extension/forms.chrome.mjs.
// Uses a disposable Chrome profile and simulated messaging, no loaded
// extension.
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {mkdtempSync, readFileSync, rmSync} from 'node:fs'
import {createServer} from 'node:http'

const server = createServer((req, res) => {
  if (req.url != '/late.html') return res.writeHead(404).end();
  res.setHeader('Content-Type', 'text/html');
  res.end(readFileSync('tests/extension/fixtures/late.html'))
})
server.listen(0, '127.0.0.1')
await new Promise(r => server.once('listening', r))
const url = 'http://127.0.0.1:' + server.address().port + '/late.html'
const profile = mkdtempSync('/tmp/late-test-')
const chrome = spawn(
    process.env.CHROME_BIN || 'google-chrome-stable',
    [
      '--headless', '--disable-extensions', '--disable-background-networking',
      '--no-first-run', '--user-data-dir=' + profile, '--remote-debugging-pipe',
      'about:blank'
    ],
    {stdio: ['ignore', 'ignore', 'inherit', 'pipe', 'pipe']})
chrome.once(
    'close',
    () => rmSync(profile, {recursive: true, force: true, maxRetries: 3}))
chrome.stdio[4].setEncoding('utf8')
let id = 0, buf = '', callbacks = {};
chrome.stdio[4].on('data', chunk => {
  buf += chunk;
  let parts = buf.split('\0');
  buf = parts.pop();
  for (let p of parts) {
    let m = JSON.parse(p);
    callbacks[m.id]?.(m.result)
  }
})
function call(method, params = {}, sessionId) {
  return new Promise(r => {
    callbacks[++id] = r;
    chrome.stdio[3].write(
        JSON.stringify({method, params, id, sessionId}) + '\0')
  })
}
const timer = setTimeout(() => {
  chrome.kill();
  process.exit(1)
}, 10000)
try {
  const {targetId} = await call('Target.createTarget', {url})
  const {sessionId} =
      await call('Target.attachToTarget', {targetId, flatten: true})
  const run = async expression =>
      (await call(
           'Runtime.evaluate', {expression, returnByValue: true}, sessionId))
          .result.value
  for (let i = 0; i < 50 && !await run('!!document.querySelector("#show")');
       i++) await new Promise(r => setTimeout(r, 50))
  await run(
          `window.events=[];window.chrome.runtime={id:'test',onMessage:{addListener(fn){window.readForms=fn}},sendMessage:async()=>readForms({type:'read-forms',monitor:true},{id:'test'},x=>events.push(x))};` +
          readFileSync('extension/forms.js', 'utf8'))
  await run("readForms({type:'read-forms',monitor:true},{id:'test'},x=>events.push(x))");
  const change =
      async code => {
    await run(code);
    await new Promise(r => setTimeout(r, 200));
    return run('events')
  };
  const form = {
    state: 'form',
    formVisible: true,
    passwordFieldPresent: true,
    actionRelation: 'absent'
  };
  assert
                     .deepEqual(
                         await change(
                             'document.querySelector("#show").click()'),
                         [{state: 'empty'}, form])
  assert.equal(
      (await change(
           'for(let i=0;i<100;i++)document.querySelector(\'button\').textContent=String(i)'))
          .length,
      2)
  assert.deepEqual(
      (await change(
           'document.forms[0].action=\'https://other.example/path?q=TEST_ONLY\';document.forms[0].hidden=true'))
          .at(-1),
      {...form, formVisible: false, actionRelation: 'cross-origin'})
  assert.deepEqual(
      (await change(
           'document.forms[0].hidden=false;document.forms[0].action=\'/local\';document.querySelector(\'input\').type=\'text\''))
          .at(-1),
      {...form, passwordFieldPresent: false, actionRelation: 'same-origin'})
  assert.deepEqual(
      (await change('document.body.append(document.createElement(\'form\'))'))
          .at(-1),
      {state: 'incomplete'})
  assert.deepEqual(
      (await change(
           'document.querySelectorAll(\'form\').forEach(f=>f.remove())'))
          .at(-1),
      {state: 'empty'})
  assert.equal(await run('events.length'), 6)
  await run("readForms({type:'stop-monitoring'},{id:'test'},()=>{})");
  assert.equal((await change("document.body.append(document.createElement('form'))")).length, 6);
  console.log('PASS', await run('events'))
} finally {
  clearTimeout(timer);
  server.close();
  chrome.kill()
}
