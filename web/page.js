import { renderLine } from './terminal.js';

const $ = (id) => document.getElementById(id);
const LARGEST = 512; // Pixels. The converter reads every pixel in Python.

const worker = new Worker('worker.js', { type: 'module' });
let picture = null;
let made = null;
let asked = 0;

// ---- asking -------------------------------------------------------------------

const settings = () => ({
  width: Math.min(200, Math.max(4, Math.round(Number($('width').value)) || 80)),
  dither: Number($('dither').value),
  floyd: $('dither').value === 'floyd',
});

function columns() {
  const probe = document.createElement('span');
  probe.textContent = '0'.repeat(100);
  const screen = $('screen');
  // A phone shows at least 60 columns.
  const room = document.documentElement.clientWidth - 24;
  screen.style.fontSize = `${Math.max(7, Math.min(13, room / 60 / 0.603))}px`;
  screen.append(probe);
  const cell = probe.getBoundingClientRect().width / 100;
  probe.remove();
  screen.style.setProperty('--w', `${cell}px`);
  screen.style.setProperty('--h', `${cell * 2}px`);
  return Math.min(162, Math.floor(room / cell));
}

function convert(fresh = false) {
  if (!picture) return;
  const { width, dither, floyd } = settings();
  asked += 1;
  worker.postMessage({
    id: asked, width, floyd, dither: floyd ? 2 : dither, columns: columns(),
    ...(fresh ? { name: picture.name, bytes: picture.bytes } : {}),
  });
  const quoted = /[^\w.-]/.test(picture.name) ? `'${picture.name}'` : picture.name;
  const options = picture.name.endsWith('.xp') ? '-x' : `-W ${width} ${floyd ? '-f' : `-d ${dither}`}`;
  $('command').textContent = `$ python3 rextuul.py ${quoted} ${options}`;
}

function use(name, bytes) {
  picture = { name, bytes };
  const isXP = name.endsWith('.xp');
  $('settings').disabled = isXP;
  convert(true);
}

const problem = (text) => {
  $('status').textContent = text;
  $('status').hidden = false;
};

// ---- pictures -----------------------------------------------------------------

async function openSample(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`${path} could not be loaded`);
  use(path.split('/').pop(), new Uint8Array(await response.arrayBuffer()));
}

/** Any picture the browser can read becomes the plain PNG that the converter reads. */
async function asPNG(file) {
  const image = await createImageBitmap(file);
  const scale = Math.min(1, LARGEST / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise((done) => { canvas.toBlob(done, 'image/png'); });
  return new Uint8Array(await blob.arrayBuffer());
}

async function openFile(file) {
  if (!file) return;
  const stem = file.name.replace(/\.[^.]*$/, '') || 'picture';
  try {
    if (/\.xp$/i.test(file.name)) use(`${stem}.xp`, new Uint8Array(await file.arrayBuffer()));
    else use(`${stem}.png`, await asPNG(file));
    $('sample').value = '';
  } catch {
    problem('That file could not be read as a picture.');
  }
}

const sample = () => openSample($('sample').value).catch((error) => problem(error.message));
$('sample').addEventListener('change', sample);
$('open').addEventListener('click', () => $('file').click());
$('file').addEventListener('change', () => {
  openFile($('file').files[0]);
  $('file').value = '';
});
addEventListener('dragover', (event) => event.preventDefault());
addEventListener('drop', (event) => {
  event.preventDefault();
  openFile(event.dataTransfer.files[0]);
});
$('width').addEventListener('change', () => {
  $('width').value = settings().width;
  convert();
});
$('dither').addEventListener('change', () => convert());

let resizing = 0;
let wide = innerWidth;
addEventListener('resize', () => {
  if (innerWidth === wide) return;
  wide = innerWidth;
  clearTimeout(resizing);
  resizing = setTimeout(() => convert(), 250);
});

$('save').addEventListener('click', () => {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([made.bytes]));
  link.download = made.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
});

// ---- what comes back ------------------------------------------------------------

worker.addEventListener('message', ({ data }) => {
  if (data.busy) problem(`${data.busy}…`);
  else if (data.failed) problem(`It did not work: ${data.failed}`);
  else {
    $('status').hidden = true;
    made = { name: data.made, bytes: data.bytes };
    $('said').textContent = data.said.trimEnd();
    $('save').textContent = data.made.endsWith('.xp') ? 'Save XP' : 'Save PNG';
    $('save').disabled = false;
    $('screen').innerHTML = data.lines.map((line) => `<div>${renderLine(line).html}</div>`).join('');
  }
});
worker.addEventListener('error', () => problem('This browser could not start the converter. A newer browser should work.'));

sample();
