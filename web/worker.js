// Runs rextuul.py away from the page, so a large picture does not freeze it.
import { loadPyodide } from './pyodide/pyodide.mjs';

async function text(path) {
  const response = await fetch(new URL(path, import.meta.url));
  if (!response.ok) throw new Error(`${path} could not be loaded`);
  return response.text();
}

const started = (async () => {
  postMessage({ busy: 'Loading Python' });
  const [python, ...files] = await Promise.all([
    loadPyodide({ indexURL: new URL('./pyodide/', import.meta.url).href }),
    text('rextuul.py'),
    text('web_demo.py'),
  ]);
  python.FS.mkdirTree('/program');
  python.FS.writeFile('/program/rextuul.py', files[0]);
  python.FS.writeFile('/program/web_demo.py', files[1]);
  return python.runPython(`
import sys
sys.path.insert(0, "/program")
import web_demo
web_demo.Demo()
`);
})();

const reason = (error) => String(error.message ?? error).trim().split('\n').pop().replace(/^\w*Error: /, '');

// One message at a time. Settings that were already replaced are skipped.
let latest = 0;
let queue = started.catch((error) => postMessage({ failed: reason(error) }));

onmessage = ({ data }) => {
  latest = data.id;
  queue = queue.then(async () => {
    const demo = await started;
    if (data.bytes) demo.open(data.name, data.bytes);
    if (data.id !== latest) return;
    postMessage({ busy: 'Converting' });
    const said = demo.convert(data.width, data.dither, data.floyd);
    const shown = JSON.parse(demo.show(data.columns));
    const made = demo.result();
    const bytes = made.toJs();
    made.destroy();
    postMessage({ said, ...shown, bytes });
  }).catch((error) => postMessage({ failed: reason(error) }));
};
