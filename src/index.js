// deco mojico MCP server — Cloudflare Workers (free plan), stateless.
// Streamable HTTP transport (JSON responses, no sessions). Nothing is stored:
// build_design packs the spec into a link that the app opens in the browser.
import CATALOG from './catalog.js';
import GUIDE from './guide.js';

const PROTOCOL = '2025-06-18';
const SERVER = { name: 'deco-mojico', version: '1.0.2' };
const MAX_LINK = 60000; // characters; longer links get cut by some apps

// ---------- helpers ----------
const LANGS = ['ja', 'en', 'zh', 'ko'];
const pickLang = l => (LANGS.includes(l) ? l : 'en');
const nm = (n, l) => (n && typeof n === 'object' ? n[l] || n.en || n.ja : n);

function near(word, list, n = 3) {
  const w = String(word || '').toLowerCase();
  const d = (a, b) => {
    const m = a.length, k = b.length, r = Array.from({ length: m + 1 }, (_, i) => [i]);
    for (let j = 1; j <= k; j++) r[0][j] = j;
    for (let i = 1; i <= m; i++) for (let j = 1; j <= k; j++)
      r[i][j] = Math.min(r[i - 1][j] + 1, r[i][j - 1] + 1, r[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return r[m][k];
  };
  return list
    .map(x => [x, x.toLowerCase().includes(w) || w.includes(x.toLowerCase()) ? 0 : d(w, x.toLowerCase())])
    .sort((a, b) => a[1] - b[1]).slice(0, n).map(x => x[0]);
}

async function packSpec(spec) {
  const bytes = new TextEncoder().encode(JSON.stringify(spec));
  const cs = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  const buf = new Uint8Array(await new Response(cs).arrayBuffer());
  let bin = '';
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

// ---------- validation ----------
const IDS = {
  style: new Set(CATALOG.styles.map(s => s.id)),
  shape: new Set(CATALOG.shapes.map(s => s.id)),
  font: new Set(CATALOG.fonts.map(f => f.name)),
  pattern: new Set(CATALOG.patterns.map(p => p.id)),
  size: new Set(CATALOG.sizes.map(s => s.id)),
  in: new Set(CATALOG.animations.in.map(a => a.id)),
  emphasis: new Set(CATALOG.animations.emphasis.map(a => a.id)),
  out: new Set(CATALOG.animations.out.map(a => a.id)),
  sound: new Set(CATALOG.sounds.flatMap(g => g.items.map(i => i.id))),
  mood: new Set(CATALOG.moods.map(m => m.id)),
};
const STEPKEYS = ['item', 'kind', 'effect', 'start', 'duration', 'delay', 'from', 'repeat', 'perChar', 'sound', 'volume'];
const POS = ['center', 'top', 'bottom', 'left', 'right', 'top-left', 'top-right', 'bottom-left', 'bottom-right'];
const isCol = c => typeof c === 'string' && /^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(c.trim());

function validate(spec) {
  const errors = [], warnings = [];
  const E = m => errors.push(m), W = m => warnings.push(m);
  const check = (kind, v, where) => {
    if (v == null || v === '') return;
    if (!IDS[kind].has(v)) E(`${where}: unknown ${kind} "${v}". Did you mean: ${near(v, [...IDS[kind]]).join(', ')}?`);
  };
  if (!spec || typeof spec !== 'object' || Array.isArray(spec)) return { errors: ['spec must be a JSON object'], warnings };
  if (spec.format !== 'deco-spec') W('format should be "deco-spec" (set automatically)');
  const cv = spec.canvas || {};
  if (cv.size) check('size', String(cv.size).toLowerCase(), 'canvas.size');
  else if (cv.width || cv.height) {
    for (const k of ['width', 'height']) if (!(+cv[k] >= 100 && +cv[k] <= 4000)) E(`canvas.${k} must be 100–4000`);
  }
  const bg = spec.background || {};
  if (bg.color && !isCol(bg.color)) E('background.color must be a hex colour like "#ffcc00"');
  if (bg.gradient) {
    const g = bg.gradient;
    if (!Array.isArray(g.colors) || g.colors.length < 2) E('background.gradient.colors needs at least 2 colours');
    else g.colors.forEach((c, i) => isCol(c) || E(`background.gradient.colors[${i}] is not a hex colour`));
    if (g.type && !['linear', 'radial'].includes(g.type)) E('background.gradient.type must be "linear" or "radial"');
  }
  if (bg.pattern) check('pattern', bg.pattern.type, 'background.pattern.type');
  if (bg.image) {
    if (!/^https:\/\//.test(bg.image.url || '')) E('background.image.url must be an https URL');
    if (bg.image.fit && !['cover', 'contain'].includes(bg.image.fit)) E('background.image.fit must be "cover" or "contain"');
  }
  const items = spec.items;
  if (!Array.isArray(items) || !items.length) E('items must be a non-empty array');
  const ids = new Map();
  (items || []).forEach((it, i) => {
    const w = `items[${i}]${it && it.id ? ` (${it.id})` : ''}`;
    if (!it || typeof it !== 'object') return E(`${w} must be an object`);
    if (it.id != null) { if (ids.has(it.id)) E(`${w}: duplicate id`); ids.set(it.id, it); }
    const t = it.type || 'text';
    if (!['text', 'shape', 'image'].includes(t)) E(`${w}: type must be text, shape or image`);
    if (t === 'text') {
      if (typeof it.text !== 'string' || !it.text.trim()) E(`${w}: text is empty`);
      else if (it.text.length > 400) W(`${w}: long text (${it.text.length} chars) — short text looks better`);
      check('style', it.style, `${w}.style`); check('font', it.font, `${w}.font`);
      if (it.color && !isCol(it.color)) E(`${w}.color must be a hex colour`);
      if (it.box && it.box !== true) {
        const bx = it.box;
        if (typeof bx !== 'object') E(`${w}.box must be true or an object`);
        else {
          if (bx.color && bx.color !== 'none' && !isCol(bx.color)) E(`${w}.box.color must be a hex colour or "none"`);
          if (bx.shape && !['round', 'notch', 'bevel', 'concave'].includes(bx.shape)) E(`${w}.box.shape must be round, notch, bevel or concave`);
          if (bx.outline && bx.outline.color && !isCol(bx.outline.color)) E(`${w}.box.outline.color must be a hex colour`);
          for (const k of Object.keys(bx)) if (!['color', 'radius', 'shape', 'paddingX', 'paddingY', 'outline'].includes(k)) W(`${w}.box: unknown field "${k}" is ignored`);
        }
      }
    }
    if (t === 'shape') {
      check('shape', it.shape, `${w}.shape`); if (!it.shape) E(`${w}: shape is missing`);
      check('style', it.style, `${w}.style`);
      if (it.color && !isCol(it.color)) E(`${w}.color must be a hex colour`);
      const def = CATALOG.shapes.find(s => s.id === it.shape);
      if (def && it.options) for (const [k, v] of Object.entries(it.options)) {
        const o = def.options.find(o => o.key === k);
        if (!o) W(`${w}.options.${k}: "${it.shape}" has no option "${k}" (has: ${def.options.map(o => o.key).join(', ') || 'none'})`);
        else if (typeof v === 'number' && (v < o.min || v > o.max)) W(`${w}.options.${k}: ${v} is outside ${o.min}–${o.max}`);
      }
    }
    if (t === 'image' && !/^https:\/\//.test(it.url || '')) E(`${w}: url must be an https URL`);
    const p = it.position;
    if (typeof p === 'string' && !POS.includes(p)) E(`${w}.position: use one of ${POS.join(', ')}, {x,y} in px, or {x:"50%",y:"30%"}`);
  });
  const an = spec.animation;
  if (an) {
    if (an.auto && an.auto.mood) check('mood', an.auto.mood, 'animation.auto.mood');
    (an.steps || []).forEach((s, i) => {
      const w = `animation.steps[${i}]`;
      const kind = s.kind || 'in';
      if (!['in', 'emphasis', 'out'].includes(kind)) return E(`${w}.kind must be in, emphasis or out`);
      if (!ids.has(s.item)) E(`${w}.item "${s.item}" is not an item id (${[...ids.keys()].join(', ') || 'give items an id'})`);
      check(kind, s.effect, `${w}.effect`); if (!s.effect) E(`${w}.effect is missing`);
      if (s.start && !['after', 'with', 'click'].includes(s.start)) E(`${w}.start must be after, with or click`);
      if (s.from && !['left', 'right', 'top', 'bottom', 'random'].includes(s.from)) E(`${w}.from must be left, right, top, bottom or random`);
      if (typeof s.sound === 'string') check('sound', s.sound, `${w}.sound`);
      if (s.perChar && ids.get(s.item) && (ids.get(s.item).type || 'text') !== 'text') W(`${w}: perChar only works on text`);
      for (const k of Object.keys(s)) if (!STEPKEYS.includes(k)) W(`${w}: unknown field "${k}" is ignored${k === 'direction' ? ' (use "from": left/right/top/bottom/random)' : ''}`);
      if (s.repeat != null && kind !== 'emphasis') W(`${w}: repeat only applies to emphasis`);
    });
    if (an.auto && an.steps) W('animation has both auto and steps — steps are used');
  }
  return { errors, warnings };
}

// ---------- tools ----------
const langProp = { lang: { type: 'string', enum: LANGS, description: 'Language for the display names in the result: ja, en, zh or ko (default en). Ids are the same in every language.' } };
const ro = { readOnlyHint: true, openWorldHint: false };
const TOOLS = [
  {
    name: 'get_spec_guide',
    title: 'How to write a deco mojico design',
    description: 'Read this first. Explains the deco-spec JSON format used by build_design, with an example and design tips.',
    inputSchema: { type: 'object', properties: {} }, annotations: { title: 'How to write a deco mojico design', readOnlyHint: true, openWorldHint: false },
  },
  {
    name: 'list_styles',
    title: 'List text styles',
    description: 'Decorated text styles (gold, neon, knockout, christmas, …). Use the id in items[].style.',
    inputSchema: { type: 'object', properties: { ...langProp, category: { type: 'string', description: 'Filter by category, e.g. Glow, Metal, Japanese, Pop' }, query: { type: 'string', description: 'Search words in the style id, name or category, e.g. neon, gold, sticker' } } },
    annotations: { title: 'List text styles', readOnlyHint: true, openWorldHint: false },
  },
  {
    name: 'list_animations',
    title: 'List animation effects',
    description: 'Animation effects for in, emphasis and out, with default duration, whether they take a direction, and matching sound.',
    inputSchema: { type: 'object', properties: { ...langProp, kind: { type: 'string', enum: ['in', 'emphasis', 'out'], description: 'Only effects of this kind: in (entrance), emphasis, or out (exit). Leave out for all three.' }, category: { type: 'string', description: 'Effect category: basic, dyn, art or fx2 for in/out effects, or an emphasis category. Leave out for all.' } } },
    annotations: { title: 'List animation effects', readOnlyHint: true, openWorldHint: false },
  },
  {
    name: 'list_shapes',
    title: 'List shapes',
    description: 'Shapes (stars, speech bubbles, ribbons, arrows, …) and their options.',
    inputSchema: { type: 'object', properties: { ...langProp, query: { type: 'string', description: 'Search words in the shape id or name, e.g. star, bubble, ribbon, arrow' } } }, annotations: { title: 'List shapes', readOnlyHint: true, openWorldHint: false },
  },
  {
    name: 'list_fonts',
    title: 'List fonts',
    description: 'Fonts by group: jg/jm/jd/jr Japanese gothic/mincho/display/round, ld/ls/lf/lc Latin display/sans/serif/script, ko Korean, sc/tc Chinese.',
    inputSchema: { type: 'object', properties: { group: { type: 'string', enum: ['jg', 'jm', 'jd', 'jr', 'ld', 'ls', 'lf', 'lc', 'ko', 'sc', 'tc'], description: 'Font group: jg/jm/jd/jr Japanese gothic/mincho/display/round, ld/ls/lf/lc Latin display/sans/serif/script, ko Korean, sc Simplified Chinese, tc Traditional Chinese' }, query: { type: 'string', description: 'Search words in the font name, e.g. Rounded, Mincho, Pop' } } }, annotations: { title: 'List fonts', readOnlyHint: true, openWorldHint: false },
  },
  {
    name: 'list_extras',
    title: 'List sizes, patterns, sounds and moods',
    description: 'Canvas size presets, background patterns, sound effects and auto-animation moods.',
    inputSchema: { type: 'object', properties: { ...langProp } }, annotations: { title: 'List sizes, patterns, sounds and moods', readOnlyHint: true, openWorldHint: false },
  },
  {
    name: 'build_design',
    title: 'Build a design link',
    description: 'Checks a deco-spec and returns a link that opens the finished design in deco mojico, where the user can edit it and export PNG/SVG/PDF/GIF/MP4. Nothing is stored on a server. If errors are returned, fix the spec and call again.',
    inputSchema: { type: 'object', properties: { spec: { type: 'object', description: 'The deco-spec object (see get_spec_guide)' } }, required: ['spec'] },
    annotations: { title: 'Build a design link', readOnlyHint: true, openWorldHint: false },
  },
];

const text = (t, extra) => ({ content: [{ type: 'text', text: typeof t === 'string' ? t : JSON.stringify(t) }], ...extra });
const match = (q, ...vals) => !q || vals.some(v => String(typeof v === 'object' && v ? Object.values(v).join(' ') : v || '').toLowerCase().includes(String(q).toLowerCase()));

async function callTool(name, a = {}, env) {
  const l = pickLang(a.lang);
  switch (name) {
    case 'get_spec_guide': return text(GUIDE);
    case 'list_styles': return text(CATALOG.styles
      .filter(s => (!a.category || s.category.toLowerCase() === a.category.toLowerCase()) && match(a.query, s.id, s.name, s.category))
      .map(s => ({ id: s.id, name: nm(s.name, l), category: s.category, font: s.font })));
    case 'list_animations': {
      const kinds = a.kind ? [a.kind] : ['in', 'emphasis', 'out'];
      const r = {};
      for (const k of kinds) r[k] = CATALOG.animations[k]
        .filter(x => !a.category || x.category === a.category)
        .map(x => ({ id: x.id, name: nm(x.name, l), category: x.category, duration: x.duration, directions: x.directions, sound: x.sound, soundOnByDefault: x.soundOnByDefault }));
      return text(r);
    }
    case 'list_shapes': return text(CATALOG.shapes.filter(s => match(a.query, s.id, s.name)).map(s => ({
      id: s.id, name: nm(s.name, l), lockAspect: s.lockAspect,
      options: s.options.map(o => ({ key: o.key, name: nm(o.name, l), min: o.min, max: o.max, default: o.default })),
    })));
    case 'list_fonts': return text(CATALOG.fonts.filter(f => (!a.group || f.group === a.group) && match(a.query, f.name)));
    case 'list_extras': return text({
      sizes: CATALOG.sizes,
      patterns: CATALOG.patterns.map(p => ({ id: p.id, name: nm(p.name, l) })),
      sounds: CATALOG.sounds.map(g => ({ group: nm(g.group, l), items: g.items.map(i => ({ id: i.id, name: nm(i.name, l) })) })),
      moods: CATALOG.moods.map(m => ({ id: m.id, name: nm(m.name, l), note: nm(m.note, l) })),
    });
    case 'build_design': {
      let spec = a.spec;
      if (typeof spec === 'string') { try { spec = JSON.parse(spec); } catch { return text('spec is not valid JSON', { isError: true }); } }
      const { errors, warnings } = validate(spec);
      if (errors.length) return text({ ok: false, errors, warnings, hint: 'Fix the errors and call build_design again. Use the list_* tools for valid ids.' }, { isError: true });
      spec = { ...spec, format: 'deco-spec', version: spec.version || 1 };
      const base = (env && env.APP_URL) || 'https://deco.mojico.ai/';
      const url = base + '#spec=' + await packSpec(spec);
      if (url.length > MAX_LINK) return text({ ok: false, errors: [`The design is too large for a link (${url.length} characters). Use fewer or shorter items, or image URLs instead of data.`] }, { isError: true });
      const out = { ok: true, open_url: url, warnings, note: 'Give the user this link. It opens the design in deco mojico (no sign-in), where they can edit it and export PNG/SVG/PDF/GIF/MP4.' };
      return text(out, { structuredContent: out });
    }
  }
  return null;
}

// ---------- JSON-RPC ----------
async function handle(msg, env) {
  const { id, method, params = {} } = msg || {};
  const ok = result => ({ jsonrpc: '2.0', id, result });
  const err = (code, message) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } });
  if (!msg || msg.jsonrpc !== '2.0' || typeof method !== 'string') return err(-32600, 'Invalid Request');
  if (id === undefined) return null; // notification
  switch (method) {
    case 'initialize':
      return ok({
        protocolVersion: params.protocolVersion && /^\d{4}-\d\d-\d\d$/.test(params.protocolVersion) && params.protocolVersion <= PROTOCOL ? params.protocolVersion : PROTOCOL,
        capabilities: { tools: { listChanged: false } },
        serverInfo: SERVER,
        instructions: 'deco mojico makes decorated text graphics and short animations. Call get_spec_guide once, look up ids with the list_* tools, then call build_design and give the user the open_url.',
      });
    case 'ping': return ok({});
    case 'tools/list': return ok({ tools: TOOLS });
    case 'tools/call': {
      try {
        const r = await callTool(params.name, params.arguments || {}, env);
        return r ? ok(r) : err(-32602, `Unknown tool: ${params.name}`);
      } catch (e) { return ok(text('Internal error: ' + (e && e.message), { isError: true })); }
    }
  }
  return err(-32601, 'Method not found');
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Accept, Mcp-Protocol-Version, Mcp-Session-Id',
};

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (url.pathname === '/' && req.method === 'GET' && (req.headers.get('accept') || '').includes('text/html'))
      return Response.redirect('https://mojico.ai/ai/', 302);
    if (url.pathname === '/' && req.method === 'GET')
      return new Response('deco mojico MCP server. Connect your AI app to ' + url.origin + '/mcp', { headers: { 'Content-Type': 'text/plain; charset=utf-8', ...CORS } });
    if (url.pathname !== '/mcp') return new Response('Not found', { status: 404, headers: CORS });
    if (req.method === 'GET') return new Response('Method Not Allowed', { status: 405, headers: { Allow: 'POST', ...CORS } });
    if (req.method !== 'POST') return new Response('Method Not Allowed', { status: 405, headers: CORS });
    if (+req.headers.get('content-length') > 256000) return new Response('Too large', { status: 413, headers: CORS });
    let body;
    try { body = await req.json(); } catch { return Response.json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }, { status: 400, headers: CORS }); }
    const batch = Array.isArray(body);
    const res = (await Promise.all((batch ? body : [body]).map(m => handle(m, env)))).filter(Boolean);
    if (!res.length) return new Response(null, { status: 202, headers: CORS });
    return Response.json(batch ? res : res[0], { headers: CORS });
  },
};
