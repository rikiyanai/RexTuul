// Turns one line of terminal output into HTML that keeps every character on the grid.

const PAPER = [12, 12, 12];
const INK = [208, 208, 208];
const BRIGHT = { 96: [97, 214, 214] };

const rgb = (c) => `rgb(${c})`;
const escape = (text) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Half blocks are drawn, not typed: a font leaves gaps between them.
const BLOCKS = {
  '▀': (fg, bg) => `linear-gradient(${fg} 50%,${bg} 50%)`,
  '▄': (fg, bg) => `linear-gradient(${bg} 50%,${fg} 50%)`,
  '▌': (fg, bg) => `linear-gradient(90deg,${fg} 50%,${bg} 50%)`,
  '▐': (fg, bg) => `linear-gradient(90deg,${bg} 50%,${fg} 50%)`,
  '█': (fg) => `linear-gradient(${fg},${fg})`,
};
const FRAME = /[│┃┌└┏┗├]|^\+-|^\| /;

const plain = () => ({ fg: INK, bg: PAPER, bold: false, dim: false, under: false, swap: false });

function apply(style, codes) {
  const list = codes === '' ? [0] : codes.split(';').map(Number);
  for (let i = 0; i < list.length; i += 1) {
    const code = list[i];
    if (code === 0) Object.assign(style, plain());
    else if (code === 1) style.bold = true;
    else if (code === 2) style.dim = true;
    else if (code === 4) style.under = true;
    else if (code === 7) style.swap = true;
    else if (code === 39) style.fg = INK;
    else if (code === 49) style.bg = PAPER;
    else if (BRIGHT[code]) style.fg = BRIGHT[code];
    else if (code === 38 || code === 48) {
      style[code === 38 ? 'fg' : 'bg'] = list.slice(i + 2, i + 5);
      i += 4;
    }
  }
}

function css(style, char) {
  let { fg, bg } = style;
  if (style.swap) [fg, bg] = [bg, fg];
  if (style.dim) fg = fg.map((value, i) => Math.round(value * 0.55 + bg[i] * 0.45));
  const out = [];
  if (BLOCKS[char]) out.push(`color:transparent;background:${BLOCKS[char](rgb(fg), rgb(bg))}`);
  else {
    if (String(fg) !== String(INK)) out.push(`color:${rgb(fg)}`);
    if (String(bg) !== String(PAPER)) out.push(`background:${rgb(bg)}`);
  }
  if (style.bold) out.push('font-weight:bold');
  if (style.under) out.push('text-decoration:underline;text-decoration-color:' + rgb(fg));
  return out.join(';');
}

/** One line of output: its HTML, and whether long text in it may wrap. */
export function renderLine(line) {
  const wraps = !line.includes('\x1b') && !FRAME.test(line);
  if (wraps) return { html: escape(line), wraps };
  const style = plain();
  const runs = [];
  for (const [, codes, text] of line.matchAll(/\x1b\[([0-9;]*)m|([^\x1b]+)/g)) {
    if (codes !== undefined) {
      apply(style, codes);
      continue;
    }
    // Letters stay together. Anything else gets its own cell, so a font that
    // draws it wider cannot push the rest of the row.
    for (const [piece] of text.matchAll(/[ -~]+|./gu)) {
      const look = css(style, piece);
      const last = runs.at(-1);
      if (last && last.look === look && last.ascii && /^[ -~]/.test(piece)) last.text += piece;
      else runs.push({ text: piece, look, ascii: /^[ -~]/.test(piece) });
    }
  }
  const html = runs.map(({ text, look }) => {
    const cells = [...text].length;
    return `<span style="width:calc(${cells}*var(--w));${look}">${escape(text)}</span>`;
  }).join('');
  return { html, wraps };
}
