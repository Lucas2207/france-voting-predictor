/**
 * Schéma de live_data.json (produit par `python -m pipeline`).
 * @typedef {{ id: string, name: string, wiki: string, party: string, badge: string, color: string, main: boolean, aliases: string[], declaration?: string | null }} Candidate
 * @typedef {{ id: string, name: string, badge: string, color: string }} Party
 * @typedef {{ id: string, date: string, ralliement: string | null, source: string }} Withdrawal
 * @typedef {{ date: string, soutien: string, soutien_nom: string, candidat: string, accord: string | null, source: string }} Alliance
 * @typedef {{ withdrawals: Withdrawal[], former_candidates: Candidate[], alliances: Alliance[] }} Campaign
 * @typedef {{ articles_7d: number, share_7d: number, adjustment: number, status: 'ok' | 'trop_peu_articles' }} MediaSignal
 * @typedef {{ id: string, poll_avg: number, poll_lo: number, poll_hi: number, n_polls: number, change_7d: number | null, media: MediaSignal, projected: number, projected_lo: number, projected_hi: number }} Projection
 * @typedef {{ mean: number, lo: number, hi: number, n_polls: number }} PollAverage
 * @typedef {{ date: string, polls: Record<string, PollAverage> }} HistoryEntry
 * @typedef {{ pollster: string, end_date: string, sample: number | null, url: string | null, scores: Record<string, number>, scenarios: number }} Poll
 * @typedef {{ date: string, candidates: Record<string, { articles: number }> }} MediaDay
 * @typedef {{ outlet: string, title: string, url: string }} SourceLink
 * @typedef {{ date: string, title: string, description: string, category: string, candidates: string[], origin: 'presse' | 'wikipedia', sources: SourceLink[] }} CampaignEvent
 * @typedef {{ outlet: string, ok: boolean, lean?: string, items?: number, error?: string }} FeedStatus
 * @typedef {{ polls?: string, polls_fetched?: string, feeds: FeedStatus[], articles_total: number, articles_analysed: number, analysis_models: Record<string, number>, media_since: string | null }} Sources
 * @typedef {{ id: string, followers: (number | null)[], change_week: (number | null)[], change_month: (number | null)[], latest_by_platform: Record<string, number> }} PersonSeries
 * @typedef {{ id: string, members: string[], followers: (number | null)[], change_week: (number | null)[], change_month: (number | null)[] }} PartySeries
 * @typedef {{ id: string, followers: (number | null)[], change_week: (number | null)[], change_month: (number | null)[] }} NetworkSeries
 * @typedef {{ dates: string[], platforms: string[], candidates: PersonSeries[], parties: PartySeries[], influencers: PersonSeries[], by_platform: Record<string, { candidates: NetworkSeries[], influencers: NetworkSeries[] }> }} Followers
 * @typedef {{ date: string, candidate: string, channel: string, show: string | null, audience_viewers: number | null, audience_share: number | null, source: SourceLink }} Interview
 * @typedef {Record<string, { count: number, avg_viewers: number | null, avg_share: number | null }>} InterviewSummary
 * @typedef {{ id: string, name: string, color: string | null, group?: string | null, views: (number | null)[], change: (number | null)[], subscribers: (number | null)[], latest: { date: string, views: number, subscribers: number | null, videos: number, title: string } | null }} YouTubeSeries
 * @typedef {{ dates: string[], candidates: YouTubeSeries[], media: YouTubeSeries[], influencers: YouTubeSeries[] }} YouTube
 * @typedef {{ id: string, name: string, party: string, statut: 'non_candidat' | 'a_verifier' | 'president_en_exercice', note: string, followers: number | null, youtube_views: number | null, youtube_subscribers: number | null, youtube_subs_gain_7d: number | null, platforms?: Record<string, number> }} Influencer
 * @typedef {{ period: string, fetched: string, total_tv: number | null, shares: Record<string, number> }} TvWeek
 * @typedef {{ id: string, name: string, platforms: Record<string, number>, total: number }} PartyPage
 * @typedef {{ video_id: string, title: string, channel: string, published: string, candidates: string[], views: number, url: string }} OwnVideo
 * @typedef {{ last_updated: string, own_videos: OwnVideo[], party_pages: PartyPage[], tv_weekly: TvWeek | null, today: string, candidates: Candidate[], parties: Party[], influencers: Influencer[], youtube: YouTube, projection: Projection[], history: HistoryEntry[], polls: Poll[], media_daily: MediaDay[], media_by_outlet: Record<string, Record<string, number>>, events: CampaignEvent[], followers: Followers, interviews: Interview[], interview_summary: InterviewSummary, media_monthly: { months: string[], candidates: Record<string, number[]> }, medias_candidats: { surveyed?: string[], articles_distincts?: number, rows: { candidate: string, date: string, station: string, subject: 'oui' | 'partiellement' | 'non', key: string }[] }, sources: Sources, parameters?: Record<string, number> }} LiveData
 */

/** @type {LiveData} */
let data = /** @type {LiveData} */ ({});
/** @type {Record<string, Candidate>} */
let candById = {};
/** @type {Record<string, Party>} */
let partyById = {};
/** @type {Record<string, any>} */
const charts = {};

/** Au-delà de ce nombre de séries, la légende (dessinée dans le canevas) n'est plus affichée. */
const LEGEND_MAX = 12;

/**
 * Crée un graphique ; masque sa légende quand elle prendrait plus de place que la courbe.
 * @param {HTMLCanvasElement} el
 * @param {any} cfg
 */
function newChart(el, cfg) {
  const legend = cfg.options && cfg.options.plugins && cfg.options.plugins.legend;
  if (legend && legend.display) {
    const shown = (cfg.data.datasets || []).filter((/** @type {any} */ d) => !String(d.label).startsWith('_')).length;
    legend.display = shown <= LEGEND_MAX;
  }
  return new Chart(el, cfg);
}

/**
 * Gain de la période affichée (semaine ou mois en cours) pour une série d'abonnés.
 * @param {{ change_week: (number | null)[], change_month: (number | null)[] }} s
 * @returns {(number | null)[]}
 */
function gainOf(s) {
  return followersMode === 'month' ? s.change_month : s.change_week;
}

/** Entités cochées, graphique par graphique. Clés : « cand:<id> », « party:<id> », « media:<id> », « inf:<id> ». */
/** @type {Record<string, Set<string>>} */
const chartSel = {};
/** Options de chaque graphique et entités cochées par défaut (raccourci « Principaux »). */
/** @type {Record<string, { options: { key: string, label: string, color: string, badge: string }[], isMain: (key: string) => boolean }>} */
const chartOpts = {};
/** Graphiques de la section YouTube (la table reprend les entités cochées dans l'un d'eux). */
const YT_CHARTS = ['ytCandChart', 'ytMediaTvChart', 'ytMediaPresseChart'];
/** @type {'total' | 'week' | 'month'} */
let followersMode = 'total';
/** @type {'viewers' | 'share'} */
/** @type {'total' | 'change'} */
let youtubeMode = 'total';

let GRID = '#EEF0F3';
let INK = '#334155';
let MUTED = '#64748B';
/** Couleurs claires d'origine et variantes sombres des candidats (config/couleurs_sombre.json). */
/** @type {Record<string, string>} */
const lightColor = {};
/** @type {Record<string, string>} */
let darkColor = {};
let dark = false;

/**
 * @param {string} id
 * @returns {HTMLElement}
 */
function $(id) {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Élément introuvable : #${id}`);
  return el;
}

/** @type {Record<string, string>} */
const HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
// Tout texte venant des flux RSS / de Wikipédia est échappé avant insertion.
/** @param {unknown} s */
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => HTML_ESCAPES[c]);
/** @param {number | null | undefined} v @param {number} [digits] */
const fmt = (v, digits = 1) => v == null ? '—' : v.toLocaleString(LOCALES[lang], { minimumFractionDigits: digits, maximumFractionDigits: digits });
/** @param {number | null | undefined} v @param {number} [digits] */
const signed = (v, digits = 1) => v == null ? '—' : (v > 0 ? '+' : v < 0 ? '−' : '') + fmt(Math.abs(v), digits);
/** Abonnés lisibles : 1,23 M, 850 k, 4 210. @param {number | null | undefined} v */
const compact = (v) => {
  if (v == null) return '—';
  const a = Math.abs(v);
  if (a >= 1e6) return `${fmt(v / 1e6, 2)} M`;
  if (a >= 1e3) return `${fmt(v / 1e3, 0)} k`;
  return fmt(v, 0);
};
/** @param {string | null | undefined} u */
const safeUrl = (u) => /^https?:\/\//.test(u || '') ? u : '#';
/** @param {string} hex @param {number} a */
function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}
/** @param {string} id @returns {HTMLCanvasElement} */
const canvas = (id) => /** @type {HTMLCanvasElement} */ ($(id));
/** Date et heure au format de la langue (fr : 27/10/2026 22:59). @param {string} stamp « AAAA-MM-JJ HH:MM » */
const dateTime = (stamp) => new Date(stamp.replace(' ', 'T')).toLocaleString(LOCALES[lang], { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
/** Date courte ; une date seule est lue à midi pour ne pas glisser d'un jour selon le fuseau. @param {string} iso */
/** Retraits, anciens candidats et ralliements (config/campagne.json). @returns {Campaign} */
const campaign = () => Object.assign({ withdrawals: [], former_candidates: [], alliances: [] }, /** @type {any} */ (data).campaign || {});
const WITHDRAWN_LIGHT = '#7C8798';
const WITHDRAWN_DARK = '#94A3B8';
/** Retrait déjà effectif d'un candidat, s'il y en a un. @param {string} id */
const withdrawalOf = (id) => campaign().withdrawals.find(w => w.id === id && w.date <= data.today);
/** Nom sans le prénom ni la précision entre parenthèses, pour les étiquettes du graphique. @param {string} name */
const lastName = (name) => name.replace(/\s*\(.*\)$/, '').split(' ').slice(1).join(' ') || name;
/** @param {string} id */
const nameOf = (id) => (candById[id] && candById[id].name) || id;

const shortDate = (iso) => new Date(iso.length === 10 ? iso + 'T12:00:00' : iso).toLocaleDateString(LOCALES[lang], { day: '2-digit', month: 'short' });

async function init() {
  applyStatic();
  const sel = document.getElementById('langSelect');
  if (sel) sel.addEventListener('change', () => setLang(/** @type {HTMLSelectElement} */ (sel).value));
  try {
    const res = await fetch('live_data.json', { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    data = await res.json();
  } catch (e) {
    $('lastUpdated').textContent = t('header.unavailable', { error: e instanceof Error ? e.message : String(e) });
    return;
  }
  data.candidates.forEach(c => { candById[c.id] = c; lightColor[c.id] = c.color; });
  // Anciens candidats (retirés) : tracés seulement dans le graphique des sondages
  campaign().former_candidates.forEach(c => { candById[c.id] = c; lightColor[c.id] = c.color; });
  darkColor = await loadDarkColors();
  // Candidats retirés : en gris dans tous les graphiques
  Object.values(candById).filter(c => withdrawalOf(c.id)).forEach(c => {
    lightColor[c.id] = WITHDRAWN_LIGHT;
    darkColor[c.id] = WITHDRAWN_DARK;
    c.color = WITHDRAWN_LIGHT;
  });
  (data.parties || []).forEach(p => { partyById[p.id] = p; });

  // Le président en exercice n'est jamais compté dans les totaux de parti (pas de case à cocher)
  (data.influencers || []).filter(i => !isSittingPresident(i)).forEach(i => influencerIncluded.add(i.id));
  wireInfluencerControls();
  buildPickers();
  applyTheme(initialTheme(), false);
  $('themeToggle').addEventListener('click', () => {
    try { localStorage.setItem('theme', dark ? 'light' : 'dark'); } catch (e) { /* mémoire indisponible : choix non mémorisé */ }
    applyTheme(!dark, true);
  });

  renderEverything();
}

/** @returns {Promise<Record<string, string>>} variantes sombres par identifiant de candidat (vide si indisponible) */
async function loadDarkColors() {
  try {
    const res = await fetch('config/couleurs_sombre.json', { cache: 'no-store' });
    if (!res.ok) return {};
    return (await res.json()).candidates || {};
  } catch (e) {
    return {};
  }
}

/** Thème du dernier choix, sinon celui du système. @returns {boolean} true si sombre */
function initialTheme() {
  try {
    const saved = localStorage.getItem('theme');
    if (saved === 'dark' || saved === 'light') return saved === 'dark';
  } catch (e) { /* pas de stockage : on suit le système */ }
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

/**
 * Applique le thème : classe sur <html>, couleurs des candidats et des axes des graphiques.
 * @param {boolean} isDark
 * @param {boolean} redraw redessine la page (sauf à l'initialisation, où renderEverything suit)
 */
function applyTheme(isDark, redraw) {
  dark = isDark;
  document.documentElement.classList.toggle('dark', isDark);
  GRID = isDark ? '#334155' : '#EEF0F3';
  INK = isDark ? '#E2E8F0' : '#334155';
  MUTED = isDark ? '#94A3B8' : '#64748B';
  [...(data.candidates || []), ...campaign().former_candidates].forEach(c => { c.color = isDark && darkColor[c.id] ? darkColor[c.id] : lightColor[c.id]; });
  document.querySelectorAll('[data-theme-icon]').forEach(el => {
    const icon = /** @type {HTMLElement} */ (el);
    icon.classList.toggle('hidden', icon.dataset.themeIcon === (isDark ? 'sun' : 'moon'));
  });
  $('themeToggle').setAttribute('aria-checked', String(isDark));
  $('themeKnob').classList.toggle('translate-x-7', isDark);
  document.querySelectorAll('[data-theme-track]').forEach(el => {
    (/** @type {HTMLElement} */ (el)).classList.toggle('hidden', (/** @type {HTMLElement} */ (el)).dataset.themeTrack === (isDark ? 'moon' : 'sun'));
  });
  if (redraw && data.candidates) renderEverything();
}

/** Appelée par setLang (i18n.js) : redessine tout, textes compris. */
function onLanguageChange() {
  renderEverything();
}

function renderEverything() {
  applyStatic();
  renderHeader();
  renderMethodology();
  renderProjection();
  renderInfluencers();
  renderPartyPages();
  renderAll();
}

function renderHeader() {
  const src = data.sources || {};
  $('lastUpdated').textContent = t('header.updated', { date: dateTime(data.last_updated) });
  const okFeeds = (src.feeds || []).filter(f => f.ok).length;
  $('sourceSummary').textContent = t('header.summary', {
    polls: data.polls.length, feeds: okFeeds, total: (src.feeds || []).length,
    analysed: src.articles_analysed, articles: src.articles_total,
  });
}

/** Méthodologie : générée à partir des traductions, avec les paramètres du modèle. */

function renderMethodology() {
  const src = data.sources || {};
  const p = data.parameters || {};
  const link = `<a class="text-indigo-600 underline" href="${esc(safeUrl(src.polls))}" target="_blank" rel="noopener noreferrer">${t('method.source')}</a>`;
  const paragraphs = ['method.polls', 'method.media', 'method.projection', 'method.followers', 'method.candidates',
    'method.youtube', 'method.limits', 'method.emblem'];
  const params = {
    sourceLink: link,
  };
  $('methodologyBody').innerHTML = paragraphs.map(k => `<p>${t(k, params)}</p>`).join('');
}

/** Tri par colonne des tableaux : clé et sens, par identifiant de tableau. */
/** @type {Record<string, { key: string, dir: 'asc' | 'desc' }>} */
const tableSort = {};
/** Fonction qui redessine un tableau triable (appelée au clic sur un en-tête). */
/** @type {Record<string, () => void>} */
const tableRedraw = {};

/**
 * @typedef {{ key: string, label: string, right?: boolean }} TableColumn
 * @typedef {{ sort: Record<string, number | string | null>, cells: string[] }} TableRow
 */

/**
 * Tableau dont un clic sur un en-tête trie les lignes : décroissant d'abord, puis croissant.
 * Les valeurs vides restent en bas.
 * @param {string} id
 * @param {TableColumn[]} columns
 * @param {TableRow[]} rows
 * @param {{ empty: string, defaultKey: string, redraw: () => void }} opts
 */
function renderTable(id, columns, rows, opts) {
  tableRedraw[id] = opts.redraw;
  const sort = tableSort[id] || { key: opts.defaultKey, dir: 'desc' };
  const sorted = [...rows].sort((a, b) => {
    const x = a.sort[sort.key];
    const y = b.sort[sort.key];
    if (x == null || y == null) return x == null ? (y == null ? 0 : 1) : -1;
    const c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'fr');
    return sort.dir === 'asc' ? c : -c;
  });
  const head = columns.map(c => {
    const arrow = c.key === sort.key ? (sort.dir === 'asc' ? ' ▲' : ' ▼') : '';
    return `<th class="px-2 py-1 whitespace-nowrap ${c.right ? 'text-right' : 'text-left'}"><button type="button" data-sort-table="${esc(id)}" data-sort-key="${esc(c.key)}" class="text-[10px] font-bold uppercase tracking-wider text-slate-500 hover:text-slate-900">${esc(c.label)}${arrow}</button></th>`;
  }).join('');
  const body = sorted.map(r => `<tr class="border-b border-slate-100">${r.cells.join('')}</tr>`).join('');
  $(id).innerHTML = `<thead><tr class="border-b border-slate-200">${head}</tr></thead>
    <tbody>${body || `<tr><td class="py-2 text-slate-400" colspan="${columns.length}">${esc(opts.empty)}</td></tr>`}</tbody>`;
}

/** Pages officielles des partis : abonnés par réseau et total. */
function renderPartyPages() {
  const nets = /** @type {string[]} */ (['facebook', 'instagram', 'tiktok', 'youtube']);
  /** @type {Record<string, string>} */
  const labels = { facebook: 'Facebook', instagram: 'Instagram', tiktok: 'TikTok', youtube: 'YouTube' };
  const rows = (data.party_pages || []).map(p => ({
    sort: { name: p.name, facebook: p.platforms.facebook ?? null, instagram: p.platforms.instagram ?? null,
            tiktok: p.platforms.tiktok ?? null, youtube: p.platforms.youtube ?? null, total: p.total },
    cells: [`<td class="px-2 py-1 font-semibold whitespace-nowrap">${esc(p.name)}</td>`,
            ...nets.map(n => `<td class="px-2 py-1 text-right">${p.platforms[n] == null ? '—' : compact(p.platforms[n])}</td>`),
            `<td class="px-2 py-1 text-right font-bold">${compact(p.total)}</td>`],
  }));
  renderTable('partyPagesTable', [
    { key: 'name', label: t('pages.party') },
    ...nets.map(n => ({ key: n, label: labels[n], right: true })),
    { key: 'total', label: t('pages.total'), right: true },
  ], rows, { empty: t('pages.none'), defaultKey: 'total', redraw: renderPartyPages });
}

/** Tri et sélection des personnalités influentes (logique dans sort.js). */
/** @type {{ key: string, dir: 'asc' | 'desc' }} */
let influencerSort = { key: 'name', dir: 'asc' };
/** @type {Set<string>} identifiants des personnalités cochées */
const influencerIncluded = new Set();
/** Colonnes triables : clé de tri, et sens initial au premier clic. */
/** @type {Record<string, 'asc' | 'desc'>} */
const SORTABLE = {
  name: 'asc', party: 'asc', status: 'asc',
  followers: 'desc', facebook: 'desc', instagram: 'desc', tiktok: 'desc', x: 'desc',
  views: 'desc', subs: 'desc', gain: 'desc',
};

/** Réseaux affichés en colonnes dans le tableau des personnalités. */
const INF_NETS = [['facebook', 'Facebook'], ['instagram', 'Instagram'], ['tiktok', 'TikTok'], ['x', 'X']];

/** @param {Influencer} i */
const partyLabel = (i) => partyById[i.party] ? partyById[i.party].name : i.party;
/** Chef de l'État en fonction : affiché en tête, à part, hors des totaux de parti. */
/** @param {Influencer} i */
const isSittingPresident = (i) => i.statut === 'president_en_exercice';
/** @param {string} statut */
const statusText = (statut) => t('status.' + statut);

/** Personnalités triées selon la colonne et le sens choisis. */
function sortedInfluencers() {
  const sorted = [...(data.influencers || [])].sort((x, y) =>
    compareInfluencers(x, y, influencerSort, LOCALES[lang], partyLabel, statusText));
  // Le président en exercice reste en tête, hors du classement
  return [...sorted.filter(isSittingPresident), ...sorted.filter(i => !isSittingPresident(i))];
}

/** Flèche indiquant la colonne triée et son sens. */
/** @param {string} key */
const arrow = (key) => influencerSort.key !== key ? '' : (influencerSort.dir === 'asc' ? ' ▲' : ' ▼');

/** Intitulé de colonne cliquable pour trier. */
/** @param {string} key @param {string} label @param {string} [align] */
const sortTh = (key, label, align = 'text-left') =>
  `<th data-sort="${key}" class="px-2 py-1 ${align} cursor-pointer select-none whitespace-nowrap hover:text-slate-900 ${influencerSort.key === key ? 'text-indigo-700' : ''}">${label}${arrow(key)}</th>`;

/** Personnalités influentes non candidates : tableau triable, abonnés, audience YouTube et total par parti. */
function renderInfluencers() {
  const rows = sortedInfluencers();
  $('infCount').textContent = `(${rows.length})`;
  $('influencersTable').innerHTML = `<thead><tr class="text-[10px] uppercase tracking-wider text-slate-500 border-b border-slate-200">
      <th class="px-2 py-1 text-left">${t('inf.th.include')}</th>
      ${sortTh('name', t('influencers.th.person'))}${sortTh('party', t('influencers.th.party'))}${sortTh('status', t('influencers.th.status'))}
      ${sortTh('followers', t('influencers.th.followers'), 'text-right')}${INF_NETS.map(([k, label]) => sortTh(k, label, 'text-right')).join('')}${sortTh('views', t('influencers.th.views'), 'text-right')}
      ${sortTh('subs', t('influencers.th.subs'), 'text-right')}${sortTh('gain', t('inf.th.gain'), 'text-right')}</tr></thead>
    <tbody>${rows.map(i => { const pres = isSittingPresident(i); return `<tr class="border-b ${pres ? 'border-slate-300 bg-amber-50/60' : 'border-slate-100'} ${pres || influencerIncluded.has(i.id) ? '' : 'opacity-40'}">
      <td class="px-2 py-1">${pres ? `<span class="text-slate-400" title="${esc(t('inf.presidentNote'))}">—</span>` : `<input type="checkbox" data-inf="${esc(i.id)}" class="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500" ${influencerIncluded.has(i.id) ? 'checked' : ''}>`}</td>
      <td class="px-2 py-1 font-semibold whitespace-nowrap">${esc(i.name)}</td>
      <td class="px-2 py-1 whitespace-nowrap">${esc(partyLabel(i))}</td>
      <td class="px-2 py-1" title="${esc(i.note)}">${pres ? `<span class="inline-block px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 font-bold text-[10px] whitespace-nowrap">${esc(statusText(i.statut))}</span>` : esc(statusText(i.statut))}</td>
      <td class="px-2 py-1 text-right">${compact(i.followers)}</td>
      ${INF_NETS.map(([k]) => `<td class="px-2 py-1 text-right">${i.platforms && i.platforms[k] != null ? compact(i.platforms[k]) : '—'}</td>`).join('')}
      <td class="px-2 py-1 text-right">${compact(i.youtube_views)}</td>
      <td class="px-2 py-1 text-right">${compact(i.youtube_subscribers)}</td>
      <td class="px-2 py-1 text-right ${i.youtube_subs_gain_7d != null && i.youtube_subs_gain_7d < 0 ? 'text-[#c62f2e]' : 'text-[#1d5fb0]'}">${i.youtube_subs_gain_7d == null ? '—' : signed(i.youtube_subs_gain_7d, 0)}</td></tr>`; }).join('')}</tbody>`;
  $('infPresidentNote').textContent = rows.some(isSittingPresident) ? t('inf.presidentNote') : '';

  // Données manquantes, par critère
  const missing = (/** @type {(i: Influencer) => boolean} */ f) => (data.influencers || []).filter(f).length;
  $('infMissing').textContent = t('inf.missing', {
    followers: missing(i => i.followers == null), views: missing(i => i.youtube_views == null),
  });

  // Total cumulé par parti, uniquement pour les personnalités cochées
  /** @type {Record<string, { count: number, followers: number | null, views: number | null, subs: number | null }>} */
  const byParty = {};
  (data.influencers || []).filter(i => influencerIncluded.has(i.id)).forEach(i => {
    const g = byParty[partyLabel(i)] || (byParty[partyLabel(i)] = { count: 0, followers: null, views: null, subs: null });
    g.count += 1;
    if (i.followers != null) g.followers = (g.followers || 0) + i.followers;
    if (i.youtube_views != null) g.views = (g.views || 0) + i.youtube_views;
    if (i.youtube_subscribers != null) g.subs = (g.subs || 0) + i.youtube_subscribers;
  });
  const totals = Object.entries(byParty).sort((x, y) => (y[1].followers ?? -1) - (x[1].followers ?? -1));
  $('partyTotalsTable').innerHTML = `<thead><tr class="text-[10px] uppercase tracking-wider text-slate-500 border-b border-slate-200">
      <th class="px-2 py-1 text-left">${t('influencers.th.party')}</th><th class="px-2 py-1 text-right">${t('inf.th.count')}</th>
      <th class="px-2 py-1 text-right">${t('influencers.th.followers')}</th><th class="px-2 py-1 text-right">${t('influencers.th.views')}</th><th class="px-2 py-1 text-right">${t('influencers.th.subs')}</th></tr></thead>
    <tbody>${totals.map(([party, g]) => `<tr class="border-b border-slate-100">
      <td class="px-2 py-1 font-semibold whitespace-nowrap">${esc(party)}</td><td class="px-2 py-1 text-right">${g.count}</td>
      <td class="px-2 py-1 text-right font-bold">${compact(g.followers)}</td><td class="px-2 py-1 text-right">${compact(g.views)}</td>
      <td class="px-2 py-1 text-right">${compact(g.subs)}</td></tr>`).join('') || `<tr><td class="py-2 text-slate-400" colspan="5">${t('followers.noneChecked')}</td></tr>`}</tbody>`;
}

/** Écouteurs : clic sur un intitulé de colonne (tri), case à cocher (sélection). Installés une fois. */
function wireInfluencerControls() {
  $('influencersTable').addEventListener('click', (ev) => {
    const th = /** @type {HTMLElement} */ (ev.target).closest('th[data-sort]');
    if (!th) return;
    const key = /** @type {HTMLElement} */ (th).dataset.sort || 'name';
    /** @type {'asc' | 'desc'} */
    const first = SORTABLE[key] || 'asc';
    influencerSort = influencerSort.key === key
      ? { key, dir: influencerSort.dir === 'asc' ? 'desc' : 'asc' }
      : { key, dir: first };
    renderInfluencers();
  });
  $('influencersTable').addEventListener('change', (ev) => {
    const t = /** @type {HTMLInputElement} */ (ev.target);
    if (!t.dataset.inf) return;
    if (t.checked) influencerIncluded.add(t.dataset.inf); else influencerIncluded.delete(t.dataset.inf);
    renderInfluencers();
    renderPlatformCharts();
  });
}

/** @param {string} chart @returns {Set<string>} */
function picked(chart) {
  return chartSel[chart] || new Set();
}

/**
 * @param {string} chart
 * @param {string} key
 * @param {string} label
 * @param {string} color
 * @param {string} badge
 */
function checkbox(chart, key, label, color, badge) {
  const on = picked(chart).has(key) ? 'checked' : '';
  return `<label class="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer hover:text-slate-900">
    <input type="checkbox" data-chart="${esc(chart)}" data-key="${esc(key)}" class="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500" ${on}>
    <span class="inline-block w-2.5 h-2.5 rounded-full" style="background:${esc(color)}" aria-hidden="true"></span>
    <span>${esc(label)}</span><span class="text-[10px] text-slate-400">${esc(badge)}</span></label>`;
}

/**
 * Sélecteur propre à un graphique : une case par entité, et trois raccourcis.
 * @param {string} chart
 * @param {{ key: string, label: string, color: string, badge: string }[]} options
 * @param {(key: string) => boolean} isMain entités cochées par défaut
 */
function chartPicker(chart, options, isMain) {
  chartOpts[chart] = { options, isMain };
  if (!chartSel[chart]) chartSel[chart] = new Set(options.filter(o => isMain(o.key)).map(o => o.key));
  // Liste repliée par défaut : le graphique garde toute la place ; les raccourcis restent visibles.
  return `<div class="space-y-2">
    <div class="flex flex-wrap items-center gap-2 text-[11px]">
      <details data-picker="${esc(chart)}" class="group/pick w-full order-last">
        <summary class="cursor-pointer select-none inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 font-bold text-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-600">
          <span class="transition group-open/pick:rotate-90" aria-hidden="true">▸</span>
          <span data-i18n="picker.choose">Choisir les personnes affichées</span>
          <span class="text-slate-500 font-semibold" data-picker-count="${esc(chart)}">${chartSel[chart].size}/${options.length}</span>
        </summary>
        <div class="flex flex-wrap gap-x-4 gap-y-2 pt-2">${options.map(o => checkbox(chart, o.key, o.label, o.color, o.badge)).join('')}</div>
      </details>
      <button type="button" data-chart="${esc(chart)}" data-chart-preset="main" class="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 font-bold text-slate-700" data-i18n="picker.main">Principaux</button>
      <button type="button" data-chart="${esc(chart)}" data-chart-preset="all" class="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 font-bold text-slate-700" data-i18n="picker.all">Tout</button>
      <button type="button" data-chart="${esc(chart)}" data-chart-preset="none" class="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 font-bold text-slate-700" data-i18n="picker.none">Aucun</button>
    </div>
  </div>`;
}

/** Met à jour le compteur « cochées / proposées » affiché sur le bouton de la liste repliée. */
function updatePickerCount(/** @type {string} */ chart) {
  const el = document.querySelector(`[data-picker-count="${chart}"]`);
  if (el && chartOpts[chart]) el.textContent = `${chartSel[chart].size}/${chartOpts[chart].options.length}`;
}

/** @returns {{ key: string, label: string, color: string, badge: string }[]} */
function candidateOptions() {
  return data.candidates.map(c => ({ key: `cand:${c.id}`, label: c.name, color: c.color, badge: withdrawalOf(c.id) ? `${c.badge} ✕` : c.badge }));
}

/** @returns {{ key: string, label: string, color: string, badge: string }[]} */
function partyOptions() {
  return (data.parties || []).map(p => ({ key: `party:${p.id}`, label: p.name, color: p.color, badge: p.badge }));
}

/**
 * @param {string[]} groups
 * @returns {{ key: string, label: string, color: string, badge: string }[]}
 */
function mediaOptions(groups) {
  return ((data.youtube && data.youtube.media) || []).filter(m => groups.includes(m.group || ''))
    .map(m => ({ key: `media:${m.id}`, label: m.name, color: m.color || '#64748B', badge: 'YT' }));
}

/** @returns {{ key: string, label: string, color: string, badge: string }[]} */
function influencerOptions() {
  return (data.influencers || []).map(i => {
    const party = partyById[i.party];
    return { key: `inf:${i.id}`, label: i.name, color: party ? party.color : '#64748B', badge: party ? party.badge : '' };
  });
}

/** Un sélecteur par graphique. Les entités sont cochées par défaut selon le graphique. */
function buildPickers() {
  const mainCandidate = (/** @type {string} */ key) => key.startsWith('cand:') && !!(candById[key.slice(5)] && candById[key.slice(5)].main);
  const everything = () => true;
  const candidates = candidateOptions();
  const parties = partyOptions();
  const mount = (/** @type {string} */ chart, /** @type {{ key: string, label: string, color: string, badge: string }[]} */ options, /** @type {(key: string) => boolean} */ isMain) => {
    $(`pick-${chart}`).innerHTML = chartPicker(chart, options, isMain);
  };
  const former = campaign().former_candidates.map(c => ({ key: `cand:${c.id}`, label: c.name, color: c.color, badge: `${c.badge} ✕` }));
  // Les candidats retirés sont cochés d'office ici : leur courbe s'arrête au retrait
  mount('pollChart', [...candidates, ...former], key => mainCandidate(key) || !!withdrawalOf(key.slice(5)));
  mount('followersCandChart', candidates, mainCandidate);
  mount('followersPartyChart', parties, everything);
  mount('ytCandChart', candidates, mainCandidate);
  mount('radioMonthChart', candidates, mainCandidate);
  mount('ytMediaTvChart', mediaOptions(['tv', 'radio']), everything);
  mount('ytMediaPresseChart', mediaOptions(['presse']), everything);

  // Abonnés par réseau : un sélecteur sous le titre de chaque réseau
  const f = data.followers;
  const platforms = (f && f.platforms) || [];
  $('platformCharts').innerHTML = platforms.map(p => `<div class="space-y-2">
      <h4 id="plat_title_${esc(p)}" class="text-xs font-bold text-slate-700"></h4>
      <div id="pick-plat_${esc(p)}"></div>
      <div class="relative h-[340px] w-full"><canvas id="plat_${esc(p)}" role="img" aria-label="${esc(p)}"></canvas></div>
    </div>`).join('');
  platforms.forEach(p => {
    // Seules les personnes ayant au moins un relevé sur ce réseau sont proposées
    const net = (f.by_platform && f.by_platform[p]) || { candidates: [], influencers: [] };
    const hasData = (/** @type {{ followers: (number | null)[] }} */ s) => s.followers.some(v => v != null);
    const withData = new Set([
      ...net.candidates.filter(hasData).map(s => `cand:${s.id}`),
      ...net.influencers.filter(hasData).map(s => `inf:${s.id}`),
    ]);
    const options = [...candidates, ...influencerOptions()].filter(o => withData.has(o.key));
    mount(`plat_${p}`, options, key => mainCandidate(key) || (key.startsWith('inf:') && influencerIncluded.has(key.slice(4))));
  });

  wireChartControls();
}

/** Délégation unique : cases à cocher, raccourcis et boutons de bascule. */
function wireChartControls() {
  document.addEventListener('change', (ev) => {
    const el = ev.target;
    if (!(el instanceof HTMLInputElement) || !el.dataset.chart || !el.dataset.key) return;
    const set = chartSel[el.dataset.chart];
    if (el.checked) set.add(el.dataset.key); else set.delete(el.dataset.key);
    updatePickerCount(el.dataset.chart);
    renderAll();
  });
  document.addEventListener('click', (ev) => {
    const el = ev.target;
    if (!(el instanceof HTMLButtonElement) || !el.dataset.chartPreset || !el.dataset.chart) return;
    const chart = el.dataset.chart;
    const { options, isMain } = chartOpts[chart];
    const preset = el.dataset.chartPreset;
    const keys = preset === 'all' ? options.map(o => o.key)
      : preset === 'main' ? options.filter(o => isMain(o.key)).map(o => o.key) : [];
    chartSel[chart] = new Set(keys);
    document.querySelectorAll(`input[data-chart="${chart}"]`).forEach(i => {
      if (i instanceof HTMLInputElement) i.checked = chartSel[chart].has(i.dataset.key || '');
    });
    updatePickerCount(chart);
    renderAll();
  });
  document.addEventListener('click', (ev) => {
    const el = ev.target;
    if (!(el instanceof HTMLElement) || !el.dataset.matrix) return;
    matrixSort[el.dataset.matrix] = { axis: /** @type {'rows' | 'cols' | 'alpha' | 'coltotal'} */ (el.dataset.axis), key: el.dataset.key || '', dir: /** @type {'asc' | 'desc'} */ (el.dataset.dir) };
    if (tableRedraw[el.dataset.matrix]) tableRedraw[el.dataset.matrix]();
  });
  document.addEventListener('click', (ev) => {
    const el = ev.target;
    if (!(el instanceof HTMLElement) || !el.dataset.sortTable) return;
    const id = el.dataset.sortTable;
    const key = el.dataset.sortKey || '';
    const prev = tableSort[id];
    const dir = prev && prev.key === key && prev.dir === 'desc' ? 'asc' : 'desc';
    tableSort[id] = { key, dir };
    if (tableRedraw[id]) tableRedraw[id]();
  });
  document.querySelectorAll('[data-toggle]').forEach(btn => {
    btn.addEventListener('click', (ev) => {
      const el = /** @type {HTMLButtonElement} */ (ev.currentTarget);
      const [group, value] = (el.dataset.toggle || '').split(':');
      if (group === 'followers') followersMode = /** @type {'total' | 'week' | 'month'} */ (value);
      if (group === 'youtube') youtubeMode = /** @type {'total' | 'change'} */ (value);
      document.querySelectorAll(`[data-toggle^="${group}:"]`).forEach(b => {
        const on = /** @type {HTMLButtonElement} */ (b).dataset.toggle === el.dataset.toggle;
        b.classList.toggle('bg-indigo-600', on);
        b.classList.toggle('text-white', on);
        b.classList.toggle('bg-slate-100', !on);
        b.classList.toggle('text-slate-700', !on);
      });
      renderAll();
    });
  });
}

function renderAll() {
  renderPlatformCharts();
  renderPollChart();
  renderRadioMonthChart();
  renderFollowers();
  renderYouTube();
  renderRadioFrance();
}

/** Un graphique d'abonnés par réseau, avec ses propres candidats et personnalités cochés. */
function renderPlatformCharts() {
  const f = data.followers;
  Object.keys(charts).filter(k => k.startsWith('plat_')).forEach(k => { charts[k].destroy(); delete charts[k]; });
  if (!f || f.dates.length === 0) return;
  const change = followersMode !== 'total';
  f.platforms.forEach(p => {
    const chart = `plat_${p}`;
    $(`plat_title_${p}`).textContent = t('followers.platform', { name: p });
    const net = (f.by_platform && f.by_platform[p]) || { candidates: [], influencers: [] };
    /** @type {any[]} */
    const sets = [];
    net.candidates.filter(s => picked(chart).has(`cand:${s.id}`)).forEach(s => {
      const values = change ? gainOf(s) : s.followers;
      if (values.every(v => v == null)) return;
      sets.push({ label: candById[s.id].name, data: values, borderColor: candById[s.id].color, backgroundColor: candById[s.id].color,
                  borderWidth: 2.5, pointRadius: f.dates.length < 10 ? 4 : 0, pointHoverRadius: 5, tension: 0.2, spanGaps: true });
      pushDeclaration(sets, candById[s.id], f.dates, values);
    });
    net.influencers.filter(s => picked(chart).has(`inf:${s.id}`)).forEach(s => {
      const values = change ? gainOf(s) : s.followers;
      if (values.every(v => v == null)) return;
      const inf = (data.influencers || []).find(i => i.id === s.id);
      const party = inf && partyById[inf.party];
      const color = party ? party.color : '#64748B';
      sets.push({ label: inf ? inf.name : s.id, data: values, borderColor: color, backgroundColor: color,
                  borderWidth: 2, pointRadius: f.dates.length < 10 ? 4 : 0, pointHoverRadius: 5, tension: 0.2, spanGaps: true });
    });
    const labelFmt = change ? (/** @type {number} */ v) => `${v > 0 ? '+' : ''}${compact(v)}` : compact;
    charts[chart] = newChart(canvas(chart), { type: 'line', data: { labels: f.dates, datasets: sets },
      options: lineOptions('', { legend: true, tickFormat: labelFmt,
        tooltipLabel: (/** @type {any} */ item) => ` ${item.dataset.label} : ${change ? signed(item.parsed.y, 0) : fmt(item.parsed.y, 0)}` }) });
  });
}

/** Vues YouTube des candidats et des médias cochés. */
function renderYouTube() {
  const yt = data.youtube;
  const hasData = !!yt && yt.dates.length > 0 && (yt.candidates.length + yt.media.length) > 0;
  const change = youtubeMode === 'change';
  $('youtubeNote').textContent = hasData
    ? t('youtube.note', { date: shortDate(yt.dates[0]) })
    : t('youtube.none');
  const labelFmt = change ? (/** @type {number} */ v) => `${v > 0 ? '+' : ''}${compact(v)}` : compact;
  const tooltip = (/** @type {any} */ item) => ` ${item.dataset.label} : ${change ? signed(item.parsed.y, 0) : fmt(item.parsed.y, 0)}`;

  /**
   * @param {YouTubeSeries[]} series
   * @param {string} prefix
   * @param {string} chart
   */
  const sets = (series, prefix, chart) => hasData ? series.filter(s => picked(chart).has(prefix + s.id)).flatMap(s => {
    const color = s.color || (candById[s.id] && candById[s.id].color) || '#64748B';
    const values = change ? s.change : s.views;
    /** @type {any[]} */
    const out = [{ label: s.name, data: values, borderColor: color, backgroundColor: color,
                   borderWidth: 2.5, pointRadius: yt.dates.length < 10 ? 4 : 0, pointHoverRadius: 5, tension: 0.2, spanGaps: true }];
    if (prefix === 'cand:') pushDeclaration(out, candById[s.id], yt.dates, values);
    return out;
  }) : [];

  if (charts.ytCand) charts.ytCand.destroy();
  charts.ytCand = newChart(canvas('ytCandChart'), { type: 'line',
    data: { labels: hasData ? yt.dates : [], datasets: sets(yt.candidates, 'cand:', 'ytCandChart') },
    options: lineOptions('', { legend: true, tickFormat: labelFmt, tooltipLabel: tooltip }) });
  // Médias : deux graphiques, télévisions et radios (10 couleurs au plus), presse
  const mediaOf = (/** @type {string} */ group) => yt.media.filter(s => s.group === group);
  const tvRadio = [...mediaOf('tv'), ...mediaOf('radio')];
  if (charts.ytMediaTv) charts.ytMediaTv.destroy();
  charts.ytMediaTv = newChart(canvas('ytMediaTvChart'), { type: 'line',
    data: { labels: hasData ? yt.dates : [], datasets: sets(tvRadio, 'media:', 'ytMediaTvChart') },
    options: lineOptions('', { legend: true, tickFormat: labelFmt, tooltipLabel: tooltip }) });
  if (charts.ytMediaPresse) charts.ytMediaPresse.destroy();
  charts.ytMediaPresse = newChart(canvas('ytMediaPresseChart'), { type: 'line',
    data: { labels: hasData ? yt.dates : [], datasets: sets(mediaOf('presse'), 'media:', 'ytMediaPresseChart') },
    options: lineOptions('', { legend: true, tickFormat: labelFmt, tooltipLabel: tooltip }) });

  renderYouTubeTable('youtubeCandTable', hasData ? yt.candidates : [], 'cand:', ['ytCandChart']);
  renderYouTubeTable('youtubeMediaTable', hasData ? yt.media : [], 'media:', ['ytMediaTvChart', 'ytMediaPresseChart']);
}

/**
 * Vues, gain et abonnés des chaînes cochées dans les graphiques donnés.
 * @param {string} id
 * @param {YouTubeSeries[]} series
 * @param {string} prefix
 * @param {string[]} charts
 */
function renderYouTubeTable(id, series, prefix, charts) {
  const rows = series.filter(s => s.latest && charts.some(c => picked(c).has(prefix + s.id))).map(s => {
    const color = s.color || (candById[s.id] && candById[s.id].color) || '#64748B';
    const latest = /** @type {NonNullable<YouTubeSeries['latest']>} */ (s.latest);
    const delta = s.change[s.change.length - 1];
    return {
      sort: { name: s.name, views: latest.views, change: delta ?? null, subs: latest.subscribers ?? null },
      cells: [`<td class="px-2 py-1 font-semibold whitespace-nowrap"><span class="inline-block w-2 h-2 rounded-full mr-1" style="background:${esc(color)}"></span>${esc(s.name)}</td>`,
              `<td class="px-2 py-1 text-right">${compact(latest.views)}</td>`,
              `<td class="px-2 py-1 text-right">${delta == null ? '—' : signed(delta, 0)}</td>`,
              `<td class="px-2 py-1 text-right">${latest.subscribers == null ? '—' : compact(latest.subscribers)}</td>`],
    };
  });
  renderTable(id, [
    { key: 'name', label: t('youtube.th.channel') },
    { key: 'views', label: t('youtube.th.views'), right: true },
    { key: 'change', label: t('youtube.th.change'), right: true },
    { key: 'subs', label: t('youtube.th.subs'), right: true },
  ], rows, { empty: t('youtube.noneChecked'), defaultKey: 'views', redraw: () => renderYouTube() });
}

function renderProjection() {
  $('mediaStatus').textContent = t('proj.noadj');

  $('projectionBody').innerHTML = data.projection.map(p => {
    const c = candById[p.id];
    const m = p.media;
    const ch = p.change_7d;
    const chCls = ch != null && ch > 0.2 ? 'text-[#1d5fb0]' : ch != null && ch < -0.2 ? 'text-[#c62f2e]' : 'text-slate-500';
    const lowN = p.n_polls < 5
      ? ` <span class="block text-[10px] text-amber-700">${t('proj.lowN', { n: p.n_polls })}</span>` : '';
    return `<tr class="border-b border-slate-100 hover:bg-slate-50">
      <td class="py-2 pr-3 font-semibold text-slate-900 whitespace-nowrap"><span class="inline-block w-2.5 h-2.5 rounded-full mr-1.5 align-middle" style="background:${c.color}" aria-hidden="true"></span>${esc(c.name)} <span class="text-[11px] font-medium text-slate-400">${esc(c.badge)}</span></td>
      <td class="py-2 px-3 text-right">${fmt(p.poll_avg)} %</td>
      <td class="py-2 px-3 text-right text-slate-500">${fmt(p.poll_lo)} – ${fmt(p.poll_hi)}${lowN}</td>
      <td class="py-2 px-3 text-right ${chCls}">${signed(ch)}</td>
      <td class="py-2 px-3 text-right">${m.articles_7d}</td>
      <td class="py-2 px-3 text-right">${m.articles_7d ? fmt(m.share_7d * 100, 0) + ' %' : '—'}</td>
      <td class="py-2 pl-3 text-right font-extrabold text-slate-900">${fmt(p.projected)} %</td>
    </tr>`;
  }).join('');
}

/**
 * Repère de déclaration de candidature sur la courbe d'un candidat : un triangle au premier point daté
 * du jour de l'annonce ou après. Rien si la date est inconnue ou hors de la période affichée.
 * @param {Candidate} c
 * @param {string[]} keys  clé de chaque point : date (AAAA-MM-JJ) ou mois (AAAA-MM)
 * @param {(number | null)[]} values  valeurs de la courbe du candidat
 */
function declarationMarker(c, keys, values) {
  if (!c.declaration || !keys.length) return null;
  const target = c.declaration.slice(0, keys[0].length);
  const i = keys.findIndex(k => k >= target);
  if (i < 0 || keys[0] > target) return null;
  let v = values[i];
  for (let d = 1; v == null && d < values.length; d++) v = values[i + d] ?? values[i - d] ?? null;
  if (v == null) return null;
  return { label: '_decl', _decl: c, data: keys.map((_, j) => (j === i ? v : null)), showLine: false,
           pointStyle: 'triangle', pointRadius: 7, pointHoverRadius: 9, borderWidth: 2,
           borderColor: c.color, backgroundColor: '#FFFFFF' };
}

/**
 * Ajoute à une liste de séries le repère de déclaration d'un candidat, s'il y en a un.
 * @param {any[]} sets
 * @param {Candidate | undefined} c
 * @param {string[]} keys
 * @param {(number | null)[]} values
 */
function pushDeclaration(sets, c, keys, values) {
  const marker = c && declarationMarker(c, keys, values);
  if (marker) sets.push(marker);
}

/**
 * Repères de campagne sur le graphique des sondages : ✕ au dernier point d'un candidat retiré (et trait
 * pointillé vers le candidat qu'il rallie), ★ sur la courbe d'un candidat le jour d'un ralliement.
 * @param {any[]} datasets
 * @param {Candidate[]} cands  candidats affichés
 * @param {string[]} labels
 * @param {(id: string) => (number | null)[]} valuesOf
 */
function pushCampaignMarkers(datasets, cands, labels, valuesOf) {
  const shown = new Set(cands.map(c => c.id));
  const at = (/** @type {string} */ id, /** @type {string} */ day) => {
    const values = valuesOf(id);
    let i = -1;
    labels.forEach((d, j) => { if (d <= day && values[j] != null) i = j; });
    return i < 0 ? null : { i, v: /** @type {number} */ (values[i]) };
  };
  campaign().withdrawals.filter(w => shown.has(w.id)).forEach(w => {
    const c = candById[w.id];
    const p = at(w.id, w.date);
    if (!c || !p || w.date < labels[0] || !withdrawalOf(w.id)) return;  // retrait hors de la période affichée
    datasets.push({ label: '_retrait', _retrait: w, _at: p.i,
                    _text: `✕ ${lastName(c.name)} · ${shortDate(w.date)}${w.ralliement ? ` → ${lastName(nameOf(w.ralliement))}` : ''}`,
                    data: labels.map((_, j) => (j === p.i ? p.v : null)), showLine: false,
                    pointStyle: 'crossRot', pointRadius: 8, pointHoverRadius: 10, borderWidth: 3, borderColor: c.color, backgroundColor: c.color });
    const ally = w.ralliement && shown.has(w.ralliement) ? at(w.ralliement, w.date) : null;
    if (ally && ally.i === p.i) {
      datasets.push({ label: '_lien', data: [{ x: labels[p.i], y: p.v }, { x: labels[p.i], y: ally.v }], borderColor: c.color,
                      borderDash: [4, 4], borderWidth: 1.5, pointRadius: 0, pointHoverRadius: 0, fill: false });
    }
  });
  campaign().alliances.filter(a => shown.has(a.candidat)).forEach(a => {
    const c = candById[a.candidat];
    const p = at(a.candidat, a.date);
    if (!c || !p || labels[p.i] !== a.date) return;
    datasets.push({ label: '_alliance', _alliance: a, _at: p.i,
                    // Ralliement d'un candidat retiré : déjà écrit sur l'étiquette de son retrait
                    _text: withdrawalOf(a.soutien) && shown.has(a.soutien) ? '' : `★ ${lastName(a.soutien_nom)} · ${shortDate(a.date)} → ${lastName(c.name)}`,
                    data: labels.map((_, j) => (j === p.i ? p.v : null)), showLine: false,
                    pointStyle: 'star', pointRadius: 9, pointHoverRadius: 11, borderWidth: 2, borderColor: c.color, backgroundColor: '#FFFFFF' });
  });
}

const LABEL_ROW = 16;
/** Écrit au-dessus du graphique chaque retrait et ralliement (une ligne chacun), avec un trait vertical à sa date. */
const campaignLabels = {
  id: 'campaignLabels',
  afterDatasetsDraw(/** @type {any} */ chart) {
    const { ctx, chartArea: area, scales } = chart;
    const marks = chart.data.datasets.filter((/** @type {any} */ ds) => ds._text);
    ctx.save();
    ctx.font = '600 11px sans-serif';
    ctx.textBaseline = 'middle';
    marks.forEach((/** @type {any} */ ds, /** @type {number} */ row) => {
      const x = scales.x.getPixelForValue(ds._at);
      const y = area.top - (marks.length - row) * LABEL_ROW + LABEL_ROW / 2 - 2;
      const width = ctx.measureText(ds._text).width;
      const left = Math.max(area.left, Math.min(x - width / 2, area.right - width));
      ctx.strokeStyle = hexA(MUTED, 0.45);
      ctx.setLineDash([2, 3]);
      ctx.beginPath(); ctx.moveTo(x, y + LABEL_ROW / 2); ctx.lineTo(x, area.bottom); ctx.stroke();
      ctx.fillStyle = INK;
      ctx.fillText(ds._text, left, y);
    });
    ctx.restore();
  },
};

/** Liste datée des retraits et ralliements, sous le graphique des sondages. */
function renderCampaignList() {
  const items = [
    ...campaign().withdrawals.map(w => ({ date: w.date, html: `<span class="font-bold">✕</span> ${esc(t('campaign.withdrawal', { name: nameOf(w.id) }))}${w.ralliement ? ' — ' + esc(t('campaign.rallies', { to: nameOf(w.ralliement) })) : ''}` })),
    ...campaign().alliances.map(a => ({ date: a.date, html: `<span class="font-bold">★</span> ${esc(allianceText(a))}${a.source.startsWith('http') ? ` <a class="text-indigo-600 hover:underline" href="${esc(a.source)}" target="_blank" rel="noopener">${esc(t('campaign.source'))}</a>` : ''}` })),
  ].sort((x, y) => y.date.localeCompare(x.date));
  const el = $('pollCampaign');
  if (!el) return;
  el.innerHTML = items.length ? `<h3 class="text-xs font-bold text-slate-700">${esc(t('campaign.title'))}</h3>
    <ul class="mt-1 space-y-0.5 text-[11px] text-slate-600">${items.map(i => `<li><span class="text-slate-400">${esc(shortDate(i.date))}</span> · ${i.html}</li>`).join('')}</ul>` : '';
}

/** @param {Alliance} a */
const allianceText = (a) => t(a.accord ? 'campaign.allianceAccord' : 'campaign.alliance', { who: a.soutien_nom, to: nameOf(a.candidat), accord: a.accord || '' });

function renderPollChart() {
  const cands = [...data.candidates, ...campaign().former_candidates].filter(c => picked('pollChart').has(`cand:${c.id}`));
  const single = cands.length === 1;
  const hist = data.history;
  const labels = hist.map(h => h.date);
  const indexByDate = new Map(labels.map((d, i) => [d, i]));

  /** @type {any[]} */
  const datasets = [];
  cands.forEach(c => {
    if (single) {
      // Intervalle à 95 % : bande entre lo et hi (lavis ~12 %)
      datasets.push({ label: '_hi', data: hist.map(h => h.polls[c.id]?.hi ?? null), borderWidth: 0, pointRadius: 0, fill: false });
      datasets.push({ label: '_lo', data: hist.map(h => h.polls[c.id]?.lo ?? null), borderWidth: 0, pointRadius: 0,
                      fill: '-1', backgroundColor: hexA(c.color, 0.12) });
    }
    datasets.push({
      label: c.name, data: hist.map(h => h.polls[c.id]?.mean ?? null),
      borderColor: c.color, backgroundColor: c.color, borderWidth: single ? 4 : 2.5, pointRadius: 0,
      pointHoverRadius: 5, tension: 0.25, spanGaps: true, borderDash: withdrawalOf(c.id) ? [6, 4] : [],
    });
    pushDeclaration(datasets, c, labels, hist.map(h => h.polls[c.id]?.mean ?? null));
    if (single) {
      // Sondages individuels, moyennés si plusieurs enquêtes tombent le même jour
      /** @type {Map<number, number[]>} */
      const byIndex = new Map();
      data.polls.forEach(p => {
        const i = indexByDate.get(p.end_date);
        const v = p.scores[c.wiki];
        if (i === undefined || v == null) return;
        byIndex.set(i, [...(byIndex.get(i) || []), v]);
      });
      datasets.push({
        label: t('poll.individual'), showLine: false,
        data: labels.map((_, i) => {
          const vs = byIndex.get(i);
          return vs ? vs.reduce((a, b) => a + b, 0) / vs.length : null;
        }),
        borderColor: c.color, backgroundColor: hexA(c.color, 0.45), pointRadius: 4, pointBorderColor: '#FFFFFF',
      });
    }
  });

  pushCampaignMarkers(datasets, cands, labels, id => hist.map(h => h.polls[id]?.mean ?? null));
  renderCampaignList();

  if (charts.poll) charts.poll.destroy();
  const options = lineOptions('%', { legend: true, tooltipLabel: (/** @type {any} */ item) => ` ${item.dataset.label} : ${fmt(item.parsed.y)} %` });
  options.layout = { padding: { top: datasets.filter(ds => ds._text).length * LABEL_ROW } };
  charts.poll = newChart(canvas('pollChart'), { type: 'line', data: { labels, datasets }, options, plugins: [campaignLabels] });
}

/** Émissions Radio France par mois et par candidat (candidat au moins un thème), sous la matrice. */
function renderRadioMonthChart() {
  const rf = data.medias_candidats || { rows: [] };
  const rows = rf.rows;
  const months = [...new Set(rf.rows.map(r => r.date.slice(0, 7)))].sort();
  /** @type {string[]} */
  const range = [];
  if (months.length) {
    let [y, m] = [Number(months[0].slice(0, 4)), Number(months[0].slice(5, 7))];
    const last = months[months.length - 1];
    while (`${y}-${String(m).padStart(2, '0')}` <= last) {
      range.push(`${y}-${String(m).padStart(2, '0')}`);
      [y, m] = m === 12 ? [y + 1, 1] : [y, m + 1];
    }
  }
  const labels = range.map(m => {
    const label = new Date(m + '-01T12:00:00').toLocaleDateString(LOCALES[lang], { month: 'short', year: 'numeric' });
    return label;
  });
  const cands = data.candidates.filter(c => picked('radioMonthChart').has(`cand:${c.id}`));
  /** @type {any[]} */
  const datasets = [];
  cands.forEach(c => {
    const values = range.map(m => rows.filter(r => r.candidate === c.id && r.date.startsWith(m)).length);
    datasets.push({
      label: c.name, data: values,
      borderColor: c.color, backgroundColor: c.color, borderWidth: 2.5, pointRadius: range.length < 10 ? 4 : 2,
      pointHoverRadius: 5, tension: 0.25,
    });
    pushDeclaration(datasets, c, range, values);
  });
  if (charts.radioMonthChart) charts.radioMonthChart.destroy();
  charts.radioMonthChart = newChart(canvas('radioMonthChart'), {
    type: 'line', data: { labels, datasets },
    options: lineOptions('', { legend: true, tooltipLabel: (/** @type {any} */ item) => ` ${item.dataset.label} : ${item.parsed.y} ${t('unit.article', { n: item.parsed.y })}` }),
  });
}

function renderFollowers() {
  const f = data.followers;
  const hasData = f && f.dates.length > 0;
  const change = followersMode !== 'total';
  const lastDate = hasData ? f.dates[f.dates.length - 1] : null;
  const ageDays = lastDate ? (Date.parse(data.today) - Date.parse(lastDate)) / 86400000 : 0;
  const stale = hasData && ageDays > 10 ? t('followers.stale') : '';
  const note = hasData
    ? t('followers.range', { from: shortDate(f.dates[0]), to: shortDate(lastDate || '') }) + stale
    : t('followers.none');
  $('followersNote').textContent = note;
  $('followersPartyNote').textContent = hasData ? t('followers.partyNote') : note;

  /** @type {any[]} */
  const candSets = [];
  if (hasData) {
    f.candidates.filter(s => picked('followersCandChart').has(`cand:${s.id}`)).forEach(s => {
      const values = change ? gainOf(s) : s.followers;
      if (values.every(v => v == null)) return;
      candSets.push({ label: candById[s.id].name, data: values, borderColor: candById[s.id].color,
                      backgroundColor: candById[s.id].color, borderWidth: 2.5, pointRadius: f.dates.length < 10 ? 4 : 0,
                      pointHoverRadius: 5, tension: 0.2, spanGaps: true });
      pushDeclaration(candSets, candById[s.id], f.dates, values);
    });
  }
  /** @type {any[]} */
  const partySets = [];
  if (hasData) {
    f.parties.filter(s => picked('followersPartyChart').has(`party:${s.id}`)).forEach(s => {
      const values = change ? gainOf(s) : s.followers;
      if (values.every(v => v == null)) return;
      partySets.push({ label: partyById[s.id].name, data: values, borderColor: partyById[s.id].color,
                       backgroundColor: partyById[s.id].color, borderWidth: 2.5, pointRadius: f.dates.length < 10 ? 4 : 0,
                       pointHoverRadius: 5, tension: 0.2, spanGaps: true });
    });
  }
  const labelFmt = change ? (/** @type {number} */ v) => `${v > 0 ? '+' : ''}${compact(v)}` : compact;
  const tooltip = (/** @type {any} */ item) => ` ${item.dataset.label} : ${change ? signed(item.parsed.y, 0) : fmt(item.parsed.y, 0)}`;
  if (charts.followersCand) charts.followersCand.destroy();
  charts.followersCand = newChart(canvas('followersCandChart'), { type: 'line', data: { labels: hasData ? f.dates : [], datasets: candSets },
    options: lineOptions('', { legend: true, tickFormat: labelFmt, tooltipLabel: tooltip }) });
  if (charts.followersParty) charts.followersParty.destroy();
  charts.followersParty = newChart(canvas('followersPartyChart'), { type: 'line', data: { labels: hasData ? f.dates : [], datasets: partySets },
    options: lineOptions('', { legend: true, tickFormat: labelFmt, tooltipLabel: tooltip }) });

  renderFollowersTable();
}

function renderFollowersTable() {
  const f = data.followers;
  if (!f || f.dates.length === 0) {
    $('followersTable').innerHTML = `<tbody><tr><td class="py-2 text-slate-400">${t('followers.empty')}</td></tr></tbody>`;
    return;
  }
  const platforms = f.platforms;
  const rows = f.candidates.filter(s => picked('followersCandChart').has(`cand:${s.id}`)).map(s => {
    const latest = s.followers[s.followers.length - 1];
    const delta = gainOf(s)[gainOf(s).length - 1];
    const color = candById[s.id].color;
    return {
      sort: { name: candById[s.id].name, ...Object.fromEntries(platforms.map(p => [p, s.latest_by_platform[p] ?? null])),
              total: latest ?? null, gain: delta ?? null },
      cells: [`<td class="px-2 py-1 font-semibold whitespace-nowrap"><span class="inline-block w-2 h-2 rounded-full mr-1" style="background:${color}"></span>${esc(candById[s.id].name)}</td>`,
              ...platforms.map(p => `<td class="px-2 py-1 text-right">${compact(s.latest_by_platform[p])}</td>`),
              `<td class="px-2 py-1 text-right font-bold">${compact(latest)}</td>`,
              `<td class="px-2 py-1 text-right ${delta != null && delta < 0 ? 'text-[#c62f2e]' : 'text-[#1d5fb0]'}">${delta == null ? '—' : signed(delta, 0)}</td>`],
    };
  });
  renderTable('followersTable', [
    { key: 'name', label: t('followers.th.candidate') },
    ...platforms.map(p => ({ key: p, label: p, right: true })),
    { key: 'total', label: t('followers.th.total'), right: true },
    { key: 'gain', label: t('followers.th.since'), right: true },
  ], rows, { empty: t('followers.noneChecked'), defaultKey: 'total', redraw: renderFollowersTable });
}


/** Mois choisi dans le sélecteur de Radio France ('' = tous les mois). */
let radioFranceMonth = '';

/**
 * Émissions de Radio France sur les candidats : matrice station × candidat (couleur selon le nombre
 * d'émissions où le candidat est au moins un thème), puis liste détaillée. Relevé manuel.
 */
function renderRadioFrance() {
  const rf = data.medias_candidats || { rows: [] };
  const monthLabel = (/** @type {string} */ d) => {
    const label = new Date(d + 'T12:00:00').toLocaleDateString(LOCALES[lang], { month: 'long', year: 'numeric' });
    return label.charAt(0).toUpperCase() + label.slice(1);
  };
  const months = [...new Set(rf.rows.map(r => r.date.slice(0, 7)))].sort().reverse();
  const select = /** @type {HTMLSelectElement} */ ($('radioFranceMonthSelect'));
  if (radioFranceMonth && !months.includes(radioFranceMonth)) radioFranceMonth = '';
  select.innerHTML = `<option value="">${esc(t('radiofr.allMonths'))}</option>` + months.map(m =>
    `<option value="${m}"${m === radioFranceMonth ? ' selected' : ''}>${esc(monthLabel(m + '-01'))}</option>`).join('');
  select.onchange = () => {
    radioFranceMonth = select.value;
    renderRadioFrance();
  };
  const shown = rf.rows.filter(r => !radioFranceMonth || r.date.startsWith(radioFranceMonth));
  const count = (/** @type {string} */ k) => shown.filter(r => r.subject === k).length;
  $('radioFranceNote').textContent = shown.length
    ? t('radiofr.note', { d: new Set(shown.map(r => `${r.station}|${r.date}|${r.key}`)).size, n: shown.length, yes: count('oui'), part: count('partiellement'), no: count('non') })
    : t('radiofr.none');

  // Matrice : une émission compte si le candidat est au moins un thème (sujet principal ou parmi d'autres)
  /** @type {Record<string, Record<string, number>>} */
  const matrix = {};
  shown.forEach(r => {
    matrix[r.station] = matrix[r.station] || {};
    matrix[r.station][r.candidate] = (matrix[r.station][r.candidate] || 0) + 1;
  });
  const surveyed = rf.surveyed || [...new Set(rf.rows.map(r => r.candidate))];
  const cands = data.candidates.filter(c => surveyed.includes(c.id));
  // Le total par candidat est la ligne de pied de renderMatrix, fixe et hors tri
  renderMatrix('radioFranceMatrix',
    Object.keys(matrix).map(st => ({ key: st, label: st })),
    cands.map(c => ({ key: c.id, head: candidateHead(c) })),
    (st, c) => (matrix[st] && matrix[st][c]) || 0,
    t('radiofr.none'), renderRadioFrance);
}

/**
 * Options communes des graphiques en lignes.
 * @param {string} unit
 * @param {{ legend: boolean, tickFormat?: (v: number) => string, tooltipLabel?: (item: any) => string, tooltipAfter?: (item: any) => string }} opts
 * @returns {any}
 */
function lineOptions(unit, { legend, tickFormat, tooltipLabel, tooltipAfter }) {
  const fmtTick = tickFormat || ((/** @type {number} */ v) => `${v}${unit}`);
  return {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: {
        display: legend,
        // La légende est dessinée dans le canevas : au-delà de LEGEND_MAX séries elle écrase la courbe.
        // Elle est alors masquée (voir newChart) ; le survol donne les noms.
        position: 'bottom',
        labels: { boxWidth: 12, boxHeight: 2, font: { size: 11, weight: '600' }, color: INK,
                  filter: (/** @type {any} */ item) => !String(item.text).startsWith('_') },
        onHover: (/** @type {any} */ _e, /** @type {any} */ item, /** @type {any} */ legend) => focusSeries(legend.chart, item.datasetIndex),
        onLeave: (/** @type {any} */ _e, /** @type {any} */ _item, /** @type {any} */ legend) => focusSeries(legend.chart, null),
      },
      tooltip: {
        backgroundColor: 'rgba(15, 23, 42, 0.78)', padding: 12, cornerRadius: 8, usePointStyle: true,
        filter: (/** @type {any} */ item) => !String(item.dataset.label).startsWith('_') && item.raw != null,
        itemSort: (/** @type {any} */ a, /** @type {any} */ b) => (b.parsed.y ?? 0) - (a.parsed.y ?? 0),
        callbacks: {
          label: tooltipLabel || ((/** @type {any} */ item) => ` ${item.dataset.label} : ${fmt(item.parsed.y)}${unit}`),
          afterBody: tooltipAfter ? (/** @type {any[]} */ items) => items.map(tooltipAfter) : undefined,
          afterTitle: (/** @type {any[]} */ items) => {
            const date = items[0]?.label;
            const ev = (data.events || []).filter(e => e.date === date).map(e => '📍 ' + e.title.slice(0, 90));
            const index = items[0]?.dataIndex;
            const decl = (items[0]?.chart?.data.datasets || [])
              .filter((/** @type {any} */ ds) => ds._decl && ds.data[index] != null)
              .map((/** @type {any} */ ds) => '▲ ' + t('decl.marker', { name: ds._decl.name, date: shortDate(ds._decl.declaration) }));
            const datasets = items[0]?.chart?.data.datasets || [];
            const retraits = datasets.filter((/** @type {any} */ ds) => ds._retrait && ds.data[index] != null)
              .map((/** @type {any} */ ds) => '✕ ' + t('campaign.withdrawal', { name: nameOf(ds._retrait.id) })
                + (ds._retrait.ralliement ? ' — ' + t('campaign.rallies', { to: nameOf(ds._retrait.ralliement) }) : ''));
            const alliances = datasets.filter((/** @type {any} */ ds) => ds._alliance && ds.data[index] != null)
              .map((/** @type {any} */ ds) => '★ ' + allianceText(ds._alliance));
            return [...ev, ...decl, ...retraits, ...alliances].join('\n');
          },
        },
      },
    },
    scales: {
      x: { grid: { display: false }, ticks: { color: MUTED, font: { size: 10 }, maxTicksLimit: 8 } },
      y: { grid: { color: GRID }, border: { display: false }, beginAtZero: true,
           ticks: { color: MUTED, font: { size: 10 }, callback: fmtTick } },
    },
  };
}

/**
 * Met en avant une série survolée dans la légende : les autres s'estompent (saturation réduite).
 * @param {any} chart
 * @param {number | null} index  null = toutes les séries à pleine intensité
 */
function focusSeries(chart, index) {
  chart.data.datasets.forEach((/** @type {any} */ ds, /** @type {number} */ i) => {
    if (!ds._base) {
      if (typeof ds.borderColor !== 'string' || !ds.borderColor.startsWith('#')) return;
      ds._base = ds.borderColor;
    }
    if (ds._decl) {
      const on = index === null || chart.data.datasets[index]?.label === ds._decl.name;
      ds.borderColor = on ? ds._base : hexA(ds._base, 0.2);
      return;
    }
    const on = index === null || i === index;
    ds.borderColor = on ? ds._base : hexA(ds._base, 0.2);
    ds.backgroundColor = on ? ds._base : hexA(ds._base, 0.2);
  });
  chart.update('none');
}

// Diverging bleu <-> rouge, milieu gris neutre
/** @param {number} t */

/** En-tête d'un candidat : prénom, nom, puis sigle du parti entre parenthèses. @param {Candidate} c */
function candidateHead(c) {
  const [first, ...rest] = c.name.split(' ');
  const party = `<span class="block text-[10px] font-normal text-slate-500">(${esc(c.badge)})</span>`;
  return rest.length
    ? `<span class="block">${esc(first)}</span><span class="block">${esc(rest.join(' '))}</span>${party}`
    : `<span class="block">${esc(first)}</span>${party}`;
}

/** Nom de média sans article initial (Le, La, Les, L'), pour le tri alphabétique. @param {string} label */
const articleFree = (label) => label.replace(/^(les|le|la|l['’])\s*/i, '');

/** Échelle de couleur des cases : du bleu clair (peu d'articles) au rouge foncé (le plus d'articles).
 * La racine carrée étale les couleurs chaudes sur davantage de valeurs.
 * @param {number} t entre 0 et 1 */
function heatColor(t) {
  const stops = [[220, 230, 245], [169, 184, 224], [199, 155, 209], [232, 120, 143], [210, 50, 63], [142, 27, 42]];
  const x = Math.sqrt(Math.min(1, Math.max(0, t))) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(x));
  const f = x - i;
  const [r, g, b] = stops[i].map((v, k) => Math.round(v + (stops[i + 1][k] - v) * f));
  return `rgb(${r}, ${g}, ${b})`;
}

/** Texte lisible sur la case : foncé sur les teintes claires, blanc sur le rouge foncé. @param {number} t */
const heatText = (/** @type {number} */ t) => Math.sqrt(Math.min(1, Math.max(0, t))) >= 0.8 ? '#FFFFFF' : '#0F172A';

/** Nombre d'articles de chaque média retenu qui citent chaque candidat (présence, sans tonalité). */
/** Tri des matrices : axe (« rows » = lignes triées par une colonne, « cols » = colonnes triées par une ligne). */
/** @type {Record<string, { axis: 'rows' | 'cols' | 'alpha' | 'coltotal', key: string, dir: 'asc' | 'desc' }>} */
const matrixSort = {};

/** Boutons de tri : ▲ croissant, ▼ décroissant (A→Z et Z→A pour l'ordre alphabétique). Bouton actif en couleur.
 * @param {string} id @param {'rows' | 'cols' | 'alpha' | 'coltotal'} axis @param {string} key */
function sortArrows(id, axis, key) {
  const st = matrixSort[id];
  const active = (/** @type {string} */ dir) => st && st.axis === axis && st.key === key && st.dir === dir;
  const button = (/** @type {string} */ dir, /** @type {string} */ glyph) =>
    `<button type="button" data-matrix="${esc(id)}" data-axis="${axis}" data-key="${esc(key)}" data-dir="${dir}" aria-label="${dir === 'asc' ? 'croissant' : 'décroissant'}" class="w-6 h-5 rounded border text-[11px] font-bold leading-none ${active(dir) ? 'bg-indigo-600 border-indigo-600 text-white' : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-100'}">${glyph}</button>`;
  const alpha = axis === 'alpha';
  return `<span class="inline-flex gap-0.5 ml-1 align-middle">${button('asc', alpha ? 'A' : '▲')}${button('desc', alpha ? 'Z' : '▼')}</span>`;
}

/**
 * Matrice lignes × colonnes, cellules colorées selon le nombre d'articles (bleu froid → rouge chaud).
 * @param {string} id
 * @param {{ key: string, label: string }[]} rows
 * @param {{ key: string, head: string }[]} cols head : html de l'en-tête (nom sur deux lignes, sigle)
 * @param {(rowKey: string, colKey: string) => number} value
 * @param {string} empty
 * @param {() => void} redraw
 */
function renderMatrix(id, rows, cols, value, empty, redraw) {
  tableRedraw[id] = redraw;
  const st = matrixSort[id] || { axis: 'rows', key: '', dir: 'desc' };
  const total = (/** @type {string} */ rk) => cols.reduce((x, c) => x + value(rk, c.key), 0);
  const sign = st.dir === 'asc' ? 1 : -1;
  const sortedRows = st.axis === 'alpha'
    ? [...rows].sort((x, y) => sign * articleFree(x.label).localeCompare(articleFree(y.label), 'fr'))
    : [...rows].sort((x, y) => {
      const vx = st.axis === 'rows' && st.key ? value(x.key, st.key) : total(x.key);
      const vy = st.axis === 'rows' && st.key ? value(y.key, st.key) : total(y.key);
      return sign * (vx - vy);
    });
  const colTotal = (/** @type {string} */ ck) => rows.reduce((x, r) => x + value(r.key, ck), 0);
  const sortedCols = st.axis === 'cols' && st.key
    ? [...cols].sort((x, y) => sign * (value(st.key, x.key) - value(st.key, y.key)))
    : st.axis === 'coltotal'
      ? [...cols].sort((x, y) => sign * (colTotal(x.key) - colTotal(y.key)))
      : cols;
  const max = Math.max(1, ...rows.flatMap(r => cols.map(c => value(r.key, c.key))));
  const cell = (/** @type {number} */ n) => n
    ? `<td class="px-2 py-1 text-right font-semibold" style="background:${heatColor(n / max)};color:${heatText(n / max)}">${n}</td>`
    : `<td class="px-2 py-1 text-right text-slate-300">—</td>`;
  $(id).innerHTML = `<thead><tr class="text-[10px] uppercase tracking-wider text-slate-500 border-b border-slate-200">
      <th class="px-2 py-1 text-left align-bottom whitespace-nowrap">${t(id === 'radioFranceMatrix' ? 'radiofr.th.media' : 'exposure.th.media')}${sortArrows(id, 'alpha', '')}</th>
      ${sortedCols.map(c => `<th class="px-2 py-1 text-right align-bottom leading-tight normal-case tracking-normal text-slate-700">${c.head}${sortArrows(id, 'rows', c.key)}</th>`).join('')}
      <th class="px-2 py-1 text-right align-bottom">${t('exposure.th.total')}${sortArrows(id, 'rows', '')}</th></tr></thead>
    <tbody>${sortedRows.map(r => `<tr class="border-b border-slate-100">
      <td class="px-2 py-1 font-semibold whitespace-nowrap">${esc(r.label)}${sortArrows(id, 'cols', r.key)}</td>
      ${sortedCols.map(c => cell(value(r.key, c.key))).join('')}
      <td class="px-2 py-1 text-right font-bold">${total(r.key)}</td></tr>`).join('') || `<tr><td class="py-2 text-slate-400">${esc(empty)}</td></tr>`}</tbody>
    <tfoot><tr class="border-t-2 border-slate-300 font-bold">
      <td class="px-2 py-1 text-left whitespace-nowrap">${t('exposure.th.total')}${sortArrows(id, 'coltotal', '')}</td>
      ${sortedCols.map(c => `<td class="px-2 py-1 text-right">${rows.reduce((x, r) => x + value(r.key, c.key), 0)}</td>`).join('')}
      <td class="px-2 py-1 text-right">${rows.reduce((x, r) => x + total(r.key), 0)}</td></tr></tfoot>`;
}

init();
