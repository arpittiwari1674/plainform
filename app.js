/* ============================================================================
   PLAINFORM. — Application Engine
   "The art of preserving intelligence."
   Modules:
     1. Configuration & Constants
     2. State Store (separated domains)
     3. Storage Layer (IndexedDB v1 + legacy migration + localStorage prefs)
     4. Notifications & Dialogs
     5. Clipboard Extraction (rich ChatGPT/KaTeX/MathJax/HTML -> Markdown)
     6. Source Normalizer & Parser (currency-safe, table-pipe-safe)
     7. Recursive LaTeX -> Unicode Plain Text Converter
     8. Math Renderer (LRU-cached MathJax SVG, single representation)
     9. Document Composer (textbook boxes, tables, figures, empty state)
    10. Preview Pipeline (generation-guarded, rAF commits, instant CSS updates)
    11. Export Engine (Vector CDP PDF + Paginated Client PDF + PNG/JPEG + Print)
    12. Notes Manager, Image Assets & Editor Actions
    13. UI Wiring, Resizable Splitter, Keyboard Shortcuts & Landing Motion
    14. Boot Sequence
   ============================================================================ */

(() => {
  'use strict';

  /* 1. CONFIGURATION & CONSTANTS
     ------------------------------------------------------------------------ */
  const CONFIG = {
    dbName: 'plainform_db',
    dbVersion: 3,
    maxFolderDepth: 3,
    prefKey: 'plainform.prefs.v2',
    legacyNotesKey: 'plainform.notes.v1',
    legacyPrefsKey: 'plainform.prefs.v1',
    mathCacheLimit: 600,
    maxImageBytes: 10 * 1024 * 1024,
    renderDebounceMs: 140,
    draftDebounceMs: 450,
    fontMin: 11,
    fontMax: 26,
    fontStep: 0.5,
    defaultSplitPct: 40,
    themes: ['classic', 'dark-classic', 'essential', 'sepia', 'graph', 'sage'],
    themeLabels: {
      'classic': 'Classic',
      'dark-classic': 'Dark Classic',
      'essential': 'Essential',
      'sepia': 'Sepia',
      'graph': 'Graph',
      'sage': 'Sage'
    },
    pageSizes: {
      A3: { mm: [297, 420], px: [1123, 1587] },
      A4: { mm: [210, 297], px: [794, 1123] },
      A5: { mm: [148, 210], px: [559, 794] },
      Letter: { mm: [215.9, 279.4], px: [816, 1056] },
      Legal: { mm: [215.9, 355.6], px: [816, 1344] }
    },
    allowedImageTypes: ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/svg+xml']
  };

  const SAMPLE_TITLE = 'Q4 Business Review — Northstar Coffee Co.';

  function buildSampleCharts(theme = 'classic') {
    const isDark = theme === 'dark-classic';
    const bg = isDark ? '#0B0B0D' : theme === 'essential' ? '#FFFFFF' : '#FBF8F1';
    const border = isDark ? '#3A3222' : theme === 'essential' ? '#E2E2E6' : '#E0D8C8';
    const fg = isDark ? '#E8E6E1' : '#18181B';
    const muted = isDark ? '#A8915F' : '#64646B';
    const grid = isDark ? '#262118' : '#E6E2D8';
    const primary = isDark ? '#C6A86B' : theme === 'essential' ? '#18181B' : '#8A6F3B';
    const secondary = isDark ? '#5C6F84' : theme === 'essential' ? '#71717A' : '#5E748A';
    const positive = isDark ? '#7FA88D' : '#4C7A5B';

    const toUrl = svg => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);

    // Chart 1: Quarterly Revenue vs. Target (Grouped Bar Chart)
    const revSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 680 265" width="680" height="265">
      <rect x="0.5" y="0.5" width="679" height="264" rx="4" fill="${bg}" stroke="${border}"/>
      <text x="24" y="30" font-family="Inter,Segoe UI,Arial,sans-serif" font-size="13" font-weight="600" fill="${fg}">Quarterly Revenue vs. Target ($K)</text>
      <text x="24" y="47" font-family="Inter,Segoe UI,Arial,sans-serif" font-size="10.5" fill="${muted}">FY 2026 consolidated performance across retail, wholesale &amp; online subscriptions</text>
      <rect x="498" y="21" width="10" height="10" rx="2" fill="${primary}"/>
      <text x="513" y="30" font-family="Inter,Segoe UI,Arial,sans-serif" font-size="10.5" fill="${muted}">Actual</text>
      <rect x="564" y="21" width="10" height="10" rx="2" fill="${secondary}"/>
      <text x="579" y="30" font-family="Inter,Segoe UI,Arial,sans-serif" font-size="10.5" fill="${muted}">Target</text>
      <line x1="60" y1="210" x2="646" y2="210" stroke="${grid}" stroke-width="1"/>
      <line x1="60" y1="170" x2="646" y2="170" stroke="${grid}" stroke-width="1" stroke-dasharray="3 3"/>
      <line x1="60" y1="130" x2="646" y2="130" stroke="${grid}" stroke-width="1" stroke-dasharray="3 3"/>
      <line x1="60" y1="90" x2="646" y2="90" stroke="${grid}" stroke-width="1" stroke-dasharray="3 3"/>
      <text x="50" y="214" text-anchor="end" font-family="JetBrains Mono,Consolas,monospace" font-size="10" fill="${muted}">0</text>
      <text x="50" y="174" text-anchor="end" font-family="JetBrains Mono,Consolas,monospace" font-size="10" fill="${muted}">250</text>
      <text x="50" y="134" text-anchor="end" font-family="JetBrains Mono,Consolas,monospace" font-size="10" fill="${muted}">500</text>
      <text x="50" y="94" text-anchor="end" font-family="JetBrains Mono,Consolas,monospace" font-size="10" fill="${muted}">750</text>
      <!-- Q1: Actual 420, Target 400 -->
      <rect x="100" y="142.8" width="38" height="67.2" rx="2" fill="${primary}"/>
      <rect x="144" y="146" width="38" height="64" rx="2" fill="${secondary}" opacity="0.65"/>
      <text x="119" y="137" text-anchor="middle" font-family="JetBrains Mono,Consolas,monospace" font-size="10" fill="${fg}">420</text>
      <text x="163" y="140" text-anchor="middle" font-family="JetBrains Mono,Consolas,monospace" font-size="10" fill="${muted}">400</text>
      <text x="141" y="232" text-anchor="middle" font-family="Inter,Segoe UI,Arial,sans-serif" font-size="11.5" font-weight="500" fill="${fg}">Q1 2026</text>
      <!-- Q2: Actual 510, Target 480 -->
      <rect x="242" y="128.4" width="38" height="81.6" rx="2" fill="${primary}"/>
      <rect x="286" y="133.2" width="38" height="76.8" rx="2" fill="${secondary}" opacity="0.65"/>
      <text x="261" y="122" text-anchor="middle" font-family="JetBrains Mono,Consolas,monospace" font-size="10" fill="${fg}">510</text>
      <text x="305" y="127" text-anchor="middle" font-family="JetBrains Mono,Consolas,monospace" font-size="10" fill="${muted}">480</text>
      <text x="283" y="232" text-anchor="middle" font-family="Inter,Segoe UI,Arial,sans-serif" font-size="11.5" font-weight="500" fill="${fg}">Q2 2026</text>
      <!-- Q3: Actual 590, Target 560 -->
      <rect x="384" y="115.6" width="38" height="94.4" rx="2" fill="${primary}"/>
      <rect x="428" y="120.4" width="38" height="89.6" rx="2" fill="${secondary}" opacity="0.65"/>
      <text x="403" y="110" text-anchor="middle" font-family="JetBrains Mono,Consolas,monospace" font-size="10" fill="${fg}">590</text>
      <text x="447" y="114" text-anchor="middle" font-family="JetBrains Mono,Consolas,monospace" font-size="10" fill="${muted}">560</text>
      <text x="425" y="232" text-anchor="middle" font-family="Inter,Segoe UI,Arial,sans-serif" font-size="11.5" font-weight="500" fill="${fg}">Q3 2026</text>
      <!-- Q4: Actual 720, Target 650 -->
      <rect x="526" y="94.8" width="38" height="115.2" rx="2" fill="${primary}"/>
      <rect x="570" y="106" width="38" height="104" rx="2" fill="${secondary}" opacity="0.65"/>
      <text x="545" y="89" text-anchor="middle" font-family="JetBrains Mono,Consolas,monospace" font-size="10" font-weight="600" fill="${positive}">720</text>
      <text x="589" y="100" text-anchor="middle" font-family="JetBrains Mono,Consolas,monospace" font-size="10" fill="${muted}">650</text>
      <text x="567" y="232" text-anchor="middle" font-family="Inter,Segoe UI,Arial,sans-serif" font-size="11.5" font-weight="500" fill="${fg}">Q4 2026</text>
    </svg>`;

    // Chart 2: Active Subscribers & Repeat Rate (Area Line Chart)
    const growthSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 680 245" width="680" height="245">
      <defs>
        <linearGradient id="subFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${primary}" stop-opacity="0.28"/>
          <stop offset="100%" stop-color="${primary}" stop-opacity="0.02"/>
        </linearGradient>
      </defs>
      <rect x="0.5" y="0.5" width="679" height="244" rx="4" fill="${bg}" stroke="${border}"/>
      <text x="24" y="30" font-family="Inter,Segoe UI,Arial,sans-serif" font-size="13" font-weight="600" fill="${fg}">Monthly Active Subscribers (Jan – Dec 2026)</text>
      <text x="24" y="47" font-family="Inter,Segoe UI,Arial,sans-serif" font-size="10.5" fill="${muted}">Steady compounding growth following the Q2 referral launch (+86% YoY)</text>
      <line x1="58" y1="196" x2="646" y2="196" stroke="${grid}" stroke-width="1"/>
      <line x1="58" y1="154" x2="646" y2="154" stroke="${grid}" stroke-width="1" stroke-dasharray="3 3"/>
      <line x1="58" y1="112" x2="646" y2="112" stroke="${grid}" stroke-width="1" stroke-dasharray="3 3"/>
      <line x1="58" y1="70" x2="646" y2="70" stroke="${grid}" stroke-width="1" stroke-dasharray="3 3"/>
      <text x="48" y="200" text-anchor="end" font-family="JetBrains Mono,Consolas,monospace" font-size="10" fill="${muted}">0</text>
      <text x="48" y="158" text-anchor="end" font-family="JetBrains Mono,Consolas,monospace" font-size="10" fill="${muted}">4k</text>
      <text x="48" y="116" text-anchor="end" font-family="JetBrains Mono,Consolas,monospace" font-size="10" fill="${muted}">8k</text>
      <text x="48" y="74" text-anchor="end" font-family="JetBrains Mono,Consolas,monospace" font-size="10" fill="${muted}">12k</text>
      <path d="M68,141 L120,136 L172,130 L224,121 L276,113 L328,108 L380,101 L432,96 L484,89 L536,83 L588,78 L636,72 L636,196 L68,196 Z" fill="url(#subFill)"/>
      <polyline fill="none" stroke="${primary}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"
        points="68,141 120,136 172,130 224,121 276,113 328,108 380,101 432,96 484,89 536,83 588,78 636,72"/>
      <circle cx="68" cy="141" r="3.5" fill="${bg}" stroke="${primary}" stroke-width="2"/>
      <circle cx="224" cy="121" r="3.5" fill="${bg}" stroke="${primary}" stroke-width="2"/>
      <circle cx="380" cy="101" r="3.5" fill="${bg}" stroke="${primary}" stroke-width="2"/>
      <circle cx="536" cy="83" r="3.5" fill="${bg}" stroke="${primary}" stroke-width="2"/>
      <circle cx="636" cy="72" r="4.5" fill="${primary}"/>
      <text x="72" y="131" font-family="JetBrains Mono,Consolas,monospace" font-size="9.5" fill="${muted}">5.2k</text>
      <text x="630" y="62" text-anchor="end" font-family="JetBrains Mono,Consolas,monospace" font-size="10" font-weight="600" fill="${positive}">11.8k (+86%)</text>
      <text x="68" y="217" text-anchor="middle" font-family="JetBrains Mono,Consolas,monospace" font-size="9.5" fill="${muted}">Jan</text>
      <text x="172" y="217" text-anchor="middle" font-family="JetBrains Mono,Consolas,monospace" font-size="9.5" fill="${muted}">Mar</text>
      <text x="276" y="217" text-anchor="middle" font-family="JetBrains Mono,Consolas,monospace" font-size="9.5" fill="${muted}">May</text>
      <text x="380" y="217" text-anchor="middle" font-family="JetBrains Mono,Consolas,monospace" font-size="9.5" fill="${muted}">Jul</text>
      <text x="484" y="217" text-anchor="middle" font-family="JetBrains Mono,Consolas,monospace" font-size="9.5" fill="${muted}">Sep</text>
      <text x="588" y="217" text-anchor="middle" font-family="JetBrains Mono,Consolas,monospace" font-size="9.5" fill="${muted}">Nov</text>
      <text x="636" y="217" text-anchor="middle" font-family="JetBrains Mono,Consolas,monospace" font-size="9.5" fill="${fg}">Dec</text>
    </svg>`;

    // Chart 3: Revenue Mix by Channel (Horizontal Breakdown)
    const mixSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 680 182" width="680" height="182">
      <rect x="0.5" y="0.5" width="679" height="181" rx="4" fill="${bg}" stroke="${border}"/>
      <text x="24" y="28" font-family="Inter,Segoe UI,Arial,sans-serif" font-size="13" font-weight="600" fill="${fg}">FY 2026 Revenue Mix by Channel ($2.24M Total)</text>
      <!-- Online Subscriptions: 46% -->
      <text x="24" y="64" font-family="Inter,Segoe UI,Arial,sans-serif" font-size="11.5" fill="${fg}">Online Subscriptions</text>
      <rect x="190" y="51" width="400" height="16" rx="2" fill="${grid}"/>
      <rect x="190" y="51" width="184" height="16" rx="2" fill="${primary}"/>
      <text x="602" y="63" font-family="JetBrains Mono,Consolas,monospace" font-size="11" fill="${fg}">46% ($1.03M)</text>
      <!-- Retail Cafes: 34% -->
      <text x="24" y="99" font-family="Inter,Segoe UI,Arial,sans-serif" font-size="11.5" fill="${fg}">Retail Cafés (4 stores)</text>
      <rect x="190" y="86" width="400" height="16" rx="2" fill="${grid}"/>
      <rect x="190" y="86" width="136" height="16" rx="2" fill="${secondary}"/>
      <text x="602" y="98" font-family="JetBrains Mono,Consolas,monospace" font-size="11" fill="${fg}">34% ($0.76M)</text>
      <!-- Office Wholesale: 20% -->
      <text x="24" y="134" font-family="Inter,Segoe UI,Arial,sans-serif" font-size="11.5" fill="${fg}">Office Wholesale</text>
      <rect x="190" y="121" width="400" height="16" rx="2" fill="${grid}"/>
      <rect x="190" y="121" width="80" height="16" rx="2" fill="${positive}"/>
      <text x="602" y="133" font-family="JetBrains Mono,Consolas,monospace" font-size="11" fill="${fg}">20% ($0.45M)</text>
      <text x="24" y="162" font-family="Inter,Segoe UI,Arial,sans-serif" font-size="10" fill="${muted}">Source: Internal Finance &amp; Billing Dashboard · Full-year unaudited figures</text>
    </svg>`;

    return [
      { id: 'img_sample_rev', name: 'quarterly-revenue-chart.svg', type: 'image/svg+xml', dataUrl: toUrl(revSvg), size: revSvg.length },
      { id: 'img_sample_growth', name: 'subscriber-growth-chart.svg', type: 'image/svg+xml', dataUrl: toUrl(growthSvg), size: growthSvg.length },
      { id: 'img_sample_mix', name: 'revenue-mix-chart.svg', type: 'image/svg+xml', dataUrl: toUrl(mixSvg), size: mixSvg.length }
    ];
  }

  const SAMPLE_SOURCE = String.raw`# Annual Performance Summary

**Key result:** Northstar Coffee Co. closed FY 2026 with **$2.24M in total revenue** (+31% year over year), **61.4% gross margin**, and **11,800 active subscribers** — beating its annual target by $150K while keeping customer acquisition costs flat.

## 1. Quarterly Revenue vs. Target

All three channels outperformed Q4 forecasts, led by strong holiday gifting and corporate coffee subscriptions.

![Figure 1: Quarterly Revenue vs. Target (FY 2026)](#img_sample_rev)

| Quarter | Actual Revenue | Target | Variance | Gross Margin | Net Profit |
|---|---:|---:|---:|---:|---:|
| Q1 2026 | $420,000 | $400,000 | +5.0% | 58.2% | $48,300 |
| Q2 2026 | $510,000 | $480,000 | +6.3% | 60.1% | $71,400 |
| Q3 2026 | $590,000 | $560,000 | +5.4% | 62.0% | $94,400 |
| Q4 2026 | $720,000 | $650,000 | +10.8% | 64.1% | $136,800 |
| **FY Total** | **$2,240,000** | **$2,090,000** | **+7.2%** | **61.4%** | **$350,900** |

## 2. Subscription Growth & Retention

Launching the two-sided referral program in April lowered blended acquisition cost and drove steady monthly compounding through December.

![Figure 2: Monthly Active Subscribers (Jan – Dec 2026)](#img_sample_growth)

**Note:** Monthly logo churn dropped from **4.8%** in Q1 to **2.9%** in Q4 after introducing flexible pause dates and a 2-week roast reminder email.

## 3. Channel Revenue Mix & Economics

Online subscriptions now represent nearly half of total revenue and carry the highest contribution margin across the business.

![Figure 3: FY 2026 Revenue Mix by Channel](#img_sample_mix)

| Acquisition Channel | Spend | New Customers | Avg. CAC | 12-Mo. LTV | Payback |
|---|---:|---:|---:|---:|---:|
| Organic Search & Blog | $18,400 | 1,920 | $9.58 | $284 | 0.9 mo |
| Customer Referrals | $26,000 | 2,410 | $10.79 | $312 | 1.0 mo |
| Paid Social | $64,500 | 1,680 | $38.39 | $246 | 3.7 mo |
| Local Café QR Cards | $8,200 | 1,140 | $7.19 | $268 | 0.7 mo |

### Unit Economics Summary

\[
\text{Gross Margin} = \frac{\$2,240,000 - \$864,640}{\$2,240,000} = 61.4\%
\]

\[
\text{Blended LTV : CAC Ratio} = \frac{\$278}{\$16.38} \approx 17.0 : 1
\]

## 4. Pricing Tier Comparison

| Feature | Starter ($19/mo) | House Favorite ($34/mo) | Office Plan ($189/mo) |
|---|---|---|---|
| Whole-bean volume | 1 bag (340 g) | 2 bags (680 g) | 12 bags (4.1 kg) |
| Delivery schedule | Monthly | Bi-weekly or Monthly | Weekly |
| Free shipping | Orders over $25 | Always included | Always included |
| Share of subscribers | 28% | **61%** | 11% |

## 5. Priorities for Q1 2027

**Example:** Increasing Office Plan adoption by just 40 accounts adds approximately **$90,720 in annual recurring revenue** with minimal marketing overhead.

1. **Expand Office Wholesale:** Launch a 14-day office tasting kit targeting local teams of 15–80 employees.
2. **Protect Repeat Retention:** Add one-click SMS skip/swap options to cut Q1 churn below **2.5%**.
3. **Shift Paid Budget:** Reallocate 25% of Paid Social spend toward referral rewards and café QR cards.
4. **Prepare Roastery Capacity:** Lock in green-bean supplier contracts before Q2 seasonal price increases.

**Important:** Review inventory buffer levels and cash-flow projections in the January leadership sync before approving the Q1 equipment order.`;

  /* 2. STATE STORE (separated domains)
     ------------------------------------------------------------------------ */
  const $ = id => document.getElementById(id);
  const REDUCED_MOTION = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const store = {
    editor: {
      title: '',
      titleLocked: false,
      source: '',
      lastSavedSignature: '',
      undoSnapshot: null,
      history: [''],
      historyIndex: 0,
      resetPoint: null
    },
    settings: {
      theme: 'classic',       // 'classic' | 'dark-classic' | 'essential' | 'sepia' | 'graph' | 'sage'
      fontSize: 15,           // 11..26 px
      pageSize: 'A4',         // 'A3' | 'A4' | 'A5' | 'Letter' | 'Legal'
      orientation: 'portrait',// 'portrait' | 'landscape'
      viewMode: 'typeset',    // 'typeset' | 'plain'
      viewLayout: null,       // 'edit' | 'preview' | 'both' (null -> phone defaults to edit, desktop to both)
      splitPct: CONFIG.defaultSplitPct
    },
    render: {
      seq: 0,
      mathStatus: 'loading',  // 'loading' | 'ready' | 'error'
      mathCount: 0,
      tableCount: 0,
      estPages: 1,
      svgStyleInjected: false,
      lastRenderedHash: ''
    },
    persistence: {
      db: null,
      storageMode: 'indexeddb', // 'indexeddb' | 'memory'
      currentNoteId: null,
      notes: [],
      folders: [],
      trash: [],
      openFolderIds: new Set(),
      foldersSectionOpen: true,
      activeFolderId: null,     // folder id currently shown in main-area folder view, or null
      searchQuery: '',
      dirty: false
    },
    assets: {
      map: new Map()          // id -> { id, name, type, dataUrl, size }
    },
    exportState: {
      phase: 'idle',          // 'idle' | 'preparing' | 'rendering' | 'building' | 'downloading' | 'success' | 'error'
      vectorAvailable: false,
      browserName: null
    },
    ui: {
      inWorkspace: false,
      railOpen: false,
      railTab: 'notes',       // 'notes' | 'bin'
      mobileView: 'both',
      activeStage: -1
    }
  };

  /* Bounded LRU cache for rendered MathJax SVG markup */
  const mathCache = new Map();
  function cacheGet(key) {
    if (!mathCache.has(key)) return undefined;
    const val = mathCache.get(key);
    mathCache.delete(key);
    mathCache.set(key, val);
    return val;
  }
  function cacheSet(key, val) {
    if (mathCache.has(key)) mathCache.delete(key);
    mathCache.set(key, val);
    if (mathCache.size > CONFIG.mathCacheLimit) {
      const oldest = mathCache.keys().next().value;
      mathCache.delete(oldest);
    }
  }

  /* DOM refs */
  const dom = {
    cover: $('cover'),
    coverNav: $('cover-nav'),
    app: $('app'),
    wsBody: $('ws-body'),
    notesRail: $('notes-rail'),
    railToggleBtn: $('rail-toggle-btn'),
    editorPane: $('editor-pane'),
    previewPane: $('preview-pane'),
    splitter: $('splitter'),
    docName: $('doc-name'),
    ta: $('in'),
    out: $('out'),
    paperScroll: $('paper-scroll'),
    paperSpecLabel: $('paper-spec-label'),
    paperPagesLabel: $('paper-pages-label'),
    statLine: $('stat-line'),
    mathStatusBtn: $('math-status-btn'),
    saveStatus: $('save-status'),
    saveStatusText: $('save-status-text'),
    wsSaveBtn: $('ws-save-btn'),
    wsSaveLabel: $('ws-save-label'),
    wsDeleteBtn: $('ws-delete-btn'),
    pdfEnginePill: $('pdf-engine-pill'),
    themeSelect: $('theme-select'),
    fsDec: $('fs-dec'),
    fsInc: $('fs-inc'),
    fsMenuBtn: $('fs-menu-btn'),
    fsPopover: $('fs-popover'),
    fsSlider: $('fs-slider'),
    fsPopoverVal: $('fs-popover-val'),
    pageSize: $('page-size'),
    pdfBtn: $('pdf-btn'),
    imgMenuBtn: $('img-menu-btn'),
    imgPopover: $('img-popover'),
    assetStrip: $('asset-strip'),
    assetCount: $('asset-count'),
    assetList: $('asset-list'),
    noteList: $('note-list'),
    binList: $('bin-list'),
    noteCount: $('note-count'),
    binCount: $('bin-count'),
    noteSearch: $('note-search'),
    railSearchWrap: $('rail-search-wrap'),
    storageInfo: $('storage-info'),
    toastRegion: $('toast-region')
  };

  /* 3. STORAGE LAYER (IndexedDB v1 + legacy migration + localStorage prefs)
     ------------------------------------------------------------------------ */
  function openDatabase() {
    return new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) return reject(new Error('IndexedDB unavailable'));
      let req;
      try { req = indexedDB.open(CONFIG.dbName, CONFIG.dbVersion); }
      catch (e) { return reject(e); }
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('notes')) {
          const notes = db.createObjectStore('notes', { keyPath: 'id' });
          notes.createIndex('updatedAt', 'updatedAt');
        }
        if (!db.objectStoreNames.contains('kv')) {
          db.createObjectStore('kv', { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains('trash')) {
          const trash = db.createObjectStore('trash', { keyPath: 'id' });
          trash.createIndex('deletedAt', 'deletedAt');
        }
        if (!db.objectStoreNames.contains('folders')) {
          const folders = db.createObjectStore('folders', { keyPath: 'id' });
          folders.createIndex('parentId', 'parentId');
          folders.createIndex('updatedAt', 'updatedAt');
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB'));
    });
  }

  function idbOp(storeName, mode, fn) {
    const db = store.persistence.db;
    if (!db) return Promise.resolve(null);
    return new Promise((resolve, reject) => {
      try {
        const tx = db.transaction(storeName, mode);
        const os = tx.objectStore(storeName);
        const req = fn(os);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      } catch (e) { reject(e); }
    });
  }

  function loadPrefsSync() {
    try {
      const raw = localStorage.getItem(CONFIG.prefKey) || localStorage.getItem(CONFIG.legacyPrefsKey);
      if (!raw) return;
      const p = JSON.parse(raw);
      // Every new session/blank page always starts in Classic; saved notes keep their own documentTheme.
      store.settings.theme = 'classic';
      if (typeof p.fontSize === 'number' && p.fontSize >= CONFIG.fontMin && p.fontSize <= CONFIG.fontMax) {
        store.settings.fontSize = p.fontSize;
      }
      if (typeof p.pageSize === 'string') {
        if (CONFIG.pageSizes[p.pageSize]) store.settings.pageSize = p.pageSize;
        else {
          const match = Object.entries(CONFIG.pageSizes).find(([, v]) => v.px.join(',') === p.pageSize);
          if (match) store.settings.pageSize = match[0];
        }
      }
      if (p.orientation === 'portrait' || p.orientation === 'landscape') store.settings.orientation = p.orientation;
      else if (typeof p.landscape === 'boolean') store.settings.orientation = p.landscape ? 'landscape' : 'portrait';
      if (p.viewLayout === 'edit' || p.viewLayout === 'preview' || p.viewLayout === 'both') {
        store.settings.viewLayout = p.viewLayout;
      }
      if (Array.isArray(p.openFolderIds)) {
        store.persistence.openFolderIds = new Set(p.openFolderIds.filter(x => typeof x === 'string'));
      }
      if (typeof p.foldersSectionOpen === 'boolean') store.persistence.foldersSectionOpen = p.foldersSectionOpen;
      if (typeof p.splitPct === 'number' && p.splitPct >= 24 && p.splitPct <= 64) store.settings.splitPct = p.splitPct;
    } catch {}
  }

  function savePrefs() {
    try {
      localStorage.setItem(CONFIG.prefKey, JSON.stringify({
        fontSize: store.settings.fontSize,
        pageSize: store.settings.pageSize,
        orientation: store.settings.orientation,
        viewLayout: store.settings.viewLayout,
        openFolderIds: [...store.persistence.openFolderIds],
        foldersSectionOpen: store.persistence.foldersSectionOpen,
        splitPct: store.settings.splitPct
      }));
    } catch {}
  }

  function serializeAssets() {
    return [...store.assets.map.values()].map(a => ({
      id: a.id, name: a.name, type: a.type, dataUrl: a.dataUrl, size: a.size
    }));
  }

  function restoreAssets(list) {
    store.assets.map.clear();
    if (Array.isArray(list)) {
      list.forEach(a => {
        if (a && a.id && typeof a.dataUrl === 'string' && a.dataUrl.startsWith('data:image/')) {
          store.assets.map.set(a.id, a);
        }
      });
    }
    renderAssetStrip();
  }

  async function initStorage() {
    try {
      store.persistence.db = await openDatabase();
      store.persistence.storageMode = 'indexeddb';
      dom.storageInfo.textContent = 'Stored in browser (clearing site data removes notes).';

      // Migrate legacy localStorage notes if present (non-destructive)
      try {
        const legacy = JSON.parse(localStorage.getItem(CONFIG.legacyNotesKey) || '[]');
        if (Array.isArray(legacy) && legacy.length) {
          const existing = await idbOp('notes', 'readonly', os => os.getAll());
          if (!existing || existing.length === 0) {
            for (const n of legacy) {
              if (!n || typeof n.text !== 'string') continue;
              await idbOp('notes', 'readwrite', os => os.put({
                id: String(n.id || 'n_' + Date.now() + Math.random().toString(36).slice(2, 6)),
                title: String(n.title || 'Untitled document'),
                source: n.text,
                createdAt: n.at || Date.now(),
                updatedAt: n.at || Date.now(),
                documentTheme: 'classic',
                fontSize: 15,
                pageSize: 'A4',
                orientation: 'portrait',
                assets: [],
                version: 1
              }));
            }
          }
        }
      } catch {}

      const folders = store.persistence.db.objectStoreNames.contains('folders')
        ? await idbOp('folders', 'readonly', os => os.getAll())
        : [];
      store.persistence.folders = Array.isArray(folders) ? folders : [];

      const notes = await idbOp('notes', 'readonly', os => os.getAll());
      // Existing notes without titleLocked keep their names forever; missing folderId = Unfiled
      store.persistence.notes = Array.isArray(notes)
        ? notes.map(n => ({
            ...n,
            folderId: n.folderId || null,
            titleLocked: typeof n.titleLocked === 'boolean' ? n.titleLocked : true
          }))
        : [];
      const trash = store.persistence.db.objectStoreNames.contains('trash')
        ? await idbOp('trash', 'readonly', os => os.getAll())
        : [];
      store.persistence.trash = Array.isArray(trash) ? trash : [];
      // Drop stale openFolderIds that no longer exist
      const validIds = new Set(store.persistence.folders.map(f => f.id));
      for (const oid of [...store.persistence.openFolderIds]) {
        if (!validIds.has(oid)) store.persistence.openFolderIds.delete(oid);
      }
      renderNoteList();
      renderBinList();

      const draft = await idbOp('kv', 'readonly', os => os.get('draft'));
      if (draft && draft.value && (typeof draft.value.source === 'string' || Array.isArray(draft.value.assets))) {
        store.editor.title = draft.value.title || '';
        const matchedNote = draft.value.currentNoteId
          ? store.persistence.notes.find(n => n.id === draft.value.currentNoteId)
          : null;
        store.editor.titleLocked = typeof draft.value.titleLocked === 'boolean'
          ? draft.value.titleLocked
          : (matchedNote ? matchedNote.titleLocked : Boolean(store.editor.title.trim()));
        store.editor.source = draft.value.source || '';
        store.persistence.currentNoteId = draft.value.currentNoteId || null;
        dom.docName.value = store.editor.title;
        dom.ta.value = store.editor.source;
        restoreAssets(draft.value.assets);
        resetHistory(store.editor.source);
        store.editor.lastSavedSignature = currentSignature();
        store.persistence.dirty = false;
        store.editor.resetPoint = { title: store.editor.title, source: store.editor.source, assets: serializeAssets() };
        setSaveStatus('saved', 'Saved');
      } else {
        store.editor.lastSavedSignature = currentSignature();
        setSaveStatus('saved', 'Saved');
      }
      updateHeaderNoteButtons();
    } catch (err) {
      store.persistence.storageMode = 'memory';
      dom.storageInfo.textContent = 'Session storage only (IndexedDB unavailable).';
      setSaveStatus('error', 'Local only');
    }
  }

  let draftTimer;
  function scheduleDraftSave() {
    setSaveStatus('unsaved', 'Unsaved');
    clearTimeout(draftTimer);
    draftTimer = setTimeout(persistDraft, CONFIG.draftDebounceMs);
  }

  function currentSignature() {
    const assetIds = [...store.assets.map.keys()].join(',');
    return `${store.editor.title}\0${store.editor.source}\0${assetIds}`;
  }

  function hasNoteContent() {
    return Boolean(store.editor.source.trim() || store.editor.title.trim() || store.assets.map.size > 0);
  }

  function updateHeaderNoteButtons() {
    const hasSaved = Boolean(store.persistence.currentNoteId && store.persistence.notes.some(n => n.id === store.persistence.currentNoteId));
    const empty = !hasSaved && !hasNoteContent();
    if (dom.wsDeleteBtn) {
      dom.wsDeleteBtn.disabled = empty;
      dom.wsDeleteBtn.title = empty ? 'Nothing to delete — note is empty' : 'Move current note to Recovery Bin';
    }
  }

  async function persistDraft() {
    if (store.persistence.storageMode !== 'indexeddb') {
      setSaveStatus('error', 'Failed');
      updateHeaderNoteButtons();
      return;
    }
    try {
      setSaveStatus('saving', 'Saving…');
      // Autosave non-empty notes into the same Recent entry (never creating duplicates)
      let noteSaveOk = true;
      if (hasNoteContent()) {
        noteSaveOk = await saveCurrentNote({ silent: true });
      }
      await idbOp('kv', 'readwrite', os => os.put({
        key: 'draft',
        value: {
          title: store.editor.title,
          titleLocked: store.editor.titleLocked,
          source: store.editor.source,
          currentNoteId: store.persistence.currentNoteId,
          assets: serializeAssets(),
          updatedAt: Date.now()
        }
      }));
      store.persistence.dirty = currentSignature() !== store.editor.lastSavedSignature;
      if (!noteSaveOk) {
        setSaveStatus('error', 'Failed');
      } else {
        setSaveStatus(store.persistence.dirty ? 'unsaved' : 'saved', store.persistence.dirty ? 'Unsaved' : 'Saved');
      }
      updateHeaderNoteButtons();
    } catch {
      setSaveStatus('error', 'Failed');
      notify('Changes are available in this session but could not be saved locally.', { variant: 'error' });
    }
  }

  function setSaveStatus(state, text) {
    if (dom.saveStatus) dom.saveStatus.dataset.state = state;
    if (dom.saveStatusText) dom.saveStatusText.textContent = text;
    if (dom.wsSaveBtn && dom.wsSaveLabel) {
      dom.wsSaveBtn.dataset.state = state;
      if (state === 'saved') dom.wsSaveLabel.textContent = 'Saved';
      else if (state === 'unsaved') dom.wsSaveLabel.textContent = 'Unsaved';
      else if (state === 'saving') dom.wsSaveLabel.textContent = 'Saving…';
      else dom.wsSaveLabel.textContent = 'Failed';
    }
  }

  /* 4. NOTIFICATIONS & DIALOGS
     ------------------------------------------------------------------------ */
  function notify(message, opts = {}) {
    const { variant = 'neutral', duration = 3200, actionLabel = null, onAction = null, id = null } = opts;
    if (id) {
      const existing = dom.toastRegion.querySelector(`[data-toast-id="${id}"]`);
      if (existing) existing.remove();
    }
    while (dom.toastRegion.children.length >= 3) dom.toastRegion.firstElementChild.remove();

    const toast = document.createElement('div');
    toast.className = `toast${variant === 'error' ? ' is-error' : variant === 'accent' ? ' is-accent' : ''}`;
    if (id) toast.dataset.toastId = id;

    const span = document.createElement('span');
    span.textContent = message;
    toast.append(span);

    if (actionLabel && typeof onAction === 'function') {
      const act = document.createElement('button');
      act.type = 'button';
      act.className = 'toast-action';
      act.textContent = actionLabel;
      act.addEventListener('click', () => {
        onAction();
        toast.remove();
      });
      toast.append(act);
    }

    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'toast-close';
    close.setAttribute('aria-label', 'Dismiss notification');
    close.textContent = '×';
    close.addEventListener('click', () => toast.remove());
    toast.append(close);

    dom.toastRegion.append(toast);
    if (duration > 0) {
      setTimeout(() => { if (toast.isConnected) toast.remove(); }, duration);
    }
    return toast;
  }

  function openDialog(id) {
    closeAllPopovers();
    const el = $(id);
    if (!el) return;
    el.hidden = false;
    const focusable = el.querySelector('button, input, [tabindex="0"]');
    if (focusable) focusable.focus();
  }

  function closeDialog(id) {
    const el = $(id);
    if (el) el.hidden = true;
  }

  function confirmAction({ title, message, buttons }) {
    return new Promise(resolve => {
      $('confirm-title').textContent = title;
      $('confirm-message').textContent = message;
      const foot = $('confirm-actions');
      foot.innerHTML = '';
      buttons.forEach(b => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `btn btn-sm${b.variant ? ' ' + b.variant : ''}`;
        btn.textContent = b.label;
        btn.addEventListener('click', () => {
          closeDialog('confirm-dialog');
          resolve(b.value);
        });
        foot.append(btn);
      });
      openDialog('confirm-dialog');
    });
  }

  function closeAllPopovers() {
    if (dom.fsPopover) dom.fsPopover.hidden = true;
    dom.fsMenuBtn?.setAttribute('aria-expanded', 'false');
    if (dom.imgPopover) dom.imgPopover.hidden = true;
    dom.imgMenuBtn?.setAttribute('aria-expanded', 'false');
    if ($('editor-more-popover')) $('editor-more-popover').hidden = true;
    $('editor-more-btn')?.setAttribute('aria-expanded', 'false');
    if ($('export-popover')) $('export-popover').hidden = true;
    $('export-menu-btn')?.setAttribute('aria-expanded', 'false');
  }

  /* 5. CLIPBOARD EXTRACTION (Rich ChatGPT / KaTeX / MathJax / HTML)
     ------------------------------------------------------------------------ */
  function registerImage(dataUrl, name = 'figure', type = 'image/png', size = 0) {
    const id = 'img_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
    store.assets.map.set(id, { id, name, type, dataUrl, size });
    store.persistence.dirty = true;
    renderAssetStrip();
    updateHeaderNoteButtons();
    scheduleDraftSave();
    return id;
  }

  function htmlNodeToMd(node) {
    if (node.nodeType === 3) return node.textContent;
    if (node.nodeType !== 1) return '';
    const tag = node.tagName;
    const cl = node.classList;

    // KaTeX rich copy
    const katexTex = () => node.querySelector('annotation[encoding="application/x-tex"], annotation')?.textContent;
    if (cl.contains('katex-display') && katexTex()) {
      return `\n\n\\[\n${katexTex().trim()}\n\\]\n\n`;
    }
    if (cl.contains('katex') && katexTex()) {
      return `\\(${katexTex().trim()}\\)`;
    }

    // Raw MathML annotation
    if (tag === 'MATH') {
      const ann = node.querySelector('annotation[encoding="application/x-tex"], annotation');
      if (ann?.textContent) {
        const isDisplay = node.getAttribute('display') === 'block';
        return isDisplay ? `\n\n\\[\n${ann.textContent.trim()}\n\\]\n\n` : `\\(${ann.textContent.trim()}\\)`;
      }
      return node.textContent;
    }

    // MathJax container
    if (tag === 'MJX-CONTAINER') {
      const ann = node.querySelector('annotation[encoding="application/x-tex"]');
      if (ann?.textContent) {
        return node.getAttribute('display') === 'true'
          ? `\n\n\\[\n${ann.textContent.trim()}\n\\]\n\n`
          : `\\(${ann.textContent.trim()}\\)`;
      }
      const alt = node.getAttribute('aria-label') || node.querySelector('title')?.textContent;
      if (alt) return alt;
    }

    if (tag === 'IMG') {
      const src = node.getAttribute('src') || '';
      const alt = (node.getAttribute('alt') || 'figure').replace(/[\[\]]/g, '').trim() || 'figure';
      if (src.startsWith('data:image/')) {
        const id = registerImage(src, alt, 'image/png', src.length);
        return `\n\n![${alt}](#${id})\n\n`;
      }
      return `\n\n[Image: ${alt}]\n\n`;
    }

    if (tag === 'SVG' && node.getAttribute('width') && Number(String(node.getAttribute('width')).replace(/[^\d.]/g, '')) > 48) {
      try {
        const svgStr = new XMLSerializer().serializeToString(node);
        const dataUrl = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgStr);
        const id = registerImage(dataUrl, 'graph.svg', 'image/svg+xml', svgStr.length);
        return `\n\n![graph](#${id})\n\n`;
      } catch { return ''; }
    }

    if (tag === 'PRE') {
      const langClass = node.querySelector('code')?.className || '';
      const lang = (langClass.match(/language-([\w-]+)/) || [])[1] || '';
      return `\n\n\`\`\`${lang}\n${node.textContent.replace(/\n$/, '')}\n\`\`\`\n\n`;
    }
    if (tag === 'CODE' && node.parentElement?.tagName !== 'PRE') {
      return `\`${node.textContent}\``;
    }
    if (tag === 'TABLE') {
      const rows = [...node.querySelectorAll('tr')];
      if (!rows.length) return '';
      const lines = rows.map((tr, ri) => {
        const cells = [...tr.children].map(td =>
          htmlNodeToMd(td)
            .replace(/\s+/g, ' ')
            .trim()
            .replace(/(?<!\\)\|/g, '\\vert ')
        );
        const rowLine = '| ' + cells.join(' | ') + ' |';
        return ri === 0 ? `${rowLine}\n|${cells.map(() => '---').join('|')}|` : rowLine;
      });
      return `\n\n${lines.join('\n')}\n\n`;
    }

    if (['STYLE', 'SCRIPT', 'BUTTON', 'NAV', 'FOOTER'].includes(tag)) return '';

    const children = [...node.childNodes].map(htmlNodeToMd).join('');
    if (/^H[1-6]$/.test(tag)) return `\n\n${'#'.repeat(+tag[1])} ${children.trim()}\n\n`;
    if (tag === 'LI') {
      const isOl = node.parentNode?.tagName === 'OL';
      const idx = [...(node.parentNode?.children || [])].indexOf(node) + 1;
      return `\n${isOl ? idx + '. ' : '- '}${children.trim()}`;
    }
    if (tag === 'STRONG' || tag === 'B') return children.trim() ? `**${children.trim()}**` : children;
    if (tag === 'EM' || tag === 'I') return children.trim() ? `*${children.trim()}*` : children;
    if (tag === 'HR') return '\n\n---\n\n';
    if (tag === 'BR') return '\n';
    if (tag === 'BLOCKQUOTE') {
      return '\n\n' + children.trim().split('\n').map(l => '> ' + l).join('\n') + '\n\n';
    }
    if (/^(P|DIV|UL|OL|SECTION|ARTICLE)$/.test(tag)) return `\n\n${children}\n\n`;
    return children;
  }

  /* 6. SOURCE NORMALIZER & PARSER (currency-safe, table-pipe-safe)
     ------------------------------------------------------------------------ */
  const escHtml = s => String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

  const FENCED_OR_INLINE_CODE_RE = /```[\s\S]*?```|~~~[\s\S]*?~~~|`[^`\n]+`/g;

  function protectIndentedCode(text, storeArr, prefix) {
    const lines = text.split('\n');
    const out = [];
    let i = 0;
    const isListItem = l => /^\s*(?:[-*+]|\d+\.)\s+/.test(l);
    while (i < lines.length) {
      const prevBlank = i === 0 || !lines[i - 1].trim();
      if (prevBlank && /^(?: {4}|\t)\S/.test(lines[i])) {
        const block = [];
        while (i < lines.length && (/^(?: {4}|\t)/.test(lines[i]) || (!lines[i].trim() && i + 1 < lines.length && /^(?: {4}|\t)/.test(lines[i + 1])))) {
          block.push(lines[i++]);
        }
        // Only treat as indented code if previous non-blank line wasn't a list item
        let prevNonBlank = out.length - 1;
        while (prevNonBlank >= 0 && !out[prevNonBlank].trim()) prevNonBlank--;
        if (prevNonBlank < 0 || !isListItem(out[prevNonBlank])) {
          out.push(`${prefix}${storeArr.push(block.join('\n')) - 1}@@`);
          continue;
        }
        out.push(...block);
        continue;
      }
      out.push(lines[i++]);
    }
    return out.join('\n');
  }

  function preserveExtraBlankLines(text) {
    const lines = text.split('\n');
    const out = [];
    let blankRun = 0;
    let prevNonBlank = '';
    const isListItem = l => /^\s*(?:[-*+]|\d+\.)\s+/.test(l);
    const isTableRow = l => /^\s*\|.*\|\s*$/.test(l);

    for (const line of lines) {
      if (!line.trim()) {
        blankRun++;
        continue;
      }
      if (prevNonBlank && blankRun > 0) {
        const skipExtra = (isListItem(prevNonBlank) && isListItem(line)) ||
          (isTableRow(prevNonBlank) && isTableRow(line));
        out.push('');
        if (!skipExtra && blankRun >= 2) {
          for (let k = 0; k < blankRun - 1; k++) {
            out.push('@@PF_BR@@');
            out.push('');
          }
        }
      }
      out.push(line);
      prevNonBlank = line;
      blankRun = 0;
    }
    return out.join('\n');
  }

  function cleanRaw(input) {
    let s = (input || '').replace(/\r\n/g, '\n');
    // Protect fenced (``` and ~~~), indented, & inline code blocks from normalization
    const codeKeep = [];
    s = s.replace(FENCED_OR_INLINE_CODE_RE, m => `@@PF_CODE_${codeKeep.push(m) - 1}@@`);
    s = protectIndentedCode(s, codeKeep, '@@PF_CODE_');

    // Decode common spacing/operator entities while keeping &lt; &gt; &amp; escaped so &lt;b&gt; stays literal text
    s = s.replace(/&#x20;\*\*/g, '** ')
         .replace(/&#x20;|&nbsp;|\u00A0/g, ' ')
         .replace(/&minus;/g, '-')
         .replace(/&times;/g, '×');

    // Remove ChatGPT citation chips like 【4:0†source】
    s = s.replace(/【\d+:\d+†[^】]*】/g, '');

    // Remove stray bold markers inside headings: "## **Title**" -> "## Title"
    s = s.replace(/^(#{1,6}[ \t]+)(.*)$/gm, (_, hash, rest) => hash + rest.replace(/\*\*/g, ''));

    // Repair any already-corrupted single-backslash row-spacing breaks inside LaTeX
    // (e.g. "\[4pt]" -> "\\[4pt]"), leaving real display delimiters "\[ ... \]" untouched.
    const ROW_SPACE_RE = /(?<!\\)\\\[\s*(-?\d+(?:\.\d+)?\s*(?:pt|em|ex|mm|cm|in|pc|bp|dd|cc|sp|px))\s*\]/gi;
    s = s.replace(/\\begin\{([a-zA-Z]+\*?)\}([\s\S]*?)\\end\{\1\}/g, (m, env, inner) =>
      `\\begin{${env}}${inner.replace(ROW_SPACE_RE, '\\\\[$1]')}\\end{${env}}`);

    // Undo ChatGPT double-escaped delimiters ONLY outside LaTeX environments AND
    // NEVER when "\\[" is a LaTeX row-break spacing argument like "\\[4pt]" or "\\[0.5em]".
    const hasDoubleEsc = /\\\\[()\]]|\\\\\[(?!\s*-?\d+(?:\.\d+)?\s*(?:pt|em|ex|mm|cm|in|pc|bp|dd|cc|sp|px)\s*\])/i.test(s);
    const envKeep = [];
    s = s.replace(/\\begin\{([a-zA-Z]+\*?)\}[\s\S]*?\\end\{\1\}/g, m => `@@PF_ENV_${envKeep.push(m) - 1}@@`);
    s = s.replace(/\\\\([()\]])/g, '\\$1');
    s = s.replace(/\\\\\[(?!\s*-?\d+(?:\.\d+)?\s*(?:pt|em|ex|mm|cm|in|pc|bp|dd|cc|sp|px)\s*\])/gi, '\\[');
    s = s.replace(/@@PF_ENV_(\d+)@@/g, (_, i) => envKeep[+i]);
    if (hasDoubleEsc) {
      // Fix ChatGPT-escaped "\_" and "\{" / "\}" inside math blocks (e.g. \sum\_\{x:g(x)=y\})
      s = s.replace(/(\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\))/g, block =>
        block.replace(/\\_/g, '_').replace(/\\([{}])/g, '$1'));
    }

    s = s.replace(/(\d)\\\./g, '$1.');

    // Trim trailing spaces only — preserve intentional blank lines entered by the user
    s = s.replace(/[ \t]+$/gm, '');

    return s.replace(/@@PF_CODE_(\d+)@@/g, (_, i) => codeKeep[+i]);
  }

  /* Fix ChatGPT table-cell escaped vertical bars inside math:
     e.g., "| $X = \|H-T\|$ |" -> single absolute value bars "|H-T|"
     while preserving genuine norms like "\left\| v \right\|" or "\|x\|_2". */
  function normalizeTableCellMath(tex, inTableRow) {
    if (!inTableRow) return tex;
    let t = tex;
    // Unescape lone \|...\| pairs inside a table cell if preceded by =, +, -, (, etc.
    if (/\\\|/.test(t) && !/\\left\\\|/.test(t) && !/\\right\\\|/.test(t)) {
      // Only convert when count is even (paired bars) and not followed by subscript norm notation
      const matches = t.match(/\\\|/g) || [];
      if (matches.length >= 2 && matches.length % 2 === 0 && !/\\\|[^|]+\\\|_/.test(t)) {
        t = t.replace(/\\\|/g, '|');
      }
    }
    return t;
  }

  function extractParts(rawSrc, { preserveBlankLines = false } = {}) {
    const math = [];
    const code = [];
    const src = cleanRaw(rawSrc);

    const keepMath = (tex, display, inTableRow = false) => {
      const normalized = normalizeTableCellMath(tex.trim(), inTableRow);
      if (!normalized) return '';
      const isBoxed = /^\\boxed\s*\{[\s\S]*\}$/.test(normalized);
      const id = math.push({ tex: normalized, d: display, boxed: isBoxed }) - 1;
      return display ? `@@DM${id}@@` : `@@M${id}@@`;
    };

    // 1. Protect code blocks (```, ~~~, indented) & inline code first
    let s = src.replace(FENCED_OR_INLINE_CODE_RE, m => `@@C${code.push(m) - 1}@@`);
    s = protectIndentedCode(s, code, '@@C');

    // 2. Explicit display math blocks (negative lookbehind prevents matching \\[4pt] row breaks!)
    s = s.replace(/(?<!\\)\\\[([\s\S]+?)(?<!\\)\\\]/g, (_, t) => keepMath(t, true))
         .replace(/\$\$([\s\S]+?)\$\$/g, (_, t) => keepMath(t, true))
         // Bare square-bracket display math emitted by ChatGPT copy
         .replace(/^[ \t]*\[[ \t]*\n([\s\S]+?)\n[ \t]*\][ \t]*$/gm, (m, t) =>
           (/[\\=^_∫∑√]/.test(t) && !/^\[/.test(t.trim())) ? keepMath(t, true) : m);

    // 3. Inline math (processed BEFORE standalone \begin{...} so $A=\begin{pmatrix}...\end{pmatrix}$ stays inline!)
    s = s.split('\n').map(line => {
      const isTableRow = /^\s*\|.*\|\s*$/.test(line);
      let l = line;
      // \( ... \) (never match double-escaped \\( inside raw text)
      l = l.replace(/(?<!\\)\\\(([\s\S]+?)(?<!\\)\\\)/g, (_, t) => keepMath(t, false, isTableRow));
      // Currency-safe $ ... $ (must not start/end with whitespace, must not look like "$20 and $5")
      l = l.replace(/\$(?!\s)((?:\\.|[^$\n\\])+?)(?<!\s)\$/g, (full, t, offset) => {
        const after = l[offset + full.length] || '';
        const before = offset > 0 ? l[offset - 1] : '';
        // Skip currency like "$20 and $5" or "$20.00"
        if (/^\d[\d,]*(\.\d+)?\s+(and|or|to|-|–)\s*$/i.test(t)) return full;
        if (/^\d/.test(t) && /\d/.test(after)) return full;
        if (/[A-Za-z0-9]/.test(before) && /^\d/.test(t)) return full;
        if (/^\d[\d,.]*$/.test(t.trim()) && (offset + full.length < l.length && /^\s+[a-z]/i.test(l.slice(offset + full.length)))) {
          // Single number inside $...$ followed by prose might still be "$5$ heads" in math; allow if no word before digit
          if (/\b(price|cost|usd|paid|pay|discount|total|fee|bill|worth)\b/i.test(l)) return full;
        }
        return keepMath(t, false, isTableRow);
      });
      // Bare ( \cmd... ) inline math from copied ChatGPT replies (skip prose like "( \n for newline )")
      l = l.replace(/\(\s*(\\[a-zA-Z]{2,}(?:[^()\n]|\([^()\n]*\))*?)\s*\)/g, (full, t) => {
        if (!/[=^_{}+*/<>\\]/.test(t.slice(t.indexOf('\\') + 2)) && /\b(?:for|newline|tab|means|with|the|use|and|or)\b/i.test(t)) {
          return full;
        }
        return keepMath(t, false, isTableRow);
      });
      return l;
    }).join('\n');

    // 4. Standalone \begin{env}...\end{env} display math (not already captured inside inline/display delimiters)
    s = s.replace(/\\begin\{([a-zA-Z]+\*?)\}[\s\S]+?\\end\{\1\}/g, m => keepMath(m, true));

    // 5. Preserve user-typed extra blank lines outside code/math/tables/lists
    if (preserveBlankLines) {
      s = preserveExtraBlankLines(s);
    }

    // 6. Expand display math placeholders without adding spurious blank-line spacers
    s = s.replace(/@@DM(\d+)@@/g, (_, i) => `\n\n@@M${i}@@\n\n`);

    // 7. Restore code blocks
    s = s.replace(/@@C(\d+)@@/g, (_, i) => code[+i]);
    return { s, math };
  }

  /* 7. RECURSIVE LATEX -> UNICODE PLAIN TEXT CONVERTER
     ------------------------------------------------------------------------ */
  const SYM = {
    alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', Delta: 'Δ', epsilon: 'ε', varepsilon: 'ε',
    zeta: 'ζ', eta: 'η', theta: 'θ', vartheta: 'θ', Theta: 'Θ', iota: 'ι', kappa: 'κ',
    lambda: 'λ', Lambda: 'Λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π', Pi: 'Π',
    rho: 'ρ', sigma: 'σ', Sigma: 'Σ', tau: 'τ', upsilon: 'υ', phi: 'φ', varphi: 'φ', Phi: 'Φ',
    chi: 'χ', psi: 'ψ', Psi: 'Ψ', omega: 'ω', Omega: 'Ω',
    times: '×', cdot: '·', div: '÷', pm: '±', mp: '∓',
    le: '≤', leq: '≤', ge: '≥', geq: '≥', neq: '≠', ne: '≠', approx: '≈', equiv: '≡',
    sim: '~', simeq: '≃', propto: '∝', infty: '∞',
    int: '∫', iint: '∬', iiint: '∭', oint: '∮', sum: 'Σ', prod: '∏',
    partial: '∂', nabla: '∇',
    to: '→', rightarrow: '→', leftarrow: '←', leftrightarrow: '↔',
    Rightarrow: '⇒', Leftarrow: '⇐', implies: '⇒', iff: '⇔', Leftrightarrow: '⇔', mapsto: '↦',
    in: '∈', notin: '∉', subset: '⊂', subseteq: '⊆', supset: '⊃', supseteq: '⊇',
    cup: '∪', cap: '∩', setminus: '∖', emptyset: '∅', varnothing: '∅',
    forall: '∀', exists: '∃', nexists: '∄', neg: '¬', land: '∧', lor: '∨',
    ldots: '…', dots: '…', cdots: '⋯', vdots: '⋮', ddots: '⋱',
    therefore: '∴', because: '∵', angle: '∠', degree: '°', circ: '°',
    perp: '⊥', parallel: '∥', triangle: '△', square: '□',
    sin: 'sin', cos: 'cos', tan: 'tan', cot: 'cot', sec: 'sec', csc: 'csc',
    log: 'log', ln: 'ln', exp: 'exp', lim: 'lim', max: 'max', min: 'min', sup: 'sup', inf: 'inf',
    det: 'det', dim: 'dim', ker: 'ker', gcd: 'gcd', mod: 'mod', bmod: 'mod', pmod: 'mod',
    vert: '|', mid: ' | ', lvert: '|', rvert: '|', Vert: '‖', lVert: '‖', rVert: '‖',
    langle: '⟨', rangle: '⟩', lfloor: '⌊', rfloor: '⌋', lceil: '⌈', rceil: '⌉'
  };
  const SUP = {
    '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹',
    '+': '⁺', '-': '⁻', '−': '⁻', '=': '⁼', '(': '⁽', ')': '⁾',
    'n': 'ⁿ', 'i': 'ⁱ', 'x': 'ˣ', 'y': 'ʸ', 'k': 'ᵏ', 'T': 'ᵀ', 't': 'ᵗ'
  };
  const SUB = {
    '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉',
    '+': '₊', '-': '₋', '−': '₋', '=': '₌', '(': '₍', ')': '₎',
    'a': 'ₐ', 'e': 'ₑ', 'h': 'ₕ', 'i': 'ᵢ', 'j': 'ⱼ', 'k': 'ₖ', 'l': 'ₗ', 'm': 'ₘ',
    'n': 'ₙ', 'o': 'ₒ', 'p': 'ₚ', 'r': 'ᵣ', 's': 'ₛ', 't': 'ₜ', 'u': 'ᵤ', 'v': 'ᵥ', 'x': 'ₓ'
  };

  function readBraced(str, pos) {
    while (pos < str.length && /\s/.test(str[pos])) pos++;
    if (str[pos] !== '{') return null;
    let depth = 0;
    for (let i = pos; i < str.length; i++) {
      if (str[i] === '\\' && i + 1 < str.length) { i++; continue; }
      if (str[i] === '{') depth++;
      else if (str[i] === '}') {
        depth--;
        if (depth === 0) return { content: str.slice(pos + 1, i), next: i + 1 };
      }
    }
    return { content: str.slice(pos + 1), next: str.length };
  }

  function readArg(str, pos) {
    const b = readBraced(str, pos);
    if (b) return b;
    while (pos < str.length && /\s/.test(str[pos])) pos++;
    if (pos >= str.length) return null;
    if (str[pos] === '\\') {
      const m = str.slice(pos).match(/^\\[a-zA-Z]+|^\\./);
      if (m) return { content: m[0], next: pos + m[0].length };
    }
    return { content: str[pos], next: pos + 1 };
  }

  function toScript(val, map, prefix) {
    const v = val.trim();
    if (!v) return '';
    if ([...v].every(ch => ch in map)) return [...v].map(ch => map[ch]).join('');
    return prefix + (/^[A-Za-z0-9.]+$/.test(v) ? v : `(${v})`);
  }

  function wrapParen(x) {
    const t = x.trim();
    return /^(\d+(?:\.\d+)?|[A-Za-z\u0391-\u03C9][\u2070-\u209F\u00B2\u00B3\u00B9]*)$/.test(t) ? t : `(${t})`;
  }

  function latexToPlain(raw) {
    const s = (raw || '')
      .replace(/\\\{/g, '⦃').replace(/\\\}/g, '⦄')
      .replace(/\\\\\[\d+(?:\.\d+)?(?:pt|em|ex|mm)\]/g, '\\\\')
      .replace(/\\q?quad(?![a-zA-Z])/g, '   ')
      .replace(/\\(left|right|big|Big|bigg|Bigg|displaystyle|textstyle|limits|nolimits)(?![a-zA-Z])/g, '')
      .replace(/\\begin\{(pmatrix|bmatrix|vmatrix|Bmatrix|matrix|cases|aligned|align\*?|gather\*?|split|equation\*?|array)\}(?:\{[^}]*\})?/g, (_, env) => {
        if (env === 'cases') return '⦃ ';
        if (/matrix/.test(env)) return '[ ';
        return '';
      })
      .replace(/\\end\{(pmatrix|bmatrix|vmatrix|Bmatrix|matrix|cases|aligned|align\*?|gather\*?|split|equation\*?|array)\}/g, (_, env) =>
        /matrix/.test(env) ? ' ]' : '');

    let res = '';
    let i = 0;
    while (i < s.length) {
      const ch = s[i];
      if (ch === '\\') {
        const m = s.slice(i).match(/^\\([a-zA-Z]+)/);
        if (m) {
          const cmd = m[1];
          const next = i + m[0].length;
          if (cmd === 'frac' || cmd === 'dfrac' || cmd === 'tfrac') {
            const a = readArg(s, next);
            const b = a ? readArg(s, a.next) : null;
            if (a && b) { res += `${wrapParen(latexToPlain(a.content))}/${wrapParen(latexToPlain(b.content))}`; i = b.next; continue; }
          }
          if (cmd === 'binom' || cmd === 'dbinom') {
            const a = readArg(s, next);
            const b = a ? readArg(s, a.next) : null;
            if (a && b) { res += `C(${latexToPlain(a.content)}, ${latexToPlain(b.content)})`; i = b.next; continue; }
          }
          if (cmd === 'sqrt') {
            let cur = next, idx = '';
            while (cur < s.length && /\s/.test(s[cur])) cur++;
            if (s[cur] === '[') {
              const end = s.indexOf(']', cur);
              if (end > cur) { idx = s.slice(cur + 1, end).trim(); cur = end + 1; }
            }
            const a = readArg(s, cur);
            if (a) {
              res += (idx === '3' ? '∛' : idx === '4' ? '∜' : idx ? `${toScript(idx, SUP, '^')}√` : '√') + wrapParen(latexToPlain(a.content));
              i = a.next; continue;
            }
          }
          if (cmd === 'boxed') {
            const a = readArg(s, next);
            if (a) { res += `[ ${latexToPlain(a.content).trim()} ]`; i = a.next; continue; }
          }
          if (/^(text|textrm|textbf|textit|mathrm|mathbf|mathbb|mathcal|mathsf|operatorname)$/.test(cmd)) {
            const a = readArg(s, next);
            if (a) { res += latexToPlain(a.content); i = a.next; continue; }
          }
          if (cmd in SYM) { res += SYM[cmd]; i = next; continue; }
          res += cmd; i = next; continue;
        }
        if (s[i + 1] === '\\') { res += '\n'; i += 2; continue; }
        if (',;:! '.includes(s[i + 1])) { res += ' '; i += 2; continue; }
        if ('%$#&_'.includes(s[i + 1])) { res += s[i + 1]; i += 2; continue; }
        i++; continue;
      }
      if (ch === '^' || ch === '_') {
        const a = readArg(s, i + 1);
        if (a) { res += toScript(latexToPlain(a.content), ch === '^' ? SUP : SUB, ch); i = a.next; continue; }
      }
      if (ch === '&') { res += '  '; i++; continue; }
      if (ch === '{' || ch === '}') { i++; continue; }
      res += ch; i++;
    }
    return res.replace(/⦃/g, '{').replace(/⦄/g, '}').replace(/[ \t]{3,}/g, '  ').replace(/\n[ \t]+/g, '\n').trim();
  }

  function buildPlainDocument(src) {
    const { s, math } = extractParts(src);
    let text = s.replace(/@@M(\d+)@@/g, (_, i) => math[+i] ? latexToPlain(math[+i].tex) : '');
    text = text.replace(/((?:^\|.*\|\s*\n?)+)/gm, block => {
      const rows = block.trim().split('\n')
        .filter(r => !/^\|[\s:|-]+\|$/.test(r.trim()))
        .map(r => r.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim()));
      if (!rows.length) return block;
      const cols = Math.max(...rows.map(r => r.length));
      const widths = Array.from({ length: cols }, (_, ci) => Math.max(...rows.map(r => (r[ci] || '').length)));
      return rows.map((r, ri) => {
        const line = r.map((c, ci) => (c || '').padEnd(widths[ci])).join(' | ');
        return ri === 0 ? line + '\n' + widths.map(w => '─'.repeat(w)).join('─┼─') : line;
      }).join('\n') + '\n\n';
    });
    return text
      .replace(/!\[([^\]]*)\]\([^)]*\)/g, (_, alt) => `[Figure: ${alt || 'image'}]`)
      .replace(/^#{1,6}\s+(.*)$/gm, '$1')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/\*([^*\n]+)\*/g, '$1')
      .replace(/^>\s?/gm, '  │ ')
      .replace(/^---+$/gm, '────────────────────────')
      .trim();
  }

  /* Minimal offline Markdown fallback (used only if Marked fails to load) */
  function fallbackMarkdown(mdText) {
    const lines = mdText.replace(/\r\n/g, '\n').split('\n');
    let html = '', inUl = false, inOl = false, inCode = false, codeBuf = [];
    const closeLists = () => {
      if (inUl) { html += '</ul>'; inUl = false; }
      if (inOl) { html += '</ol>'; inOl = false; }
    };
    const inline = t => escHtml(t)
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*\n]+)\*/g, '<em>$1</em>')
      .replace(/!\[([^\]]*)\]\(([^)]+)\)/g, '<img alt="$1" src="$2">');

    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      if (/^```/.test(l)) {
        if (inCode) { html += '<pre><code>' + escHtml(codeBuf.join('\n')) + '</code></pre>'; codeBuf = []; inCode = false; }
        else { closeLists(); inCode = true; }
        continue;
      }
      if (inCode) { codeBuf.push(l); continue; }
      if (!l.trim()) { closeLists(); continue; }
      const h = l.match(/^(#{1,6})\s+(.*)$/);
      if (h) { closeLists(); html += `<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`; continue; }
      if (/^---+$/.test(l.trim())) { closeLists(); html += '<hr>'; continue; }
      if (/^>\s?/.test(l)) { closeLists(); html += `<blockquote>${inline(l.replace(/^>\s?/, ''))}</blockquote>`; continue; }
      if (/^\|.*\|$/.test(l.trim()) && i + 1 < lines.length && /^\|[\s:|-]+\|/.test(lines[i + 1].trim())) {
        closeLists();
        const splitRow = r => r.trim().slice(1, -1).split('|').map(c => inline(c.trim()));
        const head = splitRow(l);
        i += 2;
        const rows = [];
        while (i < lines.length && /^\|.*\|$/.test(lines[i].trim())) rows.push(splitRow(lines[i++]));
        i--;
        html += '<table><thead><tr>' + head.map(c => `<th>${c}</th>`).join('') + '</tr></thead><tbody>' +
          rows.map(r => '<tr>' + r.map(c => `<td>${c}</td>`).join('') + '</tr>').join('') + '</tbody></table>';
        continue;
      }
      if (/^[-*]\s+/.test(l)) {
        if (inOl) { html += '</ol>'; inOl = false; }
        if (!inUl) { html += '<ul>'; inUl = true; }
        html += `<li>${inline(l.replace(/^[-*]\s+/, ''))}</li>`;
        continue;
      }
      if (/^\d+\.\s+/.test(l)) {
        if (inUl) { html += '</ul>'; inUl = false; }
        if (!inOl) { html += '<ol>'; inOl = true; }
        html += `<li>${inline(l.replace(/^\d+\.\s+/, ''))}</li>`;
        continue;
      }
      closeLists();
      html += `<p>${inline(l)}</p>`;
    }
    closeLists();
    return html;
  }

  /* 8. MATH RENDERER (LRU-cached MathJax SVG, ZERO duplication)
     ------------------------------------------------------------------------ */
  function ensureMathJaxStyles() {
    if (store.render.svgStyleInjected) return;
    if (window.MathJax?.svgStylesheet && !$('mjx-style')) {
      const st = window.MathJax.svgStylesheet();
      st.id = 'mjx-style';
      document.head.append(st);
      store.render.svgStyleInjected = true;
    }
  }

  function updateMathStatus(status, label) {
    store.render.mathStatus = status;
    dom.mathStatusBtn.textContent = label;
    dom.mathStatusBtn.classList.toggle('is-error', status === 'error');
  }

  function fallbackMathHtml(item) {
    const readable = escHtml(latexToPlain(item.tex));
    return item.d
      ? `<span class="math-block${item.boxed ? ' is-boxed' : ''}"><span class="fallback-math">${readable}</span></span>`
      : `<span class="fallback-math inline">${readable}</span>`;
  }

  function formatMathErrorHtml(item, errMsg = 'Invalid LaTeX') {
    const raw = escHtml(item.tex);
    const msg = escHtml(errMsg);
    if (item.d) {
      return `<span class="math-block is-error"><span class="math-error is-display" title="LaTeX error: ${msg}"><span class="math-error-tag">LaTeX error</span><code>${raw}</code><span class="math-error-msg">${msg}</span></span></span>`;
    }
    return `<code class="math-error is-inline" title="LaTeX error: ${msg}">${raw}</code>`;
  }

  async function renderMathItem(item) {
    // Safety net: fix any single-backslash \[4pt] / \[0.5em] spacing breaks inside math environments
    let tex = item.tex.replace(
      /(?<!\\)\\\[\s*(-?\d+(?:\.\d+)?\s*(?:pt|em|ex|mm|cm|in|pc|bp|dd|cc|sp|px))\s*\]/gi,
      '\\\\[$1]'
    );
    let useBox = false;
    if (item.d && /^\\boxed\s*\{[\s\S]*\}$/.test(tex)) {
      const inner = readBraced(tex, tex.indexOf('{'));
      if (inner && inner.next === tex.length) {
        tex = inner.content.trim();
        useBox = true;
      }
    }
    const cacheKey = `${item.d ? 'D' : 'I'}:${useBox ? 'B' : 'N'}:${tex}`;
    const cached = cacheGet(cacheKey);
    if (cached !== undefined) return cached;

    if (!window.MathJax?.tex2svgPromise) {
      return fallbackMathHtml(item);
    }

    try {
      const node = await window.MathJax.tex2svgPromise(tex, { display: item.d });
      // Replace MathJax merror SVG boxes (which render as solid black rects in PDF capture)
      // with readable raw source clearly marked as an error across preview, PDF, and print.
      const merror = node.querySelector('[data-mml-node="merror"]');
      if (merror) {
        const errMsg = merror.getAttribute('data-mjx-error') || 'Invalid LaTeX';
        const errHtml = formatMathErrorHtml(item, errMsg);
        cacheSet(cacheKey, errHtml);
        return errHtml;
      }
      // Strictly strip assistive MathML & links so equations NEVER duplicate
      node.querySelectorAll('mjx-assistive-mml').forEach(el => el.remove());
      node.querySelectorAll('a').forEach(a => {
        a.removeAttribute('href');
        a.removeAttribute('xlink:href');
      });
      const svg = node.querySelector('svg');
      if (svg) {
        svg.setAttribute('role', 'img');
        svg.setAttribute('aria-label', latexToPlain(tex));
      }
      const html = item.d
        ? `<span class="math-block${useBox ? ' is-boxed' : ''}">${node.outerHTML}</span>`
        : node.outerHTML;
      cacheSet(cacheKey, html);
      return html;
    } catch (err) {
      return formatMathErrorHtml(item, err?.message || 'Invalid LaTeX');
    }
  }

  /* 9. DOCUMENT COMPOSER (book boxes, tables, figures, empty state)
     ------------------------------------------------------------------------ */
  const BOX_RULES = [
    { re: /^(definition)\s*[:.]\s*/i, kind: 'definition' },
    { re: /^(theorem|lemma|corollary|proposition|key result|important)\s*[:.]\s*/i, kind: 'theorem' },
    { re: /^(worked example|example)\s*[:.]\s*/i, kind: 'example' },
    { re: /^(note|remark)\s*[:.]\s*/i, kind: 'note' }
  ];

  function composeBook(container) {
    // 1. Convert textbook label paragraphs into restrained .book-box elements
    [...container.querySelectorAll('p')].forEach(p => {
      if (p.closest('.book-box, blockquote, td, th')) return;
      const first = p.firstElementChild;
      if (!first || first.tagName !== 'STRONG') return;
      // Ensure the strong element is at the start of the paragraph
      const leadText = p.firstChild === first ? first.textContent.trim() : '';
      if (!leadText) return;
      const rule = BOX_RULES.find(r => r.re.test(leadText));
      if (!rule) return;

      const labelText = leadText.replace(/\s*[:.]\s*$/, '');
      const box = document.createElement('div');
      box.className = `book-box kind-${rule.kind}`;
      const badge = document.createElement('span');
      badge.className = 'book-box-label';
      badge.textContent = labelText + ':';
      first.replaceWith(badge);
      p.parentNode.insertBefore(box, p);
      box.appendChild(p);
      p.style.margin = '0';
    });

    // 2. Wrap tables for clean overflow & header grouping
    container.querySelectorAll('table').forEach(tbl => {
      if (tbl.parentElement?.classList.contains('paper-table-wrap')) return;
      const wrap = document.createElement('div');
      wrap.className = 'paper-table-wrap';
      tbl.parentNode.insertBefore(wrap, tbl);
      wrap.appendChild(tbl);
    });

    // 3. Label code blocks if language class present
    container.querySelectorAll('pre > code').forEach(code => {
      const m = (code.className || '').match(/language-([\w-]+)/);
      if (m && !code.parentElement.querySelector('.code-lang')) {
        const lang = document.createElement('span');
        lang.className = 'code-lang';
        lang.textContent = m[1];
        code.parentElement.insertBefore(lang, code);
      }
    });

    // 4. Resolve attached images & wrap with semantic <figure>/<figcaption>
    container.querySelectorAll('img').forEach(img => {
      const srcAttr = img.getAttribute('src') || '';
      const alt = img.getAttribute('alt') || '';
      const idMatch = srcAttr.match(/^#(img_[a-zA-Z0-9_]+)$/);
      if (idMatch) {
        const asset = store.assets.map.get(idMatch[1]);
        if (asset) {
          img.src = asset.dataUrl;
          img.alt = alt || asset.name;
        } else {
          const miss = document.createElement('span');
          miss.className = 'img-missing';
          miss.textContent = `[Missing image: ${alt || idMatch[1]}]`;
          img.replaceWith(miss);
          return;
        }
      } else if (!srcAttr.startsWith('data:image/') && !srcAttr.startsWith('http://') && !srcAttr.startsWith('https://')) {
        const miss = document.createElement('span');
        miss.className = 'img-missing';
        miss.textContent = `[Image unavailable offline: ${alt || 'figure'}]`;
        img.replaceWith(miss);
        return;
      }

      if (img.parentElement?.tagName === 'P' && img.parentElement.childNodes.length === 1) {
        const fig = document.createElement('figure');
        fig.className = 'doc-figure';
        const p = img.parentElement;
        p.replaceWith(fig);
        fig.appendChild(img);
        if (alt && alt !== 'image' && alt !== 'figure' && alt !== 'graph') {
          const cap = document.createElement('figcaption');
          cap.textContent = alt;
          fig.appendChild(cap);
        }
      }
    });

    // File name stays strictly on the file/PDF metadata — never overwrite/prepend inside document body
  }

  /* 10. PREVIEW PIPELINE (generation-guarded, instant CSS-only updates)
     ------------------------------------------------------------------------ */
  function getPageSpec() {
    const base = CONFIG.pageSizes[store.settings.pageSize] || CONFIG.pageSizes.A4;
    const isLand = store.settings.orientation === 'landscape';
    return {
      name: store.settings.pageSize,
      orientation: store.settings.orientation,
      mm: isLand ? [base.mm[1], base.mm[0]] : [base.mm[0], base.mm[1]],
      px: isLand ? [base.px[1], base.px[0]] : [base.px[0], base.px[1]]
    };
  }

  function applyDocumentAppearance() {
    const spec = getPageSpec();
    dom.out.className = `paper ${store.settings.theme}${store.settings.viewMode === 'plain' ? ' plain-mode' : ''}`;
    dom.app.dataset.paperTheme = store.settings.theme;
    dom.out.style.setProperty('--paper-w', `${spec.px[0]}px`);
    dom.out.style.setProperty('--paper-min-h', `${Math.min(spec.px[1], 1123)}px`);
    dom.out.style.setProperty('--paper-fs', `${store.settings.fontSize}px`);
    document.querySelector('.paper-meta-strip')?.style.setProperty('--paper-w', `${spec.px[0]}px`);

    const themeLabel = CONFIG.themeLabels[store.settings.theme] || 'Classic';
    const orientLabel = spec.orientation === 'landscape' ? 'Landscape' : 'Portrait';
    dom.paperSpecLabel.textContent = `${themeLabel} · ${spec.name} ${orientLabel} · ${store.settings.fontSize} px`;

    // Sync controls
    dom.themeSelect.value = store.settings.theme;
    dom.fsMenuBtn.textContent = String(store.settings.fontSize);
    dom.fsSlider.value = String(store.settings.fontSize);
    dom.fsPopoverVal.textContent = `${store.settings.fontSize} px`;
    dom.fsDec.disabled = store.settings.fontSize <= CONFIG.fontMin;
    dom.fsInc.disabled = store.settings.fontSize >= CONFIG.fontMax;
    dom.pageSize.value = store.settings.pageSize;
    document.querySelectorAll('[data-orient]').forEach(btn =>
      btn.setAttribute('aria-pressed', String(btn.dataset.orient === store.settings.orientation)));
    document.querySelectorAll('[data-view-mode]').forEach(btn =>
      btn.setAttribute('aria-pressed', String(btn.dataset.viewMode === store.settings.viewMode)));

    // Print page background CSS var & dynamic @page rule
    const bgMap = {
      'classic': '#F8F4EA', 'dark-classic': '#000000', 'essential': '#FFFFFF',
      'sepia': '#F3E7CE', 'graph': '#F9FBFC', 'sage': '#EDF3EC'
    };
    const printBg = bgMap[store.settings.theme] || '#FFFFFF';
    document.documentElement.style.setProperty('--print-page-bg', printBg);
    syncDynamicPrintPage(spec, printBg);

    requestAnimationFrame(updatePageEstimate);
  }

  function syncDynamicPrintPage(spec, printBg) {
    let styleEl = document.getElementById('dynamic-print-page');
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'dynamic-print-page';
      document.head.append(styleEl);
    }
    const [mmW, mmH] = spec.mm;
    const isGraph = store.settings.theme === 'graph' && printBg === '#F9FBFC';
    const graphBg = isGraph
      ? `background-image: linear-gradient(to right, rgba(45, 95, 138, 0.095) 1px, transparent 1px), linear-gradient(to bottom, rgba(45, 95, 138, 0.095) 1px, transparent 1px) !important; background-size: 20px 20px !important;`
      : 'background-image: none !important;';
    styleEl.textContent = `
      @page {
        size: ${mmW}mm ${mmH}mm;
        margin: 12mm;
        background-color: ${printBg};
        ${isGraph ? `background-image: linear-gradient(to right, rgba(45, 95, 138, 0.095) 1px, transparent 1px), linear-gradient(to bottom, rgba(45, 95, 138, 0.095) 1px, transparent 1px); background-size: 20px 20px;` : ''}
      }
      @media print {
        html, body, #app, #ws-body, #split-container, #preview-pane, #paper-scroll {
          background-color: ${printBg} !important;
          ${graphBg}
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
        }
      }
    `;
  }

  function updateStats(src, mathCount, tableCount) {
    const trimmed = src.trim();
    const words = trimmed ? trimmed.split(/\s+/).length : 0;
    const chars = src.length;
    store.render.mathCount = mathCount;
    store.render.tableCount = tableCount;
    dom.statLine.innerHTML =
      `<strong>${words.toLocaleString()}</strong> word${words === 1 ? '' : 's'} · ` +
      `<strong>${chars.toLocaleString()}</strong> char${chars === 1 ? '' : 's'} · ` +
      `<strong>${mathCount}</strong> eq`;
  }

  function updatePageEstimate() {
    const spec = getPageSpec();
    const usableH = spec.px[1] - 96;
    const pages = Math.max(1, Math.ceil(dom.out.scrollHeight / Math.max(1, usableH)));
    store.render.estPages = pages;
    dom.paperPagesLabel.textContent = `~${pages} page${pages === 1 ? '' : 's'}`;
  }

  function formatRelativeTime(ts) {
    if (!ts) return '';
    const diff = Math.max(0, Date.now() - ts);
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    const days = Math.floor(hrs / 24);
    if (days < 7) return `${days}d ago`;
    return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  }

  function updateExportAvailability() {
    const empty = !store.editor.source.trim();
    const busy = ['preparing', 'rendering', 'building', 'downloading'].includes(store.exportState.phase);
    if (dom.paperPagesLabel) dom.paperPagesLabel.hidden = empty;
    const emBtn = $('export-menu-btn');
    if (emBtn) {
      emBtn.disabled = empty || busy;
      emBtn.title = empty ? 'Add some text to export' : 'Export or print document';
    }
    if (dom.pdfBtn) dom.pdfBtn.disabled = empty || busy;
    ['export-png-btn', 'export-jpg-btn', 'print-btn', 'copy-btn'].forEach(id => {
      const el = $(id);
      if (el) el.disabled = empty || busy;
    });
  }

  function renderEmptyState() {
    const empty = document.createElement('div');
    empty.className = 'paper-empty';
    empty.innerHTML = `
      <h2>Your thoughts, composed.</h2>
      <p>Paste a conversation to begin. Equations, tables and images will appear here.</p>
      <button type="button" class="empty-sample-btn" id="empty-sample-btn">Try a sample</button>`;
    dom.out.replaceChildren(empty);
    empty.querySelector('#empty-sample-btn')?.addEventListener('click', loadSampleDocument);
    dom.paperPagesLabel.textContent = '';
    dom.paperPagesLabel.hidden = true;
    updateExportAvailability();
  }

  async function renderDocument() {
    const seq = ++store.render.seq;
    const src = store.editor.source;
    applyDocumentAppearance();

    if (!src.trim()) {
      updateStats('', 0, 0);
      renderEmptyState();
      return;
    }
    updateExportAvailability();

    const { s, math } = extractParts(src, { preserveBlankLines: store.settings.viewMode !== 'plain' });
    const tables = (src.match(/^\|[\s:|-]+\|$/gm) || []).length;
    updateStats(src, math.length, tables);

    if (store.settings.viewMode === 'plain') {
      const plainText = buildPlainDocument(src);
      const badge = document.createElement('div');
      badge.className = 'plain-badge';
      badge.textContent = 'Plain Text View';
      const nodes = [badge];
      const chunks = plainText.split(/(\n+)/);
      let prose = '';
      const flush = () => {
        if (!prose) return;
        const pre = document.createElement('pre');
        pre.className = 'plain-doc';
        pre.textContent = prose.replace(/^\n+|\n+$/g, '');
        if (pre.textContent) nodes.push(pre);
        prose = '';
      };
      // Keep table blocks styled separately while preserving exact blank-line runs in prose
      const rawLines = plainText.split('\n');
      let ti = 0;
      while (ti < rawLines.length) {
        if (/─┼─/.test(rawLines[ti + 1] || '')) {
          flush();
          const tLines = [];
          while (ti < rawLines.length && rawLines[ti].trim()) tLines.push(rawLines[ti++]);
          const tbl = document.createElement('pre');
          tbl.className = 'plain-table';
          tbl.textContent = tLines.join('\n');
          nodes.push(tbl);
          continue;
        }
        prose += rawLines[ti++] + '\n';
      }
      flush();
      requestAnimationFrame(() => {
        if (seq !== store.render.seq) return;
        dom.out.replaceChildren(...nodes);
        updatePageEstimate();
      });
      return;
    }

    // Markdown parse + sanitize
    const parsedHtml = window.marked?.parse
      ? window.marked.parse(s, { breaks: true, gfm: true })
      : fallbackMarkdown(s);

    const safeHtml = window.DOMPurify?.sanitize
      ? window.DOMPurify.sanitize(parsedHtml, {
          FORBID_TAGS: ['style', 'form', 'input', 'button', 'script', 'iframe', 'object', 'embed'],
          FORBID_ATTR: ['style', 'onerror', 'onload', 'onclick', 'onmouseover']
        })
      : parsedHtml;

    // Render all equations (LRU cached)
    if (window.MathJax?.startup?.promise) {
      try {
        await window.MathJax.startup.promise;
        ensureMathJaxStyles();
        updateMathStatus('ready', 'Math ready');
      } catch {
        updateMathStatus('error', 'Math unavailable · Retry');
      }
    }

    const renderedMath = await Promise.all(math.map(item => renderMathItem(item)));
    if (seq !== store.render.seq) return;

    const finalHtml = safeHtml
      .replace(/<p>\s*@@PF_BR@@\s*<\/p>/g, '<div class="pf-blank-line" aria-hidden="true"></div>')
      .replace(/@@PF_BR@@/g, '<div class="pf-blank-line" aria-hidden="true"></div>')
      .replace(/@@M(\d+)@@/g, (_, idx) => renderedMath[+idx] || '');
    const holder = document.createElement('div');
    holder.innerHTML = finalHtml;
    composeBook(holder);

    requestAnimationFrame(() => {
      if (seq !== store.render.seq) return;
      dom.out.replaceChildren(...holder.childNodes);
      updatePageEstimate();
    });
  }

  let renderTimer;
  function scheduleRender() {
    clearTimeout(renderTimer);
    renderTimer = setTimeout(renderDocument, CONFIG.renderDebounceMs);
  }

  /* 11. EXPORT ENGINE (Vector CDP PDF + Paginated Client PDF + PNG/JPEG + Print)
     ------------------------------------------------------------------------ */
  function safeFilename(ext) {
    const raw = store.editor.title.trim() || 'plainform-document';
    const clean = raw
      .replace(/[<>:"/\\|?*\x00-\x1F—–]+/g, '-')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^[-.\s]+|[-.\s]+$/g, '')
      .slice(0, 96) || 'plainform-document';
    return ext ? `${clean}.${ext}` : clean;
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  async function validatePdfBlob(blob) {
    if (!blob || blob.size < 100) return false;
    const head = new Uint8Array(await blob.slice(0, 5).arrayBuffer());
    return String.fromCharCode(...head) === '%PDF-';
  }

  function setExportPhase(phase, buttonLabel = null) {
    store.exportState.phase = phase;
    const busy = ['preparing', 'rendering', 'building', 'downloading'].includes(phase);
    const emBtn = $('export-menu-btn');
    const emLabel = emBtn?.querySelector('span');
    if (emLabel) emLabel.textContent = busy && buttonLabel ? buttonLabel : 'Export';
    if (dom.pdfBtn) {
      const pdfLabel = dom.pdfBtn.querySelector('span');
      if (pdfLabel) pdfLabel.textContent = busy && buttonLabel ? buttonLabel : 'Image PDF';
    }
    updateExportAvailability();
  }

  async function probeVectorServer() {
    if (location.protocol === 'file:') return;
    if (!['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)) return;
    try {
      const res = await fetch('/api/health', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      if (data?.ok && data?.vectorPdf) {
        store.exportState.vectorAvailable = true;
        store.exportState.browserName = data.browser || 'Chromium';
      }
    } catch {}
  }

  /* Build self-contained HTML for Vector CDP PDF rendering */
  function buildVectorExportHtml() {
    const spec = getPageSpec();
    const theme = store.settings.theme;
    const palettes = {
      'classic': { bg: '#F8F4EA', ink: '#24211C' },
      'dark-classic': { bg: '#000000', ink: '#E8E6E1' },
      'essential': { bg: '#FFFFFF', ink: '#111111' },
      'sepia': { bg: '#F3E7CE', ink: '#2F2418' },
      'graph': { bg: '#F9FBFC', ink: '#18222C' },
      'sage': { bg: '#EDF3EC', ink: '#1E2B21' }
    };
    const pal = palettes[theme] || palettes.classic;
    const stylesText = [...document.querySelectorAll('style')].map(s => s.textContent).join('\n');
    const styleHref = new URL('styles.css', location.href).href;

    const clone = dom.out.cloneNode(true);
    clone.removeAttribute('id');
    clone.querySelectorAll('mjx-assistive-mml').forEach(el => el.remove());

    return {
      bg: pal.bg,
      ink: pal.ink,
      html: `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&family=Literata:ital,opsz,wght@0,7..72,400;0,7..72,600;0,7..72,700;1,7..72,400&display=swap" rel="stylesheet">
<link rel="stylesheet" href="${styleHref}">
<style>
${stylesText}
@page {
  size: ${spec.mm[0]}mm ${spec.mm[1]}mm;
  margin: 13.2mm 12.2mm 14.8mm 12.2mm;
  background: ${pal.bg};
}
html, body {
  background: ${pal.bg} !important;
  color: ${pal.ink} !important;
  margin: 0 !important;
  padding: 0 !important;
  min-height: 0 !important;
  -webkit-print-color-adjust: exact !important;
  print-color-adjust: exact !important;
}
.paper {
  max-width: none !important;
  width: 100% !important;
  min-height: 0 !important;
  padding: 0 !important;
  margin: 0 !important;
  box-shadow: none !important;
  border-radius: 0 !important;
  font-size: ${store.settings.fontSize}px !important;
}
.paper h1, .paper h2, .paper h3, .paper h4 { break-after: avoid; page-break-after: avoid; }
.paper .math-block, .paper .book-box, .paper blockquote, .paper pre, .paper tr, .paper figure {
  break-inside: avoid;
  page-break-inside: avoid;
}
.paper thead { display: table-header-group; }
</style>
</head>
<body class="export-body">
${clone.outerHTML}
</body>
</html>`
    };
  }

  /* CRITICAL FIX for html2canvas equation duplication:
     Convert every MathJax <mjx-container> SVG into a crisp, explicit-pixel,
     single-layer high-DPI PNG <img> with explicit hex fill/stroke colors.
     This completely eliminates the double/ghosted math bug in client PDFs. */
  async function rasterizeMathSvgsForClone(container, colorHex) {
    const containers = [...container.querySelectorAll('mjx-container')];
    const rasterCache = new Map();
    await Promise.all(containers.map(async mjx => {
      // Always strip hidden MathML accessibility layer before raster capture
      mjx.querySelectorAll('mjx-assistive-mml').forEach(el => el.remove());
      const svg = mjx.querySelector('svg');
      if (!svg) return;

      const rect = svg.getBoundingClientRect();
      const widthPx = Math.max(4, Math.ceil(rect.width || 20));
      const heightPx = Math.max(4, Math.ceil(rect.height || 16));
      const isDisplay = mjx.getAttribute('display') === 'true';

      const svgClone = svg.cloneNode(true);
      svgClone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      svgClone.setAttribute('width', String(widthPx));
      svgClone.setAttribute('height', String(heightPx));
      svgClone.style.color = colorHex;
      svgClone.style.fill = colorHex;
      svgClone.style.stroke = 'none';
      svgClone.style.verticalAlign = 'middle';

      svgClone.querySelectorAll('[fill="currentColor"]').forEach(el => el.setAttribute('fill', colorHex));
      svgClone.querySelectorAll('[stroke="currentColor"]').forEach(el => el.setAttribute('stroke', colorHex));
      svgClone.querySelectorAll('g[stroke="currentColor"]').forEach(el => el.setAttribute('stroke', colorHex));
      const rawXml = new XMLSerializer().serializeToString(svgClone).replace(/currentColor/g, colorHex);

      let dataUrl = rasterCache.get(rawXml);
      if (!dataUrl) {
        const dpr = 2.5;
        dataUrl = await new Promise(resolve => {
          const image = new Image();
          image.onload = () => {
            const canvas = document.createElement('canvas');
            canvas.width = Math.ceil(widthPx * dpr);
            canvas.height = Math.ceil(heightPx * dpr);
            canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
            resolve(canvas.toDataURL('image/png'));
          };
          image.onerror = () => resolve(null);
          image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(rawXml);
        });
        if (dataUrl) rasterCache.set(rawXml, dataUrl);
      }

      if (dataUrl) {
        const outImg = document.createElement('img');
        outImg.src = dataUrl;
        outImg.alt = svg.getAttribute('aria-label') || 'equation';
        outImg.className = isDisplay ? 'mjx-raster-display' : 'mjx-raster-inline';
        outImg.style.cssText = isDisplay
          ? `display:block;margin:0 auto;border:0;border-radius:0;width:${widthPx}px;height:${heightPx}px;max-width:100%;object-fit:contain;`
          : `display:inline-block;vertical-align:-0.2em;border:0;border-radius:0;margin:0 1px;width:${widthPx}px;height:${heightPx}px;`;
        mjx.replaceWith(outImg);
      }
    }));
  }

  /* Smart Client-Side DOM Pagination Engine (real live-measured pages,
     zero orphan headings, intact equations/boxes/rows, repeated table <thead>) */
  function buildPaginatedSheets(sourceClone, spec, bg, ink, sandbox) {
    const [pageW, pageH] = spec.px;
    const padX = Math.round(pageW * 0.062);
    const padY = Math.round(pageH * 0.044);
    const footerH = 26;
    const maxBodyH = pageH - padY * 2 - footerH;
    const contentW = pageW - padX * 2;

    const createSheet = () => {
      const sheet = document.createElement('div');
      sheet.className = `paper ${store.settings.theme} pdf-page-sheet`;
      sheet.style.cssText = `
        width:${pageW}px;height:${pageH}px;min-height:${pageH}px;max-width:${pageW}px;
        padding:${padY}px ${padX}px ${Math.max(12, padY - 6)}px ${padX}px;
        background-color:${bg};color:${ink};font-size:${store.settings.fontSize}px;
      `;
      if (store.settings.theme === 'dark-classic') {
        sheet.style.border = '1px solid #6B5A36';
      }
      if (store.settings.theme === 'graph') {
        sheet.style.backgroundImage = 'linear-gradient(to right, rgba(45, 95, 138, 0.095) 1px, transparent 1px), linear-gradient(to bottom, rgba(45, 95, 138, 0.095) 1px, transparent 1px)';
        sheet.style.backgroundSize = '20px 20px';
      }
      const body = document.createElement('div');
      body.className = 'pdf-page-content';
      body.style.width = `${contentW}px`;
      sheet.append(body);
      // CRITICAL: mount in live sandbox BEFORE measuring scrollHeight!
      if (sandbox) sandbox.append(sheet);
      return { sheet, body };
    };

    const sheets = [];
    let current = createSheet();
    sheets.push(current);

    const overflowed = () => current.body.getBoundingClientRect().height > maxBodyH + 1;
    const newPage = () => {
      current = createSheet();
      sheets.push(current);
    };

    // Scale down any oversized wide equation, table or image so nothing ever clips
    sourceClone.querySelectorAll('.math-block, pre, figure.doc-figure').forEach(el => {
      el.style.overflow = 'visible';
    });

    const blocks = [...sourceClone.childNodes].filter(n =>
      n.nodeType === 1 || (n.nodeType === 3 && n.textContent.trim()));

    const isHeading = el => el?.nodeType === 1 && /^H[1-4]$/.test(el.tagName);

    for (let idx = 0; idx < blocks.length; idx++) {
      const node = blocks[idx];

      // Handle table splitting with repeated <thead>
      if (node.nodeType === 1 && node.classList.contains('paper-table-wrap')) {
        const tbl = node.querySelector('table');
        const rows = tbl ? [...tbl.querySelectorAll('tbody tr')] : [];
        if (tbl && rows.length > 0) {
          current.body.append(node);
          if (!overflowed()) continue;
          node.remove();

          const thead = tbl.querySelector('thead');
          const makePartTable = () => {
            const w = document.createElement('div');
            w.className = 'paper-table-wrap';
            const t = document.createElement('table');
            if (thead) t.append(thead.cloneNode(true));
            const tb = document.createElement('tbody');
            t.append(tb);
            w.append(t);
            return { wrap: w, tbody: tb };
          };

          let part = makePartTable();
          current.body.append(part.wrap);

          for (const row of rows) {
            part.tbody.append(row);
            if (overflowed()) {
              row.remove();
              if (part.tbody.children.length === 0) {
                part.wrap.remove();
                if (current.body.children.length > 0) newPage();
                part = makePartTable();
                current.body.append(part.wrap);
                part.tbody.append(row);
              } else {
                newPage();
                part = makePartTable();
                current.body.append(part.wrap);
                part.tbody.append(row);
              }
            }
          }
          continue;
        }
      }

      // Handle list splitting by <li>
      if (node.nodeType === 1 && (node.tagName === 'UL' || node.tagName === 'OL')) {
        current.body.append(node);
        if (!overflowed()) continue;
        node.remove();

        const items = [...node.children];
        let startNum = Number(node.getAttribute('start') || 1);
        const makeList = () => {
          const l = document.createElement(node.tagName);
          if (node.tagName === 'OL') l.setAttribute('start', String(startNum));
          return l;
        };
        let listEl = makeList();
        current.body.append(listEl);

        for (const li of items) {
          listEl.append(li);
          if (overflowed()) {
            li.remove();
            if (listEl.children.length === 0) {
              listEl.remove();
              if (current.body.children.length > 0) newPage();
              listEl = makeList();
              current.body.append(listEl);
              listEl.append(li);
            } else {
              newPage();
              listEl = makeList();
              current.body.append(listEl);
              listEl.append(li);
            }
          }
          startNum++;
        }
        continue;
      }

      // Never leave blank-line spacers sitting at the top of a new PDF page
      if (node.nodeType === 1 && node.classList.contains('pf-blank-line') && current.body.children.length === 0) {
        continue;
      }

      // Standard block + orphan heading guard
      current.body.append(node);
      if (overflowed() && current.body.children.length > 1) {
        node.remove();
        newPage();
        current.body.append(node);
        continue;
      }

      // Keep heading glued with its next block!
      if (isHeading(node) && idx + 1 < blocks.length) {
        const peek = blocks[idx + 1].cloneNode(true);
        current.body.append(peek);
        const wouldOrphan = overflowed();
        peek.remove();
        if (wouldOrphan && current.body.children.length > 1) {
          node.remove();
          newPage();
          current.body.append(node);
        }
      }
    }

    // Add subtle theme-matched page footers
    const total = sheets.length;
    const footerTitle = store.editor.title.trim();
    sheets.forEach(({ sheet }, i) => {
      const foot = document.createElement('div');
      foot.className = 'pdf-page-footer';
      const left = document.createElement('span');
      left.textContent = footerTitle;
      left.style.cssText = 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:75%;';
      const right = document.createElement('span');
      right.textContent = `${i + 1} / ${total}`;
      foot.append(left, right);
      sheet.append(foot);
    });

    return sheets.map(s => s.sheet);
  }

  async function renderClientPaginatedCanvases(scale = null, onProgress = null) {
    if (!window.html2canvas) {
      throw new Error('Image capture engine (html2canvas) is not loaded.');
    }
    await document.fonts?.ready;
    const spec = getPageSpec();
    const [pageW, pageH] = spec.px;
    // Adaptive crisp scale capped cleanly (~1550px wide) so A3/Landscape never explodes into 20M+ px
    const effectiveScale = scale ?? Math.max(1.25, Math.min(1.75, 1550 / pageW));
    const computed = getComputedStyle(dom.out);
    const bg = computed.backgroundColor;
    const ink = computed.color;
    const inkHex = rgbToHex(ink);
    const bgHex = rgbToHex(bg);

    const sandbox = document.createElement('div');
    sandbox.style.cssText = `position:fixed;left:-20000px;top:0;width:${pageW}px;pointer-events:none;z-index:-1;background:${bgHex};`;
    document.body.append(sandbox);

    // Elements completely irrelevant to the export sheet — skipping them gives a ~40× html2canvas speedup!
    const SKIP_IDS = new Set([
      'cover', 'app', 'toast-region', 'intro-veil', 'mjx-style',
      'shortcuts-dialog', 'privacy-dialog', 'confirm-dialog', 'rail-backdrop'
    ]);
    const ignoreElements = el => SKIP_IDS.has(el.id);

    try {
      const clone = dom.out.cloneNode(true);
      clone.removeAttribute('id');
      clone.style.cssText = `
        width:${pageW - Math.round(pageW * 0.062) * 2}px;
        max-width:${pageW - Math.round(pageW * 0.062) * 2}px;
        min-height:0;padding:0;margin:0;box-shadow:none;border-radius:0;
        background:${bgHex};color:${inkHex};font-size:${store.settings.fontSize}px;
      `;
      sandbox.append(clone);

      // Wait for embedded images
      await Promise.all([...clone.querySelectorAll('img')].map(img =>
        img.complete ? Promise.resolve() : new Promise(r => { img.onload = r; img.onerror = r; })));

      // CRITICAL: Pre-rasterize MathJax SVGs cleanly (zero duplication, parallel & cached!)
      await rasterizeMathSvgsForClone(clone, inkHex);

      // Scale down genuinely oversized equations/images cleanly
      const maxW = pageW - Math.round(pageW * 0.062) * 2 - 4;
      clone.querySelectorAll('img.mjx-raster-display').forEach(im => {
        const w = parseFloat(im.style.width) || 0;
        const h = parseFloat(im.style.height) || 0;
        if (w > maxW && w > 0) {
          const r = maxW / w;
          im.style.width = `${Math.floor(w * r)}px`;
          im.style.height = `${Math.floor(h * r)}px`;
        }
      });

      const sheets = buildPaginatedSheets(clone, spec, bgHex, inkHex, sandbox);
      clone.remove();
      // Detach all sheets while capturing one cleanly at a time
      sheets.forEach(s => s.remove());

      const canvases = [];
      for (let i = 0; i < sheets.length; i++) {
        if (typeof onProgress === 'function') onProgress(i + 1, sheets.length);
        sandbox.append(sheets[i]);
        const canvas = await window.html2canvas(sheets[i], {
          scale: effectiveScale,
          backgroundColor: bgHex,
          useCORS: true,
          logging: false,
          removeContainer: true,
          ignoreElements,
          width: pageW,
          height: pageH,
          windowWidth: pageW,
          windowHeight: pageH
        });
        canvases.push(canvas);
        sheets[i].remove();
        // Yield briefly so button progress updates smoothly
        await new Promise(r => setTimeout(r, 0));
      }
      return { canvases, spec, bgHex };
    } finally {
      sandbox.remove();
    }
  }

  function rgbToHex(rgb) {
    if (!rgb) return '#000000';
    if (rgb.startsWith('#')) return rgb;
    const m = rgb.match(/\d+/g);
    if (!m || m.length < 3) return '#000000';
    return '#' + m.slice(0, 3).map(v => Number(v).toString(16).padStart(2, '0')).join('');
  }

  async function exportPDF() {
    if (store.exportState.phase !== 'idle' && store.exportState.phase !== 'success' && store.exportState.phase !== 'error') {
      return;
    }
    if (!store.editor.source.trim()) {
      notify('Paste or write some content before exporting a PDF.', { variant: 'error' });
      return;
    }

    const filename = safeFilename('pdf');
    setExportPhase('preparing', 'Preparing…');

    try {
      // Ensure latest render is committed before export
      if (renderTimer) {
        clearTimeout(renderTimer);
        renderTimer = null;
        await renderDocument();
      }

      // Engine A: Native Vector PDF (when served via node server.mjs)
      if (store.exportState.vectorAvailable) {
        setExportPhase('building', 'Vector PDF…');
        const payload = buildVectorExportHtml();
        const res = await fetch('/api/export-pdf', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            html: payload.html,
            bg: payload.bg,
            ink: payload.ink,
            title: store.editor.title.trim(),
            pageSize: store.settings.pageSize,
            landscape: store.settings.orientation === 'landscape',
            filename
          })
        });
        if (!res.ok) {
          const errJson = await res.json().catch(() => ({}));
          throw new Error(errJson.error || `Server returned HTTP ${res.status}`);
        }
        const blob = await res.blob();
        if (!(await validatePdfBlob(blob))) {
          throw new Error('Vector engine returned an invalid PDF file.');
        }
        setExportPhase('downloading', 'Saving…');
        downloadBlob(blob, filename);
        setExportPhase('success', 'PDF');
        notify(`Downloaded vector PDF: ${filename}`, { variant: 'accent' });
        return;
      }

      // Engine B: Faithful Paginated Client-Side PDF (standalone / offline)
      if (!window.jspdf?.jsPDF || !window.html2canvas) {
        throw new Error('PDF export libraries could not load. Check your connection or reload the page.');
      }

      setExportPhase('rendering', 'Preparing…');
      // ~40× faster html2canvas (skips #cover/#app/#mjx-style) + adaptive crisp scale + JPEG 0.94
      const { canvases, spec } = await renderClientPaginatedCanvases(null, (cur, tot) => {
        setExportPhase('rendering', `Page ${cur}/${tot}…`);
      });

      setExportPhase('building', 'Building…');
      const orient = spec.mm[0] > spec.mm[1] ? 'l' : 'p';
      const pdf = new window.jspdf.jsPDF({
        unit: 'mm',
        format: [spec.mm[0], spec.mm[1]],
        orientation: orient,
        compress: true
      });

      canvases.forEach((canvas, idx) => {
        if (idx > 0) pdf.addPage([spec.mm[0], spec.mm[1]], orient);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.94);
        pdf.addImage(dataUrl, 'JPEG', 0, 0, spec.mm[0], spec.mm[1], undefined, 'FAST');
      });

      const blob = pdf.output('blob');
      if (!(await validatePdfBlob(blob))) {
        throw new Error('Generated PDF failed header validation.');
      }

      setExportPhase('downloading', 'Saving…');
      downloadBlob(blob, filename);
      setExportPhase('success', 'PDF');
      notify(`Downloaded ${filename} (${canvases.length} page${canvases.length === 1 ? '' : 's'})`, { variant: 'accent' });
    } catch (err) {
      console.error('[Plainform PDF Export Error]', err);
      setExportPhase('error', 'PDF');
      notify(`PDF could not be generated: ${err.message || 'Unknown error'}. Your document is unchanged.`, {
        variant: 'error',
        duration: 6000,
        actionLabel: 'Use Print',
        onAction: () => window.print()
      });
    } finally {
      setExportPhase('idle', 'PDF');
    }
  }

  async function exportImages(format = 'png') {
    closeAllPopovers();
    if (!store.editor.source.trim()) {
      notify('Paste or write some content before exporting images.', { variant: 'error' });
      return;
    }
    const toast = notify(`Rendering ${format.toUpperCase()} pages…`, { duration: 0, id: 'img-exp' });
    try {
      if (renderTimer) {
        clearTimeout(renderTimer);
        renderTimer = null;
        await renderDocument();
      }
      const { canvases } = await renderClientPaginatedCanvases(2);
      const baseName = safeFilename('');
      const mime = format === 'jpeg' ? 'image/jpeg' : 'image/png';
      const ext = format === 'jpeg' ? 'jpg' : 'png';

      for (let i = 0; i < canvases.length; i++) {
        const blob = await new Promise(res => canvases[i].toBlob(res, mime, format === 'jpeg' ? 0.94 : undefined));
        if (!blob) throw new Error(`Failed to encode page ${i + 1}`);
        const num = String(i + 1).padStart(2, '0');
        downloadBlob(blob, `${baseName}-page-${num}.${ext}`);
        await new Promise(r => setTimeout(r, 120));
      }
      toast.remove();
      notify(`Downloaded ${canvases.length} ${ext.toUpperCase()} page${canvases.length === 1 ? '' : 's'}.`, { variant: 'accent' });
    } catch (err) {
      toast.remove();
      notify(`Image export failed: ${err.message || 'Unknown error'}`, { variant: 'error' });
    }
  }

  /* 12. NOTES MANAGER, EDITOR HISTORY (UNDO/REDO/RESET), ASSETS & ACTIONS
     ------------------------------------------------------------------------ */
  const MAX_HISTORY = 120;

  function updateHistoryButtons() {
    const undoBtn = $('undo-btn');
    const redoBtn = $('redo-btn');
    if (undoBtn) undoBtn.disabled = store.editor.historyIndex <= 0;
    if (redoBtn) redoBtn.disabled = store.editor.historyIndex >= store.editor.history.length - 1;
  }

  function pushHistory(value) {
    const h = store.editor.history;
    if (h[store.editor.historyIndex] === value) {
      updateHistoryButtons();
      return;
    }
    if (store.editor.historyIndex < h.length - 1) {
      h.splice(store.editor.historyIndex + 1);
    }
    h.push(value);
    if (h.length > MAX_HISTORY) h.shift();
    store.editor.historyIndex = h.length - 1;
    updateHistoryButtons();
  }

  function resetHistory(value) {
    store.editor.history = [value];
    store.editor.historyIndex = 0;
    updateHistoryButtons();
  }

  function setEditorSource(value, { recordHistory = true, immediate = false } = {}) {
    store.editor.source = value;
    dom.ta.value = value;
    store.persistence.dirty = true;
    if (recordHistory) pushHistory(value);
    if (immediate) renderDocument();
    else scheduleRender();
    scheduleDraftSave();
  }

  function undoEditor() {
    if (store.editor.historyIndex <= 0) return;
    store.editor.historyIndex--;
    const prev = store.editor.history[store.editor.historyIndex];
    setEditorSource(prev, { recordHistory: false, immediate: true });
    updateHistoryButtons();
    dom.ta.focus();
  }

  function redoEditor() {
    if (store.editor.historyIndex >= store.editor.history.length - 1) return;
    store.editor.historyIndex++;
    const next = store.editor.history[store.editor.historyIndex];
    setEditorSource(next, { recordHistory: false, immediate: true });
    updateHistoryButtons();
    dom.ta.focus();
  }

  function insertAtCursor(snippet) {
    pushHistory(dom.ta.value);
    const start = dom.ta.selectionStart ?? dom.ta.value.length;
    const end = dom.ta.selectionEnd ?? dom.ta.value.length;
    dom.ta.setRangeText(snippet, start, end, 'end');
    store.editor.source = dom.ta.value;
    store.persistence.dirty = true;
    pushHistory(dom.ta.value);
    dom.ta.focus();
    scheduleRender();
    scheduleDraftSave();
  }

  function renderAssetStrip() {
    const items = [...store.assets.map.values()];
    if (!items.length) {
      dom.assetStrip.hidden = true;
      dom.assetList.innerHTML = '';
      return;
    }
    dom.assetStrip.hidden = false;
    dom.assetCount.textContent = `${items.length} attached`;
    dom.assetList.innerHTML = '';
    items.forEach(asset => {
      const chip = document.createElement('div');
      chip.className = 'asset-chip';
      const thumb = document.createElement('img');
      thumb.src = asset.dataUrl;
      thumb.alt = asset.name;
      const info = document.createElement('div');
      info.className = 'asset-info';
      const nm = document.createElement('span');
      nm.textContent = asset.name;
      const tag = document.createElement('small');
      tag.textContent = `#${asset.id.slice(0, 8)}`;
      info.append(nm, tag);
      const ins = document.createElement('button');
      ins.type = 'button';
      ins.title = 'Insert at cursor';
      ins.textContent = '+';
      ins.addEventListener('click', () => insertAtCursor(`\n\n![${asset.name.replace(/[\[\]]/g, '')}](#${asset.id})\n\n`));
      const rem = document.createElement('button');
      rem.type = 'button';
      rem.title = 'Remove image';
      rem.textContent = '×';
      rem.addEventListener('click', () => {
        store.assets.map.delete(asset.id);
        store.persistence.dirty = true;
        renderAssetStrip();
        renderDocument();
        updateHeaderNoteButtons();
        scheduleDraftSave();
      });
      chip.append(thumb, info, ins, rem);
      dom.assetList.append(chip);
    });
  }

  function addImageFiles(fileList) {
    const files = [...fileList];
    const valid = files.filter(f => CONFIG.allowedImageTypes.includes(f.type));
    const rejected = files.length - valid.length;
    if (rejected > 0) {
      notify(`${rejected} unsupported file${rejected === 1 ? '' : 's'} skipped. Use PNG, JPEG, WebP, GIF or SVG.`, { variant: 'error' });
    }
    valid.forEach(file => {
      if (file.size > CONFIG.maxImageBytes) {
        notify(`“${file.name}” exceeds 10 MB and was skipped.`, { variant: 'error' });
        return;
      }
      const reader = new FileReader();
      reader.onerror = () => notify(`Could not read “${file.name}”.`, { variant: 'error' });
      reader.onload = () => {
        const cleanName = (file.name || 'figure').replace(/[\[\]]/g, '');
        const id = registerImage(reader.result, cleanName, file.type, file.size);
        insertAtCursor(`\n\n![${cleanName}](#${id})\n\n`);
        notify(`Image added: ${cleanName}`);
      };
      reader.readAsDataURL(file);
    });
  }

  function deriveTitle(src) {
    const lines = (src || '').split('\n');
    // Prefer first Markdown heading (# .. ######)
    const heading = lines.find(l => /^#{1,6}\s+\S/.test(l.trim()));
    if (heading) {
      return heading.replace(/^\s*#{1,6}\s+/, '').replace(/\*\*/g, '').replace(/[\\$]/g, '').trim().slice(0, 64) || 'Untitled document';
    }
    const first = lines.find(l => /[A-Za-z0-9]/.test(l));
    if (!first) {
      return store.assets.map.size > 0 ? 'Untitled note (images)' : 'Untitled document';
    }
    return first.replace(/^[#>*\s-]+|\*\*/g, '').replace(/[\\$]/g, '').trim().slice(0, 64) || 'Untitled document';
  }

  function syncAutoTitle() {
    if (store.editor.titleLocked) return;
    if (!hasNoteContent()) return; // preserve Untitled, Untitled 2, Untitled 3... while empty
    const next = deriveTitle(store.editor.source);
    if (next !== store.editor.title) {
      store.editor.title = next;
      dom.docName.value = next;
      if (store.persistence.currentNoteId) {
        store.persistence.notes = store.persistence.notes.map(n =>
          n.id === store.persistence.currentNoteId ? { ...n, title: next || 'Untitled', updatedAt: Date.now() } : n
        );
        renderNoteList();
      }
    }
  }

  let activeRenameCount = 0;
  let pendingListRender = false;
  let pendingRecentRender = false;

  async function renameNoteById(id, rawName) {
    const trimmed = String(rawName || '').trim().slice(0, 120);
    if (!trimmed) return false; // empty keeps old name
    const note = store.persistence.notes.find(n => n.id === id);
    if (!note) return false;
    if (trimmed === note.title && note.titleLocked) return true;
    const updated = { ...note, title: trimmed, titleLocked: true, updatedAt: Date.now() };
    if (store.persistence.storageMode === 'indexeddb') {
      try {
        await idbOp('notes', 'readwrite', os => os.put(updated));
      } catch {
        setSaveStatus('error', 'Failed');
        notify('Could not rename note — storage error.', { variant: 'error' });
        return false;
      }
    }
    store.persistence.notes = store.persistence.notes.map(n => n.id === id ? updated : n);
    if (store.persistence.currentNoteId === id) {
      store.editor.title = trimmed;
      store.editor.titleLocked = true;
      dom.docName.value = trimmed;
      store.editor.lastSavedSignature = currentSignature();
      store.persistence.dirty = false;
      setSaveStatus('saved', 'Saved');
    }
    renderNoteList();
    if (store.ui.railTab === 'recent') renderRecentList();
    if (store.persistence.activeFolderId) openFolderView(store.persistence.activeFolderId);
    notify(`Renamed to “${trimmed}”.`);
    return true;
  }

  function beginInlineRename(targetEl, currentName, onCommit) {
    if (!targetEl || targetEl.dataset.renaming === '1') return;
    targetEl.dataset.renaming = '1';
    activeRenameCount++;
    const dragHost = targetEl.closest('[draggable="true"]');
    const prevDraggable = dragHost ? dragHost.draggable : false;
    if (dragHost) dragHost.draggable = false;

    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'inline-rename-input is-win';
    input.maxLength = 120;
    input.value = currentName;
    input.setAttribute('aria-label', 'Rename');
    const prevDisplay = targetEl.style.display;
    targetEl.style.display = 'none';
    targetEl.parentNode.insertBefore(input, targetEl);

    const selectAll = () => {
      if (!input.isConnected) return;
      input.focus({ preventScroll: true });
      input.setSelectionRange(0, input.value.length);
    };
    setTimeout(selectAll, 0);
    requestAnimationFrame(selectAll);

    let finished = false;
    const finish = async save => {
      if (finished) return;
      finished = true;
      const val = input.value.trim();
      input.remove();
      targetEl.style.display = prevDisplay;
      delete targetEl.dataset.renaming;
      if (dragHost) dragHost.draggable = prevDraggable;
      activeRenameCount = Math.max(0, activeRenameCount - 1);
      if (save && val && val !== currentName) {
        await onCommit(val);
      }
      if (activeRenameCount === 0) {
        if (pendingListRender) { pendingListRender = false; renderNoteList(); }
        if (pendingRecentRender) { pendingRecentRender = false; renderRecentList(); }
      }
    };
    input.addEventListener('keydown', e => {
      e.stopPropagation();
      if (e.key === 'Enter') { e.preventDefault(); finish(true); }
      else if (e.key === 'Escape') { e.preventDefault(); finish(false); }
    });
    input.addEventListener('blur', () => finish(true));
    ['mousedown', 'pointerdown', 'mouseup', 'click', 'dblclick'].forEach(ev =>
      input.addEventListener(ev, e => e.stopPropagation())
    );
  }

  /* Inline Explorer SVG Icons */
  const SVG_CHEV_RIGHT = '<svg class="ico ico-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>';
  const SVG_CHEV_DOWN = '<svg class="ico ico-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
  const SVG_FOLDER_CLOSED = '<svg class="tree-ico is-folder" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/></svg>';
  const SVG_FOLDER_OPEN = '<svg class="tree-ico is-folder" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 14 1.45-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.55 6a2 2 0 0 1-1.94 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2"/></svg>';
  const SVG_FILE = '<svg class="tree-ico is-file" viewBox="0 0 24 24" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/></svg>';
  const SVG_ALL = '<svg class="tree-ico is-file" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h10"/></svg>';
  const SVG_INBOX = '<svg class="tree-ico is-file" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 12h5l2 3h4l2-3h5"/></svg>';
  const SVG_MORE = '<svg class="ico ico-sm" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="1.2" fill="currentColor"/><circle cx="19" cy="12" r="1.2" fill="currentColor"/><circle cx="5" cy="12" r="1.2" fill="currentColor"/></svg>';
  const SVG_TRASH = '<svg class="ico ico-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg>';

  /* Folder Hierarchy Helpers (strict max depth 3, cycle-safe) */
  function getFolderDepth(id) {
    let depth = 0;
    let cur = id;
    const seen = new Set();
    while (cur && !seen.has(cur)) {
      seen.add(cur);
      const f = store.persistence.folders.find(x => x.id === cur);
      if (!f) break;
      depth++;
      cur = f.parentId || null;
    }
    return depth;
  }

  function getSubtreeHeight(id) {
    const children = store.persistence.folders.filter(f => f.parentId === id);
    if (!children.length) return 1;
    return 1 + Math.max(...children.map(c => getSubtreeHeight(c.id)));
  }

  function isSameOrDescendant(candidateId, ancestorId) {
    if (!candidateId || !ancestorId) return false;
    let cur = candidateId;
    const seen = new Set();
    while (cur && !seen.has(cur)) {
      if (cur === ancestorId) return true;
      seen.add(cur);
      const f = store.persistence.folders.find(x => x.id === cur);
      cur = f ? (f.parentId || null) : null;
    }
    return false;
  }

  function canMoveFolder(folderId, targetParentId) {
    if (!folderId) return false;
    const f = store.persistence.folders.find(x => x.id === folderId);
    if (!f) return false;
    const target = targetParentId || null;
    if ((f.parentId || null) === target) return false;
    if (target && isSameOrDescendant(target, folderId)) return false;
    const targetDepth = target ? getFolderDepth(target) : 0;
    return targetDepth + getSubtreeHeight(folderId) <= CONFIG.maxFolderDepth;
  }

  function getFolderPath(folderId) {
    if (!folderId) return 'Unfiled';
    const parts = [];
    let cur = folderId;
    const seen = new Set();
    while (cur && !seen.has(cur)) {
      seen.add(cur);
      const f = store.persistence.folders.find(x => x.id === cur);
      if (!f) break;
      parts.unshift(f.name);
      cur = f.parentId || null;
    }
    return parts.length ? parts.join(' / ') : 'Unfiled';
  }

  function folderHasDuplicateSibling(name, parentId, excludeId = null) {
    const norm = String(name || '').trim().toLowerCase();
    return store.persistence.folders.some(f =>
      f.id !== excludeId &&
      (f.parentId || null) === (parentId || null) &&
      f.name.trim().toLowerCase() === norm
    );
  }

  function countNotesInFolderRecursive(folderId) {
    let total = store.persistence.notes.filter(n => (n.folderId || null) === folderId).length;
    store.persistence.folders
      .filter(f => (f.parentId || null) === folderId)
      .forEach(c => { total += countNotesInFolderRecursive(c.id); });
    return total;
  }

  /* Ordering Helpers — Library uses user order; editing never moves a file; Recent uses updatedAt */
  function sortFoldersByOrder(list) {
    return [...list].sort((a, b) => {
      const ao = typeof a.order === 'number' ? a.order : Number.POSITIVE_INFINITY;
      const bo = typeof b.order === 'number' ? b.order : Number.POSITIVE_INFINITY;
      if (ao !== bo) return ao - bo;
      return (a.name || '').localeCompare(b.name || '');
    });
  }
  function sortNotesByOrder(list) {
    return [...list].sort((a, b) => {
      const ao = typeof a.order === 'number' ? a.order : Number.POSITIVE_INFINITY;
      const bo = typeof b.order === 'number' ? b.order : Number.POSITIVE_INFINITY;
      if (ao !== bo) return ao - bo;
      return (b.updatedAt || 0) - (a.updatedAt || 0);
    });
  }
  function nextTopOrder(siblings) {
    const nums = siblings.map(x => x.order).filter(v => typeof v === 'number' && Number.isFinite(v));
    return nums.length ? Math.min(...nums) - 1 : 0;
  }
  async function commitNoteUpdates(updatedList) {
    if (!updatedList.length) return true;
    if (store.persistence.storageMode === 'indexeddb') {
      try {
        for (const n of updatedList) await idbOp('notes', 'readwrite', os => os.put(n));
      } catch {
        notify('Storage unavailable — could not save order.', { variant: 'error' });
        return false;
      }
    }
    const byId = new Map(updatedList.map(n => [n.id, n]));
    store.persistence.notes = store.persistence.notes.map(n => byId.get(n.id) || n);
    renderNoteList();
    return true;
  }
  async function commitFolderUpdates(updatedList) {
    if (!updatedList.length) return true;
    if (store.persistence.storageMode === 'indexeddb') {
      try {
        for (const f of updatedList) await idbOp('folders', 'readwrite', os => os.put(f));
      } catch {
        notify('Storage unavailable — could not save folder order.', { variant: 'error' });
        return false;
      }
    }
    const byId = new Map(updatedList.map(f => [f.id, f]));
    store.persistence.folders = store.persistence.folders.map(f => byId.get(f.id) || f);
    renderNoteList();
    return true;
  }
  async function reorderNoteRelative(noteId, targetNoteId, position) {
    if (!noteId || noteId === targetNoteId) return false;
    const moving = store.persistence.notes.find(n => n.id === noteId);
    const target = store.persistence.notes.find(n => n.id === targetNoteId);
    if (!moving || !target) return false;
    const destFolderId = target.folderId || null;
    const siblings = sortNotesByOrder(
      store.persistence.notes.filter(n => (n.folderId || null) === destFolderId && n.id !== noteId)
    );
    const idx = siblings.findIndex(n => n.id === targetNoteId);
    const insertAt = position === 'after' ? idx + 1 : idx;
    const moved = { ...moving, folderId: destFolderId };
    siblings.splice(insertAt < 0 ? 0 : insertAt, 0, moved);
    const updates = siblings.map((n, i) => ({ ...n, order: i }));
    const ok = await commitNoteUpdates(updates);
    if (ok && destFolderId) {
      store.persistence.openFolderIds.add(destFolderId);
      savePrefs();
      renderNoteList();
    }
    return ok;
  }
  async function reorderFolderRelative(folderId, targetFolderId, position) {
    if (!folderId || folderId === targetFolderId) return false;
    const moving = store.persistence.folders.find(f => f.id === folderId);
    const target = store.persistence.folders.find(f => f.id === targetFolderId);
    if (!moving || !target) return false;
    const destParentId = target.parentId || null;
    if ((moving.parentId || null) !== destParentId) {
      if (!canMoveFolder(folderId, destParentId)) {
        notify('Cannot move folder there (would create a loop or exceed 3 levels).', { variant: 'error' });
        return false;
      }
      if (folderHasDuplicateSibling(moving.name, destParentId, folderId)) {
        notify(`A folder named “${moving.name}” already exists there.`, { variant: 'error' });
        return false;
      }
    }
    const siblings = sortFoldersByOrder(
      store.persistence.folders.filter(f => (f.parentId || null) === destParentId && f.id !== folderId)
    );
    const idx = siblings.findIndex(f => f.id === targetFolderId);
    const insertAt = position === 'after' ? idx + 1 : idx;
    const moved = { ...moving, parentId: destParentId };
    siblings.splice(insertAt < 0 ? 0 : insertAt, 0, moved);
    const updates = siblings.map((f, i) => ({ ...f, order: i }));
    const ok = await commitFolderUpdates(updates);
    if (ok && destParentId) {
      store.persistence.openFolderIds.add(destParentId);
      savePrefs();
      renderNoteList();
    }
    return ok;
  }
  async function moveNoteStep(noteId, dir) {
    const note = store.persistence.notes.find(n => n.id === noteId);
    if (!note) return false;
    const folderId = note.folderId || null;
    const siblings = sortNotesByOrder(store.persistence.notes.filter(n => (n.folderId || null) === folderId));
    const idx = siblings.findIndex(n => n.id === noteId);
    const nextIdx = idx + dir;
    if (idx < 0 || nextIdx < 0 || nextIdx >= siblings.length) return false;
    [siblings[idx], siblings[nextIdx]] = [siblings[nextIdx], siblings[idx]];
    return commitNoteUpdates(siblings.map((n, i) => ({ ...n, order: i })));
  }
  async function moveFolderStep(folderId, dir) {
    const folder = store.persistence.folders.find(f => f.id === folderId);
    if (!folder) return false;
    const parentId = folder.parentId || null;
    const siblings = sortFoldersByOrder(store.persistence.folders.filter(f => (f.parentId || null) === parentId));
    const idx = siblings.findIndex(f => f.id === folderId);
    const nextIdx = idx + dir;
    if (idx < 0 || nextIdx < 0 || nextIdx >= siblings.length) return false;
    [siblings[idx], siblings[nextIdx]] = [siblings[nextIdx], siblings[idx]];
    return commitFolderUpdates(siblings.map((f, i) => ({ ...f, order: i })));
  }

  function toggleFolderOpen(id) {
    if (store.persistence.openFolderIds.has(id)) store.persistence.openFolderIds.delete(id);
    else store.persistence.openFolderIds.add(id);
    savePrefs();
    renderNoteList();
  }

  async function createFolder(name, parentId = null) {
    const trimmed = String(name || '').trim().slice(0, 60);
    if (!trimmed) { notify('Folder name cannot be empty.', { variant: 'error' }); return null; }
    const pid = parentId && store.persistence.folders.some(f => f.id === parentId) ? parentId : null;
    if (pid && getFolderDepth(pid) >= CONFIG.maxFolderDepth) {
      notify(`Maximum folder depth is ${CONFIG.maxFolderDepth} levels.`, { variant: 'error' });
      return null;
    }
    if (folderHasDuplicateSibling(trimmed, pid)) {
      notify(`A folder named “${trimmed}” already exists here.`, { variant: 'error' });
      return null;
    }
    const now = Date.now();
    const siblings = store.persistence.folders.filter(f => (f.parentId || null) === pid);
    const folder = {
      id: `f_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      name: trimmed,
      parentId: pid,
      order: nextTopOrder(siblings),
      createdAt: now,
      updatedAt: now
    };
    if (store.persistence.storageMode === 'indexeddb') {
      try {
        await idbOp('folders', 'readwrite', os => os.put(folder));
      } catch {
        notify('Storage unavailable — could not create folder.', { variant: 'error' });
        return null;
      }
    }
    store.persistence.folders = [...store.persistence.folders, folder];
    if (pid) store.persistence.openFolderIds.add(pid);
    store.persistence.openFolderIds.add(folder.id);
    savePrefs();
    renderNoteList();
    notify(`Created folder “${trimmed}”.`);
    return folder;
  }

  async function promptCreateFolder(parentId = null) {
    const pid = parentId && store.persistence.folders.some(f => f.id === parentId) ? parentId : null;
    if (pid && getFolderDepth(pid) >= CONFIG.maxFolderDepth) {
      return notify(`Maximum folder depth is ${CONFIG.maxFolderDepth} levels.`, { variant: 'error' });
    }
    const name = await new Promise(resolve => {
      $('confirm-title').textContent = pid ? `New subfolder in “${getFolderPath(pid)}”` : 'New folder';
      const body = $('confirm-message');
      body.innerHTML = '';
      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'dialog-input';
      input.maxLength = 60;
      input.placeholder = 'Folder name';
      input.style.cssText = 'width:100%;height:34px;padding:0 10px;border-radius:6px;border:1px solid var(--border-default);background:var(--app-bg);color:var(--text-primary);';
      body.append(input);
      const foot = $('confirm-actions');
      foot.innerHTML = '';
      const done = val => { closeDialog('confirm-dialog'); resolve(val); };
      const cancel = document.createElement('button');
      cancel.type = 'button'; cancel.className = 'btn btn-sm'; cancel.textContent = 'Cancel';
      cancel.addEventListener('click', () => done(null));
      const create = document.createElement('button');
      create.type = 'button'; create.className = 'btn btn-sm btn-accent'; create.textContent = 'Create';
      create.addEventListener('click', () => done(input.value));
      foot.append(cancel, create);
      input.addEventListener('keydown', e => {
        if (e.key === 'Enter') { e.preventDefault(); done(input.value); }
        else if (e.key === 'Escape') { e.preventDefault(); done(null); }
      });
      openDialog('confirm-dialog');
      setTimeout(() => input.focus(), 20);
    });
    if (name !== null) await createFolder(name, pid);
  }

  async function renameFolderById(id, rawName) {
    const trimmed = String(rawName || '').trim().slice(0, 60);
    if (!trimmed) return false;
    const folder = store.persistence.folders.find(f => f.id === id);
    if (!folder) return false;
    if (trimmed === folder.name) return true;
    if (folderHasDuplicateSibling(trimmed, folder.parentId, id)) {
      notify(`A folder named “${trimmed}” already exists here.`, { variant: 'error' });
      return false;
    }
    const updated = { ...folder, name: trimmed, updatedAt: Date.now() };
    if (store.persistence.storageMode === 'indexeddb') {
      try {
        await idbOp('folders', 'readwrite', os => os.put(updated));
      } catch {
        notify('Storage unavailable — could not rename folder.', { variant: 'error' });
        return false;
      }
    }
    store.persistence.folders = store.persistence.folders.map(f => f.id === id ? updated : f);
    renderNoteList();
    notify(`Renamed folder to “${trimmed}”.`);
    return true;
  }

  async function moveFolder(id, targetParentId) {
    const target = targetParentId || null;
    if (!canMoveFolder(id, target)) {
      notify('Cannot move folder there (would create a loop or exceed 3 levels).', { variant: 'error' });
      return false;
    }
    const folder = store.persistence.folders.find(f => f.id === id);
    if (folderHasDuplicateSibling(folder.name, target, id)) {
      notify(`A folder named “${folder.name}” already exists in the destination.`, { variant: 'error' });
      return false;
    }
    const destSiblings = store.persistence.folders.filter(f => (f.parentId || null) === target && f.id !== id);
    const updated = { ...folder, parentId: target, order: nextTopOrder(destSiblings), updatedAt: Date.now() };
    if (store.persistence.storageMode === 'indexeddb') {
      try {
        await idbOp('folders', 'readwrite', os => os.put(updated));
      } catch {
        notify('Storage unavailable — could not move folder.', { variant: 'error' });
        return false;
      }
    }
    store.persistence.folders = store.persistence.folders.map(f => f.id === id ? updated : f);
    if (target) store.persistence.openFolderIds.add(target);
    savePrefs();
    renderNoteList();
    notify(`Moved “${folder.name}” to ${target ? getFolderPath(target) : 'root'}.`);
    return true;
  }

  async function moveNoteToFolder(noteId, targetFolderId) {
    const target = targetFolderId && store.persistence.folders.some(f => f.id === targetFolderId) ? targetFolderId : null;
    const note = store.persistence.notes.find(n => n.id === noteId);
    if (!note) return false;
    if ((note.folderId || null) === target) return true;
    const destSiblings = store.persistence.notes.filter(n => (n.folderId || null) === target && n.id !== noteId);
    const updated = { ...note, folderId: target, order: nextTopOrder(destSiblings) };
    if (store.persistence.storageMode === 'indexeddb') {
      try {
        await idbOp('notes', 'readwrite', os => os.put(updated));
      } catch {
        notify('Storage unavailable — could not move note.', { variant: 'error' });
        return false;
      }
    }
    store.persistence.notes = store.persistence.notes.map(n => n.id === noteId ? updated : n);
    if (target) store.persistence.openFolderIds.add(target);
    savePrefs();
    renderNoteList();
    if (store.ui.railTab === 'recent') renderRecentList();
    if (!store.editor.source.trim()) renderEmptyState();
    notify(`Moved “${note.title}” to ${target ? getFolderPath(target) : 'Unfiled'}.`);
    return true;
  }

  async function deleteFolderById(id) {
    const folder = store.persistence.folders.find(f => f.id === id);
    if (!folder) return false;
    const directNotes = store.persistence.notes.filter(n => (n.folderId || null) === id);
    const childFolders = store.persistence.folders.filter(f => (f.parentId || null) === id);

    // Snapshot for Undo (restores exact folder, moved notes, and promoted subfolders)
    const folderSnapshot = { ...folder };
    const wasOpen = store.persistence.openFolderIds.has(id);
    const noteIds = directNotes.map(n => n.id);
    const childIds = childFolders.map(c => c.id);

    const updatedNotes = directNotes.map(n => ({ ...n, folderId: null }));
    const updatedChildren = childFolders.map(c => ({ ...c, parentId: null }));

    if (store.persistence.storageMode === 'indexeddb') {
      try {
        for (const n of updatedNotes) await idbOp('notes', 'readwrite', os => os.put(n));
        for (const c of updatedChildren) await idbOp('folders', 'readwrite', os => os.put(c));
        await idbOp('folders', 'readwrite', os => os.delete(id));
      } catch {
        notify('Storage unavailable — could not delete folder.', { variant: 'error' });
        return false;
      }
    }

    const noteMap = new Map(updatedNotes.map(n => [n.id, n]));
    const childMap = new Map(updatedChildren.map(c => [c.id, c]));
    store.persistence.notes = store.persistence.notes.map(n => noteMap.get(n.id) || n);
    store.persistence.folders = store.persistence.folders
      .filter(f => f.id !== id)
      .map(f => childMap.get(f.id) || f);
    store.persistence.openFolderIds.delete(id);
    if (store.persistence.activeFolderId === id) {
      store.persistence.activeFolderId = null;
      const fv = $('folder-view');
      const sc = $('split-container');
      if (fv) fv.hidden = true;
      if (sc) sc.hidden = false;
    }
    savePrefs();
    renderNoteList();
    if (store.ui.railTab === 'recent') renderRecentList();
    if (!store.editor.source.trim()) renderEmptyState();
    notify(`Deleted folder “${folder.name}”. Notes moved to Unfiled.`, {
      duration: 6000,
      actionLabel: 'Undo',
      onAction: async () => {
        const reNotes = store.persistence.notes
          .filter(n => noteIds.includes(n.id))
          .map(n => ({ ...n, folderId: folderSnapshot.id }));
        const reChildren = store.persistence.folders
          .filter(c => childIds.includes(c.id))
          .map(c => ({ ...c, parentId: folderSnapshot.id }));
        if (store.persistence.storageMode === 'indexeddb') {
          try {
            await idbOp('folders', 'readwrite', os => os.put(folderSnapshot));
            for (const n of reNotes) await idbOp('notes', 'readwrite', os => os.put(n));
            for (const c of reChildren) await idbOp('folders', 'readwrite', os => os.put(c));
          } catch {
            notify('Storage unavailable — could not undo folder delete.', { variant: 'error' });
            return;
          }
        }
        const rnMap = new Map(reNotes.map(n => [n.id, n]));
        const rcMap = new Map(reChildren.map(c => [c.id, c]));
        store.persistence.folders = [...store.persistence.folders.map(f => rcMap.get(f.id) || f), folderSnapshot];
        store.persistence.notes = store.persistence.notes.map(n => rnMap.get(n.id) || n);
        if (wasOpen) store.persistence.openFolderIds.add(folderSnapshot.id);
        savePrefs();
        renderNoteList();
        if (store.ui.railTab === 'recent') renderRecentList();
        notify(`Restored folder “${folderSnapshot.name}”.`);
      }
    });
    return true;
  }

  async function restoreBackupFile(file) {
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      if (!data || !Array.isArray(data.notes)) {
        return notify('Invalid backup file — expected Plainform JSON backup.', { variant: 'error' });
      }
      const now = Date.now();
      const folderIdMap = new Map();
      const importedFolders = [];
      if (Array.isArray(data.folders)) {
        // First pass: assign fresh IDs (never overwrite existing folders!)
        for (const f of data.folders) {
          if (!f || !f.name) continue;
          const newId = `f_${now.toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
          folderIdMap.set(f.id, newId);
          importedFolders.push({
            id: newId,
            name: String(f.name).slice(0, 60),
            origParentId: f.parentId || null,
            parentId: null,
            order: typeof f.order === 'number' ? f.order : undefined,
            createdAt: f.createdAt || now,
            updatedAt: now
          });
        }
        importedFolders.forEach(f => {
          f.parentId = f.origParentId && folderIdMap.has(f.origParentId) ? folderIdMap.get(f.origParentId) : null;
          delete f.origParentId;
        });
      }
      const importedNotes = [];
      for (const n of data.notes) {
        if (!n || typeof n.source !== 'string') continue;
        const newId = `n_${now}_${Math.random().toString(36).slice(2, 7)}`;
        importedNotes.push({
          ...n,
          id: newId,
          title: String(n.title || 'Untitled document').slice(0, 120),
          titleLocked: true,
          folderId: n.folderId && folderIdMap.has(n.folderId) ? folderIdMap.get(n.folderId) : null,
          assets: Array.isArray(n.assets) ? n.assets : [],
          createdAt: n.createdAt || now,
          updatedAt: now,
          version: 2
        });
      }
      if (store.persistence.storageMode === 'indexeddb') {
        for (const f of importedFolders) await idbOp('folders', 'readwrite', os => os.put(f));
        for (const n of importedNotes) await idbOp('notes', 'readwrite', os => os.put(n));
      }
      store.persistence.folders = [...store.persistence.folders, ...importedFolders];
      store.persistence.notes = [...importedNotes, ...store.persistence.notes];
      renderNoteList();
      if (!store.editor.source.trim()) renderEmptyState();
      notify(`Restored ${importedNotes.length} note${importedNotes.length === 1 ? '' : 's'} and ${importedFolders.length} folder${importedFolders.length === 1 ? '' : 's'} as copies.`);
    } catch {
      notify('Could not read backup file.', { variant: 'error' });
    }
  }

  /* Floating Context Menu ("...") */
  let activeCtxMenu = null;
  function closeCtxMenu() {
    if (activeCtxMenu) { activeCtxMenu.remove(); activeCtxMenu = null; }
  }
  function openCtxMenu(anchorEl, items, mouseEvent = null) {
    closeCtxMenu();
    const menu = document.createElement('div');
    menu.className = 'ctx-menu';
    menu.setAttribute('role', 'menu');
    const buildItems = list => {
      menu.innerHTML = '';
      list.forEach(item => {
        if (item.sep) {
          const s = document.createElement('div');
          s.className = 'ctx-sep';
          menu.append(s);
          return;
        }
        if (item.head) {
          const h = document.createElement('div');
          h.className = 'ctx-subhead';
          h.textContent = item.head;
          menu.append(h);
          return;
        }
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `ctx-item${item.danger ? ' is-danger' : ''}`;
        btn.disabled = Boolean(item.disabled);
        btn.setAttribute('role', 'menuitem');
        const lbl = document.createElement('span');
        lbl.textContent = item.label;
        btn.append(lbl);
        if (item.hint) {
          const sm = document.createElement('small');
          sm.textContent = item.hint;
          btn.append(sm);
        }
        btn.addEventListener('click', e => {
          e.stopPropagation();
          if (typeof item.submenu === 'function') {
            buildItems(item.submenu());
            return;
          }
          closeCtxMenu();
          if (typeof item.onClick === 'function') item.onClick();
        });
        menu.append(btn);
      });
    };
    buildItems(items);
    document.body.append(menu);
    const mw = menu.offsetWidth || 190;
    const mh = menu.offsetHeight || 200;
    let left, top;
    if (mouseEvent && typeof mouseEvent.clientX === 'number') {
      left = Math.min(window.innerWidth - mw - 10, Math.max(8, mouseEvent.clientX));
      top = Math.min(window.innerHeight - mh - 10, Math.max(8, mouseEvent.clientY));
    } else {
      const rect = anchorEl.getBoundingClientRect();
      left = Math.min(window.innerWidth - mw - 10, Math.max(8, rect.left));
      top = rect.bottom + 4;
      if (top + mh > window.innerHeight - 10) top = Math.max(8, rect.top - mh - 4);
    }
    menu.style.left = `${left}px`;
    menu.style.top = `${top}px`;
    activeCtxMenu = menu;
  }

  async function duplicateFolderById(id) {
    const srcFolder = store.persistence.folders.find(f => f.id === id);
    if (!srcFolder) return null;
    const now = Date.now();
    const baseName = srcFolder.name.replace(/\s+\(copy(?:\s+\d+)?\)$/i, '');
    let copyName = `${baseName} (copy)`.slice(0, 60);
    let suffix = 2;
    while (folderHasDuplicateSibling(copyName, srcFolder.parentId)) {
      copyName = `${baseName} (copy ${suffix++})`.slice(0, 60);
    }

    const newFolders = [];
    const newNotes = [];
    const cloneBranch = (orig, parentId, overrideName = null) => {
      const fid = `f_${now.toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
      const cloned = {
        id: fid,
        name: overrideName || orig.name,
        parentId: parentId || null,
        createdAt: now,
        updatedAt: now
      };
      newFolders.push(cloned);
      // Deep-copy all notes inside this folder (including images!)
      store.persistence.notes
        .filter(n => (n.folderId || null) === orig.id)
        .forEach(n => {
          newNotes.push({
            ...n,
            id: `n_${now}_${Math.random().toString(36).slice(2, 7)}`,
            folderId: fid,
            titleLocked: true,
            assets: Array.isArray(n.assets) ? n.assets.map(a => ({ ...a })) : [],
            createdAt: now,
            updatedAt: now,
            version: 2
          });
        });
      // Clone child subfolders recursively
      store.persistence.folders
        .filter(c => (c.parentId || null) === orig.id)
        .forEach(c => cloneBranch(c, fid));
      return cloned;
    };

    const rootClone = cloneBranch(srcFolder, srcFolder.parentId, copyName);
    if (store.persistence.storageMode === 'indexeddb') {
      try {
        for (const f of newFolders) await idbOp('folders', 'readwrite', os => os.put(f));
        for (const n of newNotes) await idbOp('notes', 'readwrite', os => os.put(n));
      } catch {
        notify('Storage unavailable — could not duplicate folder.', { variant: 'error' });
        return null;
      }
    }
    store.persistence.folders = [...store.persistence.folders, ...newFolders];
    store.persistence.notes = [...newNotes, ...store.persistence.notes];
    store.persistence.openFolderIds.add(rootClone.id);
    savePrefs();
    renderNoteList();
    notify(`Duplicated folder as “${copyName}” (${newNotes.length} note${newNotes.length === 1 ? '' : 's'}).`);
    return rootClone;
  }

  let folderSearchQuery = '';

  function closeFolderView() {
    store.persistence.activeFolderId = null;
    const fv = $('folder-view');
    const sc = $('split-container');
    if (fv) fv.hidden = true;
    if (sc) sc.hidden = false;
    renderNoteList();
  }

  async function openFolderView(folderId, { skipSave = false } = {}) {
    const folder = store.persistence.folders.find(f => f.id === folderId);
    if (!folder) { closeFolderView(); return; }

    // Save any unsaved draft before leaving the editor (unless already inside folder view / refreshing)
    const switchingFromEditor = !store.persistence.activeFolderId && store.persistence.dirty && hasNoteContent();
    if (!skipSave && switchingFromEditor) {
      const ok = await saveCurrentNote({ silent: true });
      if (!ok) {
        notify('Could not save your draft — staying in editor.', { variant: 'error' });
        return;
      }
    }

    if (store.persistence.activeFolderId !== folderId) folderSearchQuery = '';
    store.persistence.activeFolderId = folderId;
    const fv = $('folder-view');
    const sc = $('split-container');
    if (sc) sc.hidden = true;
    if (!fv) return;
    fv.hidden = false;

    const inner = document.createElement('div');
    inner.className = 'fv-inner';

    // Breadcrumb
    const crumb = document.createElement('div');
    crumb.className = 'fv-crumb';
    const rootBtn = document.createElement('button');
    rootBtn.type = 'button'; rootBtn.textContent = 'Folders';
    rootBtn.addEventListener('click', closeFolderView);
    crumb.append(rootBtn);
    const chain = [];
    let cur = folder;
    const seen = new Set();
    while (cur && !seen.has(cur.id)) {
      seen.add(cur.id);
      chain.unshift(cur);
      cur = cur.parentId ? store.persistence.folders.find(x => x.id === cur.parentId) : null;
    }
    chain.forEach((f, idx) => {
      const sep = document.createElement('span'); sep.textContent = '/';
      crumb.append(sep);
      if (idx === chain.length - 1) {
        const curLbl = document.createElement('span');
        curLbl.style.color = 'var(--text-primary)';
        curLbl.textContent = f.name;
        crumb.append(curLbl);
      } else {
        const btn = document.createElement('button');
        btn.type = 'button'; btn.textContent = f.name;
        btn.addEventListener('click', () => openFolderView(f.id, { skipSave: true }));
        crumb.append(btn);
      }
    });

    const directNotes = store.persistence.notes
      .filter(n => (n.folderId || null) === folder.id)
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    const childFolders = store.persistence.folders
      .filter(f => (f.parentId || null) === folder.id)
      .sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    const curDepth = getFolderDepth(folder.id);

    // Header
    const head = document.createElement('div');
    head.className = 'fv-head';
    const tWrap = document.createElement('div');
    tWrap.className = 'fv-title-wrap';
    tWrap.innerHTML = SVG_FOLDER_OPEN;
    const tText = document.createElement('div');
    const h2 = document.createElement('h2');
    h2.textContent = folder.name;
    h2.title = 'Double-click or F2 to rename folder';
    h2.tabIndex = 0;
    const renameThisFolder = () => beginInlineRename(h2, folder.name, async next => {
      await renameFolderById(folder.id, next);
      openFolderView(folder.id, { skipSave: true });
    });
    h2.addEventListener('dblclick', renameThisFolder);
    h2.addEventListener('keydown', e => {
      if (e.key === 'F2') { e.preventDefault(); renameThisFolder(); }
    });
    const meta = document.createElement('div');
    meta.className = 'fv-meta';
    const latest = directNotes[0]?.updatedAt;
    meta.textContent = `${directNotes.length} note${directNotes.length === 1 ? '' : 's'}${childFolders.length ? ` · ${childFolders.length} subfolder${childFolders.length === 1 ? '' : 's'}` : ''}${latest ? ` · Last edited ${formatRelativeTime(latest)}` : ''}`;
    tText.append(h2, meta);
    tWrap.append(tText);

    const acts = document.createElement('div');
    acts.className = 'fv-actions';
    const newHere = document.createElement('button');
    newHere.type = 'button';
    newHere.className = 'btn btn-accent btn-sm';
    newHere.id = 'fv-new-note-btn';
    newHere.textContent = 'New note in this folder';
    newHere.addEventListener('click', async () => {
      const targetId = folder.id;
      closeFolderView();
      await startNewNote(targetId);
    });
    const moreBtn = document.createElement('button');
    moreBtn.type = 'button';
    moreBtn.className = 'btn btn-sm btn-icon';
    moreBtn.innerHTML = SVG_MORE;
    moreBtn.setAttribute('aria-label', `Actions for ${folder.name}`);
    moreBtn.addEventListener('click', e => {
      e.stopPropagation();
      openCtxMenu(moreBtn, buildFolderMenuItems(folder, renameThisFolder, curDepth));
    });
    acts.append(newHere, moreBtn);
    head.append(tWrap, acts);
    inner.append(crumb, head);

    // Subfolders section if any
    if (childFolders.length) {
      const sl = document.createElement('div'); sl.className = 'fv-sec-lbl'; sl.textContent = 'Subfolders';
      const sg = document.createElement('div'); sg.className = 'fv-grid';
      childFolders.forEach(sf => {
        const card = document.createElement('div'); card.className = 'fv-card';
        const top = document.createElement('div'); top.className = 'fv-card-top';
        top.innerHTML = SVG_FOLDER_CLOSED;
        const st = document.createElement('strong'); st.textContent = sf.name;
        top.append(st);
        const foot = document.createElement('div'); foot.className = 'fv-card-foot';
        const c = countNotesInFolderRecursive(sf.id);
        foot.innerHTML = `<span>${c} note${c === 1 ? '' : 's'}</span><span>Level ${getFolderDepth(sf.id)}</span>`;
        card.append(top, foot);
        card.addEventListener('click', () => openFolderView(sf.id, { skipSave: true }));
        sg.append(card);
      });
      inner.append(sl, sg);
    }

    // Search inside folder page
    const searchWrap = document.createElement('div');
    searchWrap.className = 'fv-search-wrap';
    const searchInput = document.createElement('input');
    searchInput.type = 'search';
    searchInput.className = 'fv-search';
    searchInput.id = 'fv-search-input';
    searchInput.placeholder = `Search notes in ${folder.name}…`;
    searchInput.setAttribute('aria-label', `Search notes in ${folder.name}`);
    searchInput.value = folderSearchQuery;
    searchWrap.append(searchInput);
    inner.append(searchWrap);

    const listHost = document.createElement('div');
    listHost.id = 'fv-notes-host';
    inner.append(listHost);

    const renderFolderNotes = () => {
      listHost.innerHTML = '';
      const q = folderSearchQuery.trim().toLowerCase();
      const filtered = q
        ? directNotes.filter(n => (n.title || '').toLowerCase().includes(q) || (n.source || '').toLowerCase().includes(q))
        : directNotes;

      if (!filtered.length) {
        const emp = document.createElement('div');
        emp.className = 'fv-empty';
        const p = document.createElement('p');
        p.textContent = q ? `No notes match “${folderSearchQuery.trim()}”.` : `No notes in “${folder.name}” yet. Create your first note to get started.`;
        emp.append(p);
        if (!q) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'btn btn-accent btn-sm';
          btn.textContent = 'New note in this folder';
          btn.addEventListener('click', async () => {
            const targetId = folder.id;
            closeFolderView();
            await startNewNote(targetId);
          });
          emp.append(btn);
        }
        listHost.append(emp);
        return;
      }

      const list = document.createElement('div');
      list.className = 'fv-list';
      filtered.forEach(note => {
        const row = document.createElement('div');
        row.className = 'fv-row';
        row.dataset.fvNoteId = note.id;

        const main = document.createElement('div');
        main.className = 'fv-row-main';
        const titleLine = document.createElement('div');
        titleLine.className = 'fv-row-title-line';
        titleLine.innerHTML = SVG_FILE;
        const nt = document.createElement('strong');
        nt.textContent = note.title || 'Untitled';
        nt.title = 'Double-click to rename';
        const startNoteRename = () => beginInlineRename(nt, note.title || 'Untitled', async next => {
          await renameNoteById(note.id, next);
          if (store.persistence.activeFolderId === folder.id) openFolderView(folder.id, { skipSave: true });
        });
        nt.addEventListener('dblclick', e => {
          e.preventDefault(); e.stopPropagation();
          startNoteRename();
        });
        titleLine.append(nt);

        const prev = document.createElement('div');
        prev.className = 'fv-row-prev';
        prev.textContent = extractPreviewSnippet(note.source) || 'Empty note';
        main.append(titleLine, prev);

        const right = document.createElement('div');
        right.className = 'fv-row-right';
        const time = document.createElement('span');
        time.className = 'fv-row-time';
        time.textContent = formatRelativeTime(note.updatedAt);

        const rowActs = document.createElement('div');
        rowActs.className = 'fv-row-acts';

        const renBtn = document.createElement('button');
        renBtn.type = 'button'; renBtn.className = 'btn btn-xs btn-ghost'; renBtn.textContent = 'Rename';
        renBtn.addEventListener('click', e => { e.stopPropagation(); startNoteRename(); });

        const dupBtn = document.createElement('button');
        dupBtn.type = 'button'; dupBtn.className = 'btn btn-xs btn-ghost'; dupBtn.textContent = 'Duplicate';
        dupBtn.addEventListener('click', async e => {
          e.stopPropagation();
          await duplicateNote(note);
          closeFolderView();
        });

        const movBtn = document.createElement('button');
        movBtn.type = 'button'; movBtn.className = 'btn btn-xs btn-ghost'; movBtn.textContent = 'Move';
        movBtn.addEventListener('click', e => {
          e.stopPropagation();
          openCtxMenu(movBtn, [
            { head: 'Move note to' },
            { label: 'Unfiled (Files)', disabled: !note.folderId, onClick: async () => {
              await moveNoteToFolder(note.id, null);
              if (store.persistence.activeFolderId === folder.id) openFolderView(folder.id, { skipSave: true });
            }},
            ...store.persistence.folders
              .filter(f => f.id !== note.folderId)
              .sort((a, b) => getFolderPath(a.id).localeCompare(getFolderPath(b.id)))
              .map(f => ({
                label: getFolderPath(f.id),
                onClick: async () => {
                  await moveNoteToFolder(note.id, f.id);
                  if (store.persistence.activeFolderId === folder.id) openFolderView(folder.id, { skipSave: true });
                }
              }))
          ]);
        });

        const delBtn = document.createElement('button');
        delBtn.type = 'button'; delBtn.className = 'btn btn-xs btn-ghost btn-danger'; delBtn.textContent = 'Delete';
        delBtn.addEventListener('click', async e => {
          e.stopPropagation();
          await deleteSavedNote(note.id);
          if (store.persistence.activeFolderId === folder.id) openFolderView(folder.id, { skipSave: true });
        });

        rowActs.append(renBtn, dupBtn, movBtn, delBtn);
        right.append(time, rowActs);
        row.append(main, right);
        row.addEventListener('click', e => {
          if (nt.dataset.renaming === '1' || e.detail >= 2) return;
          closeFolderView();
          openSavedNote(note.id);
        });
        list.append(row);
      });
      listHost.append(list);
    };

    searchInput.addEventListener('input', e => {
      folderSearchQuery = e.target.value;
      renderFolderNotes();
    });

    renderFolderNotes();
    fv.replaceChildren(inner);
    renderNoteList();
    if (window.innerWidth <= 1024) setRailOpen(false);
  }

  function buildNoteMenuItems(note, onRename) {
    const siblings = sortNotesByOrder(store.persistence.notes.filter(n => (n.folderId || null) === (note.folderId || null)));
    const idx = siblings.findIndex(n => n.id === note.id);
    return [
      { label: 'Rename', hint: 'F2', onClick: onRename },
      { label: 'Duplicate', hint: 'Name (copy)', onClick: () => duplicateNote(note) },
      { label: 'Move up', disabled: idx <= 0, onClick: () => moveNoteStep(note.id, -1) },
      { label: 'Move down', disabled: idx < 0 || idx >= siblings.length - 1, onClick: () => moveNoteStep(note.id, 1) },
      { label: 'Move to…', hint: '▸', submenu: () => [
        { head: 'Move file to' },
        ...store.persistence.folders
          .sort((a, b) => getFolderPath(a.id).localeCompare(getFolderPath(b.id)))
          .map(f => ({
            label: getFolderPath(f.id),
            disabled: note.folderId === f.id,
            onClick: () => moveNoteToFolder(note.id, f.id)
          })),
        { label: 'No folder', disabled: !note.folderId, onClick: () => moveNoteToFolder(note.id, null) },
        { sep: true },
        { label: '+ New folder', onClick: async () => {
          const created = await promptCreateFolder(null);
          if (created) await moveNoteToFolder(note.id, created.id);
        }}
      ]},
      { sep: true },
      { label: 'Delete', danger: true, onClick: () => deleteSavedNote(note.id) }
    ];
  }

  function buildFolderMenuItems(folder, onRename, curDepth) {
    const siblings = sortFoldersByOrder(store.persistence.folders.filter(f => (f.parentId || null) === (folder.parentId || null)));
    const idx = siblings.findIndex(f => f.id === folder.id);
    return [
      { label: 'New note here', onClick: async () => { closeFolderView(); await startNewNote(folder.id); } },
      { label: 'New subfolder', hint: curDepth >= CONFIG.maxFolderDepth ? 'L3 max' : '', disabled: curDepth >= CONFIG.maxFolderDepth, onClick: () => promptCreateFolder(folder.id) },
      { sep: true },
      { label: 'Rename', hint: 'F2', onClick: onRename },
      { label: 'Duplicate', hint: 'with notes', onClick: () => duplicateFolderById(folder.id) },
      { label: 'Move up', disabled: idx <= 0, onClick: () => moveFolderStep(folder.id, -1) },
      { label: 'Move down', disabled: idx < 0 || idx >= siblings.length - 1, onClick: () => moveFolderStep(folder.id, 1) },
      { label: 'Move to…', hint: '▸', submenu: () => [
        { head: 'Move folder to' },
        ...store.persistence.folders
          .filter(t => t.id !== folder.id && canMoveFolder(folder.id, t.id))
          .sort((a, b) => getFolderPath(a.id).localeCompare(getFolderPath(b.id)))
          .map(t => ({
            label: getFolderPath(t.id),
            onClick: () => moveFolder(folder.id, t.id)
          })),
        { label: 'Top level', disabled: !folder.parentId, onClick: () => moveFolder(folder.id, null) },
        { sep: true },
        { label: '+ New folder', onClick: async () => {
          const created = await promptCreateFolder(null);
          if (created && canMoveFolder(folder.id, created.id)) await moveFolder(folder.id, created.id);
        }}
      ]},
      { sep: true },
      { label: 'Delete', danger: true, onClick: () => deleteFolderById(folder.id) }
    ];
  }

  function renderNoteList() {
    if (activeRenameCount > 0 && dom.noteList.querySelector('.inline-rename-input')) {
      pendingListRender = true;
      return;
    }
    const q = store.persistence.searchQuery.trim().toLowerCase();
    if (dom.noteCount) dom.noteCount.textContent = String(store.persistence.notes.length);
    if (dom.binCount) dom.binCount.textContent = String(store.persistence.trash.length);
    if (store.ui.railTab === 'recent') renderRecentList();
    dom.noteList.innerHTML = '';

    const matchNote = n => !q || (n.title || '').toLowerCase().includes(q) || (n.source || '').toLowerCase().includes(q) || getFolderPath(n.folderId).toLowerCase().includes(q);
    const sortedNotes = sortNotesByOrder(store.persistence.notes);
    const filteredNotes = sortedNotes.filter(matchNote);

    const clearDropClasses = el => el.classList.remove('is-drop-target', 'is-drop-before', 'is-drop-after', 'is-drop-invalid');

    const makeDropHandlers = (row, { onDropNote, onDropFolder, canAcceptFolder, allowBeforeAfter = false, onDropNoteAt = null, onDropFolderAt = null }) => {
      let dropZone = 'inside';
      row.addEventListener('dragover', e => {
        const types = [...(e.dataTransfer?.types || [])];
        const isNoteDrag = types.includes('application/x-plainform-note');
        const isFolderDrag = types.includes('application/x-plainform-folder');
        if (!isNoteDrag && !isFolderDrag) return;
        e.preventDefault();
        clearDropClasses(row);
        if (allowBeforeAfter) {
          const rect = row.getBoundingClientRect();
          const rel = (e.clientY - rect.top) / (rect.height || 1);
          if (isFolderDrag && onDropFolderAt && onDropNote) {
            // Folder row: top 28% = before, bottom 28% = after, middle = inside (subfolder)
            dropZone = rel < 0.28 ? 'before' : rel > 0.72 ? 'after' : 'inside';
          } else if (isNoteDrag && onDropNoteAt) {
            // Note row: top 50% = before, bottom 50% = after
            dropZone = rel < 0.5 ? 'before' : 'after';
          } else if (isFolderDrag && onDropFolderAt) {
            dropZone = rel < 0.5 ? 'before' : 'after';
          } else {
            dropZone = 'inside';
          }
        } else {
          dropZone = 'inside';
        }
        if (dropZone === 'before') row.classList.add('is-drop-before');
        else if (dropZone === 'after') row.classList.add('is-drop-after');
        else row.classList.add('is-drop-target');
      });
      row.addEventListener('dragleave', () => clearDropClasses(row));
      row.addEventListener('drop', async e => {
        const zone = dropZone;
        clearDropClasses(row);
        const noteId = e.dataTransfer?.getData('application/x-plainform-note');
        const folderId = e.dataTransfer?.getData('application/x-plainform-folder');
        if (noteId) {
          if ((zone === 'before' || zone === 'after') && onDropNoteAt) {
            e.preventDefault();
            await onDropNoteAt(noteId, zone);
          } else if (onDropNote) {
            e.preventDefault();
            await onDropNote(noteId);
          }
        } else if (folderId) {
          if ((zone === 'before' || zone === 'after') && onDropFolderAt) {
            e.preventDefault();
            await onDropFolderAt(folderId, zone);
          } else if (onDropFolder) {
            e.preventDefault();
            if (canAcceptFolder && !canAcceptFolder(folderId)) {
              notify('Cannot move folder there (loop or exceeds 3 levels).', { variant: 'error' });
              return;
            }
            await onDropFolder(folderId);
          }
        }
      });
    };

    const appendNoteRow = (note, container, parentDepth, isUnfiled = false) => {
      const row = document.createElement('div');
      row.className = `tree-row note-item${isUnfiled ? ' is-unfiled' : ''}${note.id === store.persistence.currentNoteId ? ' active' : ''}`;
      if (!isUnfiled) row.style.setProperty('--parent-depth', String(parentDepth));
      row.draggable = true;
      row.dataset.noteId = note.id;
      row.addEventListener('dragstart', e => {
        e.dataTransfer.setData('application/x-plainform-note', note.id);
        e.dataTransfer.effectAllowed = 'move';
        row.classList.add('is-dragging');
      });
      row.addEventListener('dragend', () => row.classList.remove('is-dragging'));

      makeDropHandlers(row, {
        allowBeforeAfter: true,
        onDropNoteAt: (dragNoteId, zone) => reorderNoteRelative(dragNoteId, note.id, zone)
      });

      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'tree-label-btn note-open';
      openBtn.innerHTML = SVG_FILE;
      const title = document.createElement('span');
      title.className = 'tree-label note-title';
      title.textContent = note.title || 'Untitled document';
      title.title = `${title.textContent} (double-click or F2 to rename)`;
      openBtn.append(title);

      let clickTimer = null;
      const startRename = () => {
        clearTimeout(clickTimer);
        beginInlineRename(title, note.title || 'Untitled document', next => renameNoteById(note.id, next));
      };
      openBtn.addEventListener('click', e => {
        if (title.dataset.renaming === '1' || e.detail >= 2) { clearTimeout(clickTimer); return; }
        clearTimeout(clickTimer);
        clickTimer = setTimeout(() => {
          if (title.dataset.renaming === '1') return;
          openSavedNote(note.id);
        }, 220);
      });
      openBtn.addEventListener('dblclick', e => {
        e.preventDefault(); e.stopPropagation();
        startRename();
      });
      openBtn.addEventListener('keydown', e => {
        if (title.dataset.renaming === '1') return;
        if (e.key === 'F2') { e.preventDefault(); startRename(); }
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'tree-del-btn';
      delBtn.innerHTML = SVG_TRASH;
      delBtn.title = `Delete ${title.textContent}`;
      delBtn.setAttribute('aria-label', `Delete ${title.textContent}`);
      delBtn.addEventListener('click', e => {
        e.stopPropagation();
        deleteSavedNote(note.id);
      });

      const moreBtn = document.createElement('button');
      moreBtn.type = 'button';
      moreBtn.className = 'tree-more-btn';
      moreBtn.innerHTML = SVG_MORE;
      moreBtn.setAttribute('aria-label', `Actions for ${title.textContent}`);
      moreBtn.addEventListener('click', e => {
        e.stopPropagation();
        openCtxMenu(moreBtn, buildNoteMenuItems(note, startRename));
      });
      row.addEventListener('contextmenu', e => {
        e.preventDefault();
        openCtxMenu(moreBtn, buildNoteMenuItems(note, startRename), e);
      });

      row.append(openBtn, delBtn, moreBtn);
      (container || dom.noteList).append(row);
    };

    // 1. Collapsible FOLDERS section with "+ New folder"
    const fHead = document.createElement('div');
    fHead.className = 'cgpt-sec-head';
    const fToggle = document.createElement('button');
    fToggle.type = 'button';
    fToggle.className = 'cgpt-sec-toggle';
    fToggle.setAttribute('aria-expanded', String(store.persistence.foldersSectionOpen));
    fToggle.innerHTML = `${store.persistence.foldersSectionOpen ? SVG_CHEV_DOWN : SVG_CHEV_RIGHT}<span>Folders</span>`;
    fToggle.addEventListener('click', () => {
      store.persistence.foldersSectionOpen = !store.persistence.foldersSectionOpen;
      savePrefs();
      renderNoteList();
    });
    const fAdd = document.createElement('button');
    fAdd.type = 'button';
    fAdd.className = 'cgpt-sec-add';
    fAdd.id = 'sidebar-new-folder-btn';
    fAdd.textContent = '+ New folder';
    fAdd.addEventListener('click', () => promptCreateFolder(null));
    fHead.append(fToggle, fAdd);
    dom.noteList.append(fHead);

    const appendFolderBranch = (parentId, depth, container = dom.noteList) => {
      const children = sortFoldersByOrder(
        store.persistence.folders.filter(f => (f.parentId || null) === parentId)
      );

      children.forEach(folder => {
        const hasMatch = !q || folder.name.toLowerCase().includes(q) ||
          filteredNotes.some(n => n.folderId && isSameOrDescendant(n.folderId, folder.id));
        if (!hasMatch) return;

        const childFolders = store.persistence.folders.filter(f => (f.parentId || null) === folder.id);
        const isOpen = q ? true : store.persistence.openFolderIds.has(folder.id);
        const isActiveFolder = store.persistence.activeFolderId === folder.id;
        const row = document.createElement('div');
        row.className = `tree-row tree-folder${isActiveFolder ? ' active' : ''}`;
        row.style.setProperty('--depth', String(depth));
        row.draggable = true;
        row.dataset.folderId = folder.id;
        row.addEventListener('dragstart', e => {
          e.dataTransfer.setData('application/x-plainform-folder', folder.id);
          e.dataTransfer.effectAllowed = 'move';
          row.classList.add('is-dragging');
        });
        row.addEventListener('dragend', () => row.classList.remove('is-dragging'));

        const chev = document.createElement('button');
        chev.type = 'button';
        chev.className = 'tree-chev';
        chev.setAttribute('aria-label', isOpen ? `Collapse ${folder.name}` : `Expand ${folder.name}`);
        chev.innerHTML = isOpen ? SVG_CHEV_DOWN : SVG_CHEV_RIGHT;
        chev.addEventListener('click', e => { e.stopPropagation(); toggleFolderOpen(folder.id); });

        const fBtn = document.createElement('button');
        fBtn.type = 'button';
        fBtn.className = 'tree-label-btn';
        fBtn.setAttribute('aria-expanded', String(isOpen));
        fBtn.innerHTML = isOpen ? SVG_FOLDER_OPEN : SVG_FOLDER_CLOSED;
        const fname = document.createElement('span');
        fname.className = 'tree-label';
        fname.textContent = folder.name;
        fname.title = `${folder.name} (click to ${isOpen ? 'collapse' : 'expand'}, double-click or F2 to rename)`;
        fBtn.append(fname);

        let fClickTimer = null;
        const startFolderRename = () => {
          clearTimeout(fClickTimer);
          beginInlineRename(fname, folder.name, next => renameFolderById(folder.id, next));
        };
        fBtn.addEventListener('click', e => {
          if (fname.dataset.renaming === '1' || e.detail >= 2) { clearTimeout(fClickTimer); return; }
          clearTimeout(fClickTimer);
          fClickTimer = setTimeout(() => {
            if (fname.dataset.renaming === '1') return;
            openFolderView(folder.id);
          }, 220);
        });
        fBtn.addEventListener('dblclick', e => {
          e.preventDefault(); e.stopPropagation();
          startFolderRename();
        });
        fBtn.addEventListener('keydown', e => {
          if (fname.dataset.renaming === '1') return;
          if (e.key === 'F2') { e.preventDefault(); startFolderRename(); }
        });

        const addHereBtn = document.createElement('button');
        addHereBtn.type = 'button';
        addHereBtn.className = 'tree-add-btn';
        addHereBtn.innerHTML = '<svg class="ico ico-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
        addHereBtn.title = `New note in ${folder.name}`;
        addHereBtn.setAttribute('aria-label', `New note in ${folder.name}`);
        addHereBtn.addEventListener('click', e => {
          e.stopPropagation();
          store.persistence.openFolderIds.add(folder.id);
          savePrefs();
          startNewNote(folder.id);
        });

        const cnt = document.createElement('span');
        cnt.className = 'tree-count';
        cnt.textContent = String(countNotesInFolderRecursive(folder.id));

        const curDepth = depth + 1;
        const moreBtn = document.createElement('button');
        moreBtn.type = 'button';
        moreBtn.className = 'tree-more-btn';
        moreBtn.innerHTML = SVG_MORE;
        moreBtn.setAttribute('aria-label', `Actions for folder ${folder.name}`);
        moreBtn.addEventListener('click', e => {
          e.stopPropagation();
          openCtxMenu(moreBtn, buildFolderMenuItems(folder, startFolderRename, curDepth));
        });
        row.addEventListener('contextmenu', e => {
          e.preventDefault();
          openCtxMenu(moreBtn, buildFolderMenuItems(folder, startFolderRename, curDepth), e);
        });

        makeDropHandlers(row, {
          allowBeforeAfter: true,
          onDropNote: noteId => moveNoteToFolder(noteId, folder.id),
          onDropFolder: dragId => moveFolder(dragId, folder.id),
          onDropFolderAt: (dragId, zone) => reorderFolderRelative(dragId, folder.id, zone),
          canAcceptFolder: dragId => canMoveFolder(dragId, folder.id)
        });

        const fDelBtn = document.createElement('button');
        fDelBtn.type = 'button';
        fDelBtn.className = 'tree-del-btn';
        fDelBtn.innerHTML = SVG_TRASH;
        fDelBtn.title = `Delete folder ${folder.name}`;
        fDelBtn.setAttribute('aria-label', `Delete folder ${folder.name}`);
        fDelBtn.addEventListener('click', e => {
          e.stopPropagation();
          deleteFolderById(folder.id);
        });

        row.append(chev, fBtn, cnt, addHereBtn, fDelBtn, moreBtn);
        container.append(row);

        if (isOpen) {
          const branch = document.createElement('div');
          branch.className = 'tree-children';
          branch.style.setProperty('--parent-depth', String(depth));
          appendFolderBranch(folder.id, depth + 1, branch);
          const folderNotes = filteredNotes.filter(n => (n.folderId || null) === folder.id);
          folderNotes.forEach(n => appendNoteRow(n, branch, depth, false));
          if (!childFolders.length && !folderNotes.length && !q) {
            const emptyHint = document.createElement('div');
            emptyHint.className = 'cgpt-empty-sec';
            emptyHint.style.paddingLeft = `${51 + depth * 16}px`;
            emptyHint.textContent = 'No notes yet — click + to add one.';
            branch.append(emptyHint);
          }
          container.append(branch);
        }
      });
    };

    if (store.persistence.foldersSectionOpen || q) {
      if (!store.persistence.folders.length) {
        const emp = document.createElement('div');
        emp.className = 'cgpt-empty-sec';
        emp.textContent = 'No folders yet.';
        dom.noteList.append(emp);
      } else {
        appendFolderBranch(null, 0);
        // Safe read-only fallback: surface any folder whose parentId is missing without altering IndexedDB
        const knownIds = new Set(store.persistence.folders.map(f => f.id));
        const orphans = store.persistence.folders.filter(f => f.parentId && !knownIds.has(f.parentId));
        orphans.forEach(orphan => appendFolderBranch(orphan.parentId, 0));
      }
    }

    // 2. FILES section — ONLY notes NOT in any folder, newest first
    const gap = document.createElement('div'); gap.className = 'cgpt-sec-gap';
    dom.noteList.append(gap);

    const nHead = document.createElement('div');
    nHead.className = 'cgpt-sec-head';
    const nLbl = document.createElement('span');
    nLbl.className = 'cgpt-sec-toggle';
    nLbl.style.cursor = 'default';
    nLbl.textContent = 'Files';
    const nAdd = document.createElement('button');
    nAdd.type = 'button';
    nAdd.className = 'tree-add-btn';
    nAdd.id = 'files-new-note-btn';
    nAdd.innerHTML = '<svg class="ico ico-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
    nAdd.title = 'New note outside folders';
    nAdd.setAttribute('aria-label', 'New note outside folders');
    nAdd.addEventListener('click', e => { e.stopPropagation(); startNewNote(null); });
    nHead.append(nLbl, nAdd);
    makeDropHandlers(nHead, {
      onDropNote: noteId => moveNoteToFolder(noteId, null),
      onDropFolder: folderId => moveFolder(folderId, null),
      canAcceptFolder: folderId => canMoveFolder(folderId, null)
    });
    dom.noteList.append(nHead);

    const unfiledNotes = filteredNotes.filter(n => !n.folderId);
    if (!unfiledNotes.length) {
      const emp = document.createElement('div');
      emp.className = 'cgpt-empty-sec';
      emp.textContent = q ? 'No matching files.' : 'Notes outside folders appear here.';
      dom.noteList.append(emp);
    } else {
      unfiledNotes.forEach(n => appendNoteRow(n, dom.noteList, 0, true));
    }
  }

  async function saveCurrentNote({ silent = false } = {}) {
    const src = store.editor.source;
    if (!hasNoteContent()) {
      if (!silent) notify('Nothing to save yet.');
      return false;
    }
    const now = Date.now();
    const id = store.persistence.currentNoteId || `n_${now}_${Math.random().toString(36).slice(2, 6)}`;
    const existing = store.persistence.notes.find(n => n.id === id);
    const title = store.editor.title.trim() || deriveTitle(src);
    const targetFolderForOrder = existing ? (existing.folderId || null) : (store.editor.pendingFolderId || null);
    const sameFolderNotes = store.persistence.notes.filter(n => (n.folderId || null) === targetFolderForOrder && n.id !== id);
    const note = {
      id,
      title,
      titleLocked: store.editor.titleLocked,
      folderId: targetFolderForOrder,
      order: existing && typeof existing.order === 'number' ? existing.order : nextTopOrder(sameFolderNotes),
      source: src,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
      documentTheme: store.settings.theme,
      fontSize: store.settings.fontSize,
      pageSize: store.settings.pageSize,
      orientation: store.settings.orientation,
      assets: serializeAssets(),
      version: 2
    };

    const prevNotes = store.persistence.notes;
    const prevId = store.persistence.currentNoteId;
    const prevTitle = store.editor.title;

    if (store.persistence.storageMode === 'indexeddb') {
      try {
        await idbOp('notes', 'readwrite', os => os.put(note));
      } catch {
        setSaveStatus('error', 'Failed');
        if (!silent) notify('Storage unavailable — could not save note.', { variant: 'error' });
        store.persistence.notes = prevNotes;
        store.persistence.currentNoteId = prevId;
        store.editor.title = prevTitle;
        return false;
      }
    }

    store.persistence.notes = [note, ...prevNotes.filter(n => n.id !== id)];
    store.persistence.currentNoteId = id;
    store.editor.pendingFolderId = null;
    if (!silent) {
      store.editor.title = title;
      dom.docName.value = title;
    }
    store.editor.lastSavedSignature = currentSignature();
    store.persistence.dirty = false;
    store.editor.resetPoint = { title, source: src, assets: serializeAssets() };
    if (!silent && store.persistence.storageMode === 'indexeddb') {
      try {
        await idbOp('kv', 'readwrite', os => os.put({
          key: 'draft',
          value: { title: store.editor.title, source: src, currentNoteId: id, assets: serializeAssets(), updatedAt: now }
        }));
      } catch {}
    }
    renderNoteList();
    updateHeaderNoteButtons();
    setSaveStatus('saved', 'Saved');
    if (!silent) notify(`Saved “${title}”.`);
    return true;
  }

  async function duplicateNote(sourceNote = null) {
    const base = sourceNote || (hasNoteContent() ? {
      title: store.editor.title.trim() || deriveTitle(store.editor.source),
      source: store.editor.source,
      documentTheme: store.settings.theme,
      fontSize: store.settings.fontSize,
      pageSize: store.settings.pageSize,
      orientation: store.settings.orientation,
      assets: serializeAssets()
    } : null);
    if (!base) return notify('Nothing to duplicate yet.');
    const now = Date.now();
    const copyTitle = `${(base.title || 'Untitled document').replace(/\s+\(copy(?:\s+\d+)?\)$/i, '')} (copy)`.slice(0, 120);
    const copySibs = store.persistence.notes.filter(n => (n.folderId || null) === (base.folderId || null));
    const copy = {
      ...base,
      id: `n_${now}_${Math.random().toString(36).slice(2, 6)}`,
      title: copyTitle,
      titleLocked: true,
      order: nextTopOrder(copySibs),
      createdAt: now,
      updatedAt: now,
      assets: Array.isArray(base.assets) ? base.assets.map(a => ({ ...a })) : [],
      version: 1
    };
    if (store.persistence.storageMode === 'indexeddb') {
      try {
        await idbOp('notes', 'readwrite', os => os.put(copy));
      } catch {
        setSaveStatus('error', 'Failed');
        return notify('Could not duplicate note — storage error.', { variant: 'error' });
      }
    }
    store.persistence.notes = [copy, ...store.persistence.notes];
    renderNoteList();
    await openSavedNote(copy.id);
    notify(`Duplicated as “${copyTitle}”.`);
  }

  async function openSavedNote(id) {
    const note = store.persistence.notes.find(n => n.id === id);
    if (!note) return;
    if (store.persistence.dirty && hasNoteContent() && id !== store.persistence.currentNoteId) {
      const choice = await confirmAction({
        title: 'Unsaved changes',
        message: 'Save changes to your current document before opening another note?',
        buttons: [
          { label: 'Cancel', value: 'cancel' },
          { label: 'Discard', value: 'discard', variant: 'btn-danger' },
          { label: 'Save first', value: 'save', variant: 'btn-accent' }
        ]
      });
      if (choice === 'cancel') return;
      if (choice === 'save') {
        const saved = await saveCurrentNote();
        if (!saved) return;
      }
    }

    if (store.persistence.activeFolderId) closeFolderView();
    store.persistence.currentNoteId = note.id;
    store.editor.title = note.title || '';
    store.editor.titleLocked = typeof note.titleLocked === 'boolean' ? note.titleLocked : true;
    store.editor.source = note.source || '';
    dom.docName.value = store.editor.title;
    dom.ta.value = store.editor.source;
    store.settings.theme = CONFIG.themes.includes(note.documentTheme) ? note.documentTheme : 'classic';
    if (typeof note.fontSize === 'number') store.settings.fontSize = note.fontSize;
    if (CONFIG.pageSizes[note.pageSize]) store.settings.pageSize = note.pageSize;
    if (note.orientation === 'portrait' || note.orientation === 'landscape') store.settings.orientation = note.orientation;
    restoreAssets(note.assets);
    store.editor.lastSavedSignature = currentSignature();
    store.persistence.dirty = false;
    resetHistory(store.editor.source);
    store.editor.resetPoint = { title: store.editor.title, source: store.editor.source, assets: serializeAssets() };
    applyDocumentAppearance();
    renderNoteList();
    updateHeaderNoteButtons();
    renderDocument();
    if (store.persistence.storageMode === 'indexeddb') {
      try {
        await idbOp('kv', 'readwrite', os => os.put({
          key: 'draft',
          value: { title: store.editor.title, source: store.editor.source, currentNoteId: note.id, assets: serializeAssets(), updatedAt: Date.now() }
        }));
      } catch {}
    }
    setSaveStatus('saved', 'Saved');
    if (window.innerWidth <= 1024) setRailOpen(false);
  }

  function extractPreviewSnippet(src) {
    const clean = (src || '')
      .replace(/```[\s\S]*?```|~~~[\s\S]*?~~~/g, ' [code] ')
      .replace(/!\[[^\]]*\]\([^)]*\)/g, ' [image] ')
      .replace(/^#{1,6}\s+.*$/gm, '')
      .replace(/[#>*_`~|]+/g, ' ')
      .replace(/\\\[|\\\]|\\\(|\\\)|\$\$/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return clean ? clean.slice(0, 110) : 'No preview text yet';
  }

  function renderRecentList() {
    const el = $('recent-list');
    if (!el) return;
    if (activeRenameCount > 0 && el.querySelector('.inline-rename-input')) {
      pendingRecentRender = true;
      return;
    }
    const q = store.persistence.searchQuery.trim().toLowerCase();
    const sorted = [...store.persistence.notes].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    const filtered = q
      ? sorted.filter(n =>
          (n.title || '').toLowerCase().includes(q) ||
          (n.source || '').toLowerCase().includes(q) ||
          getFolderPath(n.folderId).toLowerCase().includes(q))
      : sorted;

    el.innerHTML = '';
    if (!filtered.length) {
      const empty = document.createElement('div');
      empty.className = 'note-empty';
      empty.textContent = q ? 'No matching recent files.' : 'No saved notes yet.';
      el.append(empty);
      return;
    }

    filtered.forEach(note => {
      const card = document.createElement('div');
      card.className = `rc-row${note.id === store.persistence.currentNoteId ? ' active' : ''}`;

      const top = document.createElement('div');
      top.className = 'rc-top';

      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'rc-open-btn';
      openBtn.innerHTML = SVG_FILE;
      const title = document.createElement('span');
      title.className = 'rc-title';
      title.textContent = note.title || 'Untitled document';
      title.title = `${title.textContent} (double-click or F2 to rename)`;
      openBtn.append(title);
      let rcTimer = null;
      const startRcRename = () => {
        clearTimeout(rcTimer);
        beginInlineRename(title, note.title || 'Untitled document', next => renameNoteById(note.id, next));
      };
      openBtn.addEventListener('click', e => {
        if (title.dataset.renaming === '1' || e.detail >= 2) { clearTimeout(rcTimer); return; }
        clearTimeout(rcTimer);
        rcTimer = setTimeout(() => {
          if (title.dataset.renaming === '1') return;
          openSavedNote(note.id);
        }, 220);
      });
      openBtn.addEventListener('dblclick', e => {
        e.preventDefault(); e.stopPropagation();
        startRcRename();
      });
      openBtn.addEventListener('keydown', e => {
        if (title.dataset.renaming === '1') return;
        if (e.key === 'F2') { e.preventDefault(); startRcRename(); }
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'tree-del-btn';
      delBtn.innerHTML = SVG_TRASH;
      delBtn.title = `Delete ${title.textContent}`;
      delBtn.setAttribute('aria-label', `Delete ${title.textContent}`);
      delBtn.addEventListener('click', e => {
        e.stopPropagation();
        deleteSavedNote(note.id);
      });

      const moreBtn = document.createElement('button');
      moreBtn.type = 'button';
      moreBtn.className = 'tree-more-btn';
      moreBtn.innerHTML = SVG_MORE;
      moreBtn.setAttribute('aria-label', `Actions for ${title.textContent}`);
      moreBtn.addEventListener('click', e => {
        e.stopPropagation();
        openCtxMenu(moreBtn, [
          { label: 'Rename', hint: 'F2', onClick: startRcRename },
          { label: 'Move to…', hint: '▸', submenu: () => [
            { head: 'Move note to' },
            { label: 'Unfiled', disabled: !note.folderId, onClick: () => moveNoteToFolder(note.id, null) },
            ...store.persistence.folders
              .sort((a, b) => getFolderPath(a.id).localeCompare(getFolderPath(b.id)))
              .map(f => ({
                label: getFolderPath(f.id),
                disabled: note.folderId === f.id,
                onClick: () => moveNoteToFolder(note.id, f.id)
              }))
          ]},
          { label: 'Duplicate', onClick: () => duplicateNote(note) },
          { sep: true },
          { label: 'Delete', danger: true, onClick: () => deleteSavedNote(note.id) }
        ]);
      });

      top.append(openBtn, delBtn, moreBtn);

      const prev = document.createElement('div');
      prev.className = 'rc-preview';
      prev.textContent = extractPreviewSnippet(note.source);
      prev.addEventListener('click', () => openSavedNote(note.id));

      const meta = document.createElement('div');
      meta.className = 'rc-meta';
      const folderPill = document.createElement('span');
      folderPill.className = 'rc-folder';
      folderPill.textContent = getFolderPath(note.folderId);
      const time = document.createElement('span');
      time.textContent = formatRelativeTime(note.updatedAt);
      meta.append(folderPill, time);

      card.append(top, prev, meta);
      el.append(card);
    });
  }

  function setRailTab(tab) {
    store.ui.railTab = tab === 'bin' ? 'bin' : tab === 'recent' ? 'recent' : 'notes';
    const isBin = store.ui.railTab === 'bin';
    const isRecent = store.ui.railTab === 'recent';
    document.querySelectorAll('[data-rail-tab]').forEach(btn => {
      const on = btn.dataset.railTab === store.ui.railTab;
      btn.setAttribute('aria-selected', String(on));
      btn.setAttribute('aria-pressed', String(on));
    });
    dom.noteList.hidden = isBin || isRecent;
    if ($('recent-list')) $('recent-list').hidden = !isRecent;
    dom.binList.hidden = !isBin;
    // Keep the 3-tab bar always visible; hide New note & Search on Bin
    if ($('new-btn')) $('new-btn').hidden = isBin;
    if ($('rail-search-wrap')) $('rail-search-wrap').hidden = isBin;
    if ($('rail-bin-foot')) $('rail-bin-foot').hidden = !isBin;
    if ($('empty-bin-btn')) $('empty-bin-btn').disabled = store.persistence.trash.length === 0;
    if ($('rail-heading')) $('rail-heading').textContent = isBin ? 'Recovery bin' : isRecent ? 'Recent' : 'Library';
    if (isBin) renderBinList();
    else if (isRecent) renderRecentList();
    else renderNoteList();
  }

  function renderBinList() {
    const sorted = [...store.persistence.trash].sort((a, b) => (b.deletedAt || 0) - (a.deletedAt || 0));
    if (dom.binCount) dom.binCount.textContent = String(sorted.length);
    const emptyBtn = $('empty-bin-btn');
    if (emptyBtn) emptyBtn.disabled = sorted.length === 0;
    if (!dom.binList) return;
    dom.binList.innerHTML = '';

    if (!sorted.length) {
      const empty = document.createElement('li');
      empty.className = 'note-empty';
      empty.textContent = 'Recovery bin is empty. Deleted notes stay here so you can restore them anytime.';
      dom.binList.append(empty);
      return;
    }

    sorted.forEach(item => {
      const li = document.createElement('li');
      li.className = 'note-item';
      const info = document.createElement('div');
      info.className = 'note-open';
      const title = document.createElement('span');
      title.className = 'note-title';
      title.textContent = item.title || 'Untitled document';
      const meta = document.createElement('span');
      meta.className = 'note-meta';
      meta.textContent = `Deleted ${formatRelativeTime(item.deletedAt)}`;
      info.append(title, meta);

      const acts = document.createElement('div');
      acts.className = 'bin-actions';
      const resBtn = document.createElement('button');
      resBtn.type = 'button';
      resBtn.className = 'bin-act-btn';
      resBtn.textContent = 'Restore';
      resBtn.title = `Restore ${title.textContent}`;
      resBtn.addEventListener('click', () => restoreFromBin(item.id));

      const permBtn = document.createElement('button');
      permBtn.type = 'button';
      permBtn.className = 'bin-act-btn is-del';
      permBtn.textContent = 'Delete forever';
      permBtn.title = `Delete ${title.textContent} permanently`;
      permBtn.addEventListener('click', () => permanentlyDeleteFromBin(item.id));

      acts.append(resBtn, permBtn);
      li.append(info, acts);
      dom.binList.append(li);
    });
  }

  async function moveToTrash(noteObj) {
    const entry = { ...noteObj, deletedAt: Date.now() };
    if (store.persistence.storageMode === 'indexeddb') {
      try {
        await idbOp('trash', 'readwrite', os => os.put(entry));
      } catch {
        setSaveStatus('error', 'Failed');
        notify('Storage unavailable — could not move note to Recovery Bin. Your note was kept.', { variant: 'error' });
        return null;
      }
    }
    store.persistence.trash = [entry, ...store.persistence.trash.filter(x => x.id !== entry.id)];
    renderBinList();
    return entry;
  }

  async function restoreFromBin(id) {
    const entry = store.persistence.trash.find(x => x.id === id);
    if (!entry) return;
    const { deletedAt, ...restored } = entry;
    restored.updatedAt = Date.now();
    // Return to original folder if it still exists, otherwise Unfiled
    const folderExists = restored.folderId && store.persistence.folders.some(f => f.id === restored.folderId);
    restored.folderId = folderExists ? restored.folderId : null;
    if (store.persistence.storageMode === 'indexeddb') {
      try {
        await idbOp('notes', 'readwrite', os => os.put(restored));
        await idbOp('trash', 'readwrite', os => os.delete(id));
      } catch {
        notify('Storage unavailable — could not restore note. It remains in the Recovery Bin.', { variant: 'error' });
        return;
      }
    }
    store.persistence.trash = store.persistence.trash.filter(x => x.id !== id);
    store.persistence.notes = [restored, ...store.persistence.notes.filter(x => x.id !== restored.id)];
    renderBinList();
    renderNoteList();
    renderRecentList();
    renderDocument();
    notify(`Restored “${restored.title}” from Recovery Bin.`, {
      variant: 'accent',
      duration: 5000,
      actionLabel: 'Open',
      onAction: () => openSavedNote(restored.id)
    });
  }

  async function permanentlyDeleteFromBin(id) {
    const entry = store.persistence.trash.find(x => x.id === id);
    if (!entry) return;
    const choice = await confirmAction({
      title: 'Delete permanently?',
      message: `“${entry.title || 'Untitled document'}” will be removed from the Recovery Bin and cannot be recovered.`,
      buttons: [
        { label: 'Cancel', value: 'cancel' },
        { label: 'Delete forever', value: 'delete', variant: 'btn-danger' }
      ]
    });
    if (choice !== 'delete') return;
    if (store.persistence.storageMode === 'indexeddb') {
      try {
        await idbOp('trash', 'readwrite', os => os.delete(id));
      } catch {
        notify('Storage unavailable — could not delete item from Recovery Bin.', { variant: 'error' });
        return;
      }
    }
    store.persistence.trash = store.persistence.trash.filter(x => x.id !== id);
    renderBinList();
    notify(`Permanently deleted “${entry.title || 'Untitled document'}”.`);
  }

  async function emptyBin() {
    if (!store.persistence.trash.length) return;
    const count = store.persistence.trash.length;
    const choice = await confirmAction({
      title: 'Empty recovery bin?',
      message: `All ${count} item${count === 1 ? '' : 's'} in the Recovery Bin will be permanently deleted.`,
      buttons: [
        { label: 'Cancel', value: 'cancel' },
        { label: 'Empty bin', value: 'empty', variant: 'btn-danger' }
      ]
    });
    if (choice !== 'empty') return;
    if (store.persistence.storageMode === 'indexeddb') {
      try {
        await idbOp('trash', 'readwrite', os => os.clear());
      } catch {
        notify('Storage unavailable — could not empty Recovery Bin.', { variant: 'error' });
        return;
      }
    }
    store.persistence.trash = [];
    renderBinList();
    notify('Recovery bin emptied.');
  }

  function pickNextNoteAfterDelete(deletedNote) {
    const remaining = [...store.persistence.notes].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    if (!remaining.length) return null;
    const sameFolder = remaining.find(n => (n.folderId || null) === (deletedNote?.folderId || null));
    return sameFolder || remaining[0];
  }

  async function clearEditorToEmpty() {
    clearTimeout(draftTimer);
    store.persistence.currentNoteId = null;
    store.editor.title = '';
    store.editor.titleLocked = false;
    store.editor.source = '';
    store.editor.resetPoint = null;
    store.persistence.dirty = false;
    dom.docName.value = '';
    dom.ta.value = '';
    store.assets.map.clear();
    store.editor.lastSavedSignature = currentSignature();
    resetHistory('');
    renderAssetStrip();
    renderNoteList();
    updateHeaderNoteButtons();
    setSaveStatus('saved', 'Saved');
    renderDocument();
    await persistDraft();
  }

  async function deleteCurrentNote() {
    const savedNote = store.persistence.currentNoteId
      ? store.persistence.notes.find(n => n.id === store.persistence.currentNoteId)
      : null;
    if (!savedNote && !hasNoteContent()) {
      updateHeaderNoteButtons();
      return;
    }
    const label = savedNote?.title || store.editor.title.trim() || deriveTitle(store.editor.source);
    const snapshot = savedNote
      ? { ...savedNote, source: store.editor.source, title: label, assets: serializeAssets() }
      : {
          id: `n_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          title: label,
          source: store.editor.source,
          createdAt: Date.now(),
          updatedAt: Date.now(),
          documentTheme: store.settings.theme,
          fontSize: store.settings.fontSize,
          pageSize: store.settings.pageSize,
          orientation: store.settings.orientation,
          assets: serializeAssets(),
          version: 2
        };

    const trashed = await moveToTrash(snapshot);
    if (!trashed) return;
    if (savedNote) {
      if (store.persistence.storageMode === 'indexeddb') {
        try {
          await idbOp('notes', 'readwrite', os => os.delete(savedNote.id));
        } catch {
          notify('Storage unavailable — could not finish deleting note. Your note was kept.', { variant: 'error' });
          return;
        }
      }
      store.persistence.notes = store.persistence.notes.filter(x => x.id !== savedNote.id);
    }

    const next = pickNextNoteAfterDelete(savedNote);
    if (next) {
      store.persistence.dirty = false;
      await openSavedNote(next.id);
    } else {
      await clearEditorToEmpty();
    }
    renderBinList();
    if (store.ui.railTab === 'recent') renderRecentList();
    notify(`Moved “${label}” to Bin.`, {
      duration: 6000,
      actionLabel: 'Undo',
      onAction: async () => {
        await restoreFromBin(snapshot.id);
        await openSavedNote(snapshot.id);
      }
    });
  }

  async function deleteSavedNote(id) {
    const note = store.persistence.notes.find(n => n.id === id);
    if (!note) return;
    const trashed = await moveToTrash(note);
    if (!trashed) return;
    if (store.persistence.storageMode === 'indexeddb') {
      try {
        await idbOp('notes', 'readwrite', os => os.delete(id));
      } catch {
        notify('Storage unavailable — could not finish deleting note. Your note was kept.', { variant: 'error' });
        return;
      }
    }
    const wasOpen = store.persistence.currentNoteId === id;
    store.persistence.notes = store.persistence.notes.filter(x => x.id !== id);
    if (wasOpen) {
      const next = pickNextNoteAfterDelete(note);
      if (next) {
        store.persistence.dirty = false;
        await openSavedNote(next.id);
      } else {
        await clearEditorToEmpty();
      }
    }
    renderNoteList();
    renderBinList();
    if (store.ui.railTab === 'recent') renderRecentList();
    updateHeaderNoteButtons();
    notify(`Moved “${note.title || 'Untitled'}” to Bin.`, {
      duration: 6000,
      actionLabel: 'Undo',
      onAction: async () => {
        await restoreFromBin(note.id);
        if (wasOpen) await openSavedNote(note.id);
      }
    });
  }

  function renderLauncherRecentList(query = '') {
    const q = query.trim().toLowerCase();
    const sorted = [...store.persistence.notes].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    const filtered = q
      ? sorted.filter(n => (n.title || '').toLowerCase().includes(q) || (n.source || '').toLowerCase().includes(q))
      : sorted;

    const list = $('launcher-recent-list');
    const empty = $('launcher-empty');
    list.innerHTML = '';
    if (!filtered.length) {
      empty.textContent = q ? 'No matching saved notes.' : 'No saved notes yet.';
      empty.hidden = false;
      return;
    }
    empty.hidden = true;
    const dotColors = {
      'classic': '#F8F4EA', 'dark-classic': '#000000', 'essential': '#FFFFFF',
      'sepia': '#F3E7CE', 'graph': '#F9FBFC', 'sage': '#EDF3EC'
    };
    filtered.forEach(note => {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'launcher-recent-item';
      const left = document.createElement('span');
      left.className = 'launcher-recent-left';
      const dot = document.createElement('span');
      dot.className = 'launcher-theme-dot';
      dot.style.background = dotColors[note.documentTheme] || '#F8F4EA';
      const name = document.createElement('span');
      name.className = 'launcher-recent-title';
      name.textContent = note.title || 'Untitled document';
      left.append(dot, name);
      const time = document.createElement('span');
      time.className = 'launcher-recent-time';
      time.textContent = formatRelativeTime(note.updatedAt);
      btn.append(left, time);
      btn.addEventListener('click', () => {
        closeDialog('workspace-launcher');
        openSavedNote(note.id);
      });
      li.append(btn);
      list.append(li);
    });
  }

  function openWorkspaceLauncher() {
    const hasDraft = hasNoteContent();
    const contBtn = $('launch-continue-btn');
    contBtn.hidden = !hasDraft;
    if (hasDraft) {
      const title = store.editor.title.trim() || deriveTitle(store.editor.source);
      const words = store.editor.source.trim() ? store.editor.source.trim().split(/\s+/).length : 0;
      const metaParts = [];
      if (words) metaParts.push(`${words.toLocaleString()} word${words === 1 ? '' : 's'}`);
      if (store.assets.map.size) metaParts.push(`${store.assets.map.size} image${store.assets.map.size === 1 ? '' : 's'}`);
      metaParts.push(CONFIG.themeLabels[store.settings.theme] || 'Classic');
      $('launch-continue-title').textContent = `Continue “${title}”`;
      $('launch-continue-meta').textContent = metaParts.join(' · ');
    }

    const dupBtn = $('launch-duplicate-btn');
    if (dupBtn) dupBtn.hidden = !hasDraft;

    const search = $('launcher-search');
    if (search) search.value = '';
    renderLauncherRecentList('');

    const binBtn = $('launch-bin-btn');
    const binLen = store.persistence.trash.length;
    binBtn.hidden = binLen === 0;
    $('launch-bin-count').textContent = String(binLen);

    openDialog('workspace-launcher');
  }

  function nextUntitledName() {
    const used = new Set(store.persistence.notes.map(n => (n.title || '').trim()));
    if (!used.has('Untitled')) return 'Untitled';
    let idx = 2;
    while (used.has(`Untitled ${idx}`)) idx++;
    return `Untitled ${idx}`;
  }

  async function startNewNote(targetFolderId = undefined) {
    if (store.persistence.dirty && hasNoteContent()) {
      const choice = await confirmAction({
        title: 'Start a new note?',
        message: 'Your current document has unsaved edits.',
        buttons: [
          { label: 'Cancel', value: 'cancel' },
          { label: 'Discard', value: 'discard', variant: 'btn-danger' },
          { label: 'Save first', value: 'save', variant: 'btn-accent' }
        ]
      });
      if (choice === 'cancel') return;
      if (choice === 'save') {
        const saved = await saveCurrentNote();
        if (!saved) return;
      }
    }
    clearTimeout(draftTimer);
    const folderId = typeof targetFolderId === 'string' && store.persistence.folders.some(f => f.id === targetFolderId)
      ? targetFolderId
      : null;

    if (folderId) {
      store.persistence.foldersSectionOpen = true;
      store.persistence.openFolderIds.add(folderId);
      savePrefs();
    }
    store.editor.pendingFolderId = null;
    if (store.persistence.activeFolderId) closeFolderView();
    if (store.ui.railTab === 'bin') setRailTab('notes');

    const title = nextUntitledName();
    const now = Date.now();
    const sibs = store.persistence.notes.filter(n => (n.folderId || null) === folderId);
    const note = {
      id: `n_${now}_${Math.random().toString(36).slice(2, 6)}`,
      title,
      titleLocked: false,
      folderId,
      order: nextTopOrder(sibs),
      source: '',
      createdAt: now,
      updatedAt: now,
      documentTheme: 'classic',
      fontSize: store.settings.fontSize,
      pageSize: store.settings.pageSize,
      orientation: store.settings.orientation,
      assets: [],
      version: 2
    };

    if (store.persistence.storageMode === 'indexeddb') {
      try {
        await idbOp('notes', 'readwrite', os => os.put(note));
      } catch {
        setSaveStatus('error', 'Failed');
        notify('Storage unavailable — could not create note.', { variant: 'error' });
        return;
      }
    }

    store.persistence.notes = [note, ...store.persistence.notes];
    if (store.persistence.activeFolderId) closeFolderView();
    store.persistence.currentNoteId = note.id;
    store.settings.theme = 'classic';
    store.editor.title = title;
    store.editor.titleLocked = false;
    store.editor.source = '';
    store.persistence.dirty = false;
    dom.docName.value = title;
    dom.ta.value = '';
    store.assets.map.clear();
    store.editor.lastSavedSignature = currentSignature();
    resetHistory('');
    store.editor.resetPoint = { title, source: '', assets: [] };
    applyDocumentAppearance();
    renderAssetStrip();
    renderNoteList();
    if (store.ui.railTab === 'recent') renderRecentList();
    updateHeaderNoteButtons();
    renderDocument();
    await persistDraft();
    setSaveStatus('saved', 'Saved');
    // Scroll newly created note into view & focus editor
    const rowEl = dom.noteList.querySelector(`[data-note-id="${note.id}"]`);
    rowEl?.scrollIntoView({ block: 'nearest' });
    dom.ta.focus();
    notify(`Created ${title}`);
  }

  async function loadSampleDocument({ forceConfirm = false } = {}) {
    if ((store.persistence.dirty || forceConfirm) && hasNoteContent()) {
      const choice = await confirmAction({
        title: 'Load sample document?',
        message: 'Your current document has unsaved edits.',
        buttons: [
          { label: 'Cancel', value: 'cancel' },
          { label: 'Discard', value: 'discard', variant: 'btn-danger' },
          { label: 'Save first', value: 'save', variant: 'btn-accent' }
        ]
      });
      if (choice === 'cancel') return false;
      if (choice === 'save') {
        const saved = await saveCurrentNote();
        if (!saved) return false;
      }
    }
    clearTimeout(draftTimer);
    store.persistence.currentNoteId = null;
    store.editor.title = SAMPLE_TITLE;
    store.editor.titleLocked = true;
    store.editor.source = SAMPLE_SOURCE;
    dom.docName.value = SAMPLE_TITLE;
    dom.ta.value = SAMPLE_SOURCE;
    store.assets.map.clear();
    buildSampleCharts(store.settings.theme).forEach(a => store.assets.map.set(a.id, a));
    renderAssetStrip();
    store.editor.resetPoint = { title: SAMPLE_TITLE, source: SAMPLE_SOURCE, assets: serializeAssets() };
    resetHistory(SAMPLE_SOURCE);
    store.persistence.dirty = true;
    renderNoteList();
    updateHeaderNoteButtons();
    renderDocument();
    scheduleDraftSave();
    notify('Business study sample loaded.');
    return true;
  }

  /* 13. UI WIRING, SPLITTER, SHORTCUTS & LANDING CHOREOGRAPHY
     ------------------------------------------------------------------------ */
  function setDocumentTheme(theme) {
    if (!CONFIG.themes.includes(theme)) return;
    store.settings.theme = theme;
    // Affect the current note only — never overwrite the Classic default for new blank pages
    if (store.persistence.currentNoteId) {
      const curId = store.persistence.currentNoteId;
      const existing = store.persistence.notes.find(n => n.id === curId);
      if (existing) {
        const updated = { ...existing, documentTheme: theme };
        store.persistence.notes = store.persistence.notes.map(n => n.id === curId ? updated : n);
        if (store.persistence.storageMode === 'indexeddb') {
          idbOp('notes', 'readwrite', os => os.put(updated)).catch(() => {});
        }
      }
    }
    // Re-tint built-in sample charts seamlessly so they match Classic / Dark Classic / Essential
    if (store.assets.map.has('img_sample_rev') || store.assets.map.has('img_sample_growth') || store.assets.map.has('img_sample_mix')) {
      buildSampleCharts(theme).forEach(a => {
        if (store.assets.map.has(a.id)) store.assets.map.set(a.id, a);
      });
      renderAssetStrip();
      renderDocument();
    } else {
      applyDocumentAppearance();
    }
  }

  function setFontSize(size) {
    const clamped = Math.max(CONFIG.fontMin, Math.min(CONFIG.fontMax, Math.round(size * 2) / 2));
    store.settings.fontSize = clamped;
    applyDocumentAppearance();
    savePrefs();
  }

  function setPageSize(size) {
    if (!CONFIG.pageSizes[size]) return;
    store.settings.pageSize = size;
    applyDocumentAppearance();
    savePrefs();
  }

  function setOrientation(orient) {
    if (orient !== 'portrait' && orient !== 'landscape') return;
    store.settings.orientation = orient;
    applyDocumentAppearance();
    savePrefs();
  }

  function setViewMode(mode) {
    store.settings.viewMode = mode;
    renderDocument();
  }

  function setRailOpen(open) {
    store.ui.railOpen = open;
    dom.notesRail.classList.toggle('is-open', open);
    dom.notesRail.setAttribute('aria-hidden', String(!open));
    dom.railToggleBtn.setAttribute('aria-expanded', String(open));
  }

  function setMobileView(view, { persist = true } = {}) {
    if (!['edit', 'preview', 'both'].includes(view)) return;
    store.ui.mobileView = view;
    store.settings.viewLayout = view;
    dom.wsBody.dataset.mobileView = view;
    document.querySelectorAll('[data-mobile-tab]').forEach(btn => {
      const on = btn.dataset.mobileTab === view;
      btn.setAttribute('aria-selected', String(on));
      btn.setAttribute('aria-pressed', String(on));
    });
    if (persist) savePrefs();
    requestAnimationFrame(updatePageEstimate);
  }

  function applySplit(pct) {
    const clamped = Math.max(24, Math.min(64, pct));
    store.settings.splitPct = clamped;
    document.documentElement.style.setProperty('--editor-ratio', `${clamped}%`);
    dom.splitter.setAttribute('aria-valuenow', String(Math.round(clamped)));
  }

  function wireSplitter() {
    let dragging = false;
    const onMove = e => {
      if (!dragging) return;
      const rect = $('split-container').getBoundingClientRect();
      if (!rect.width) return;
      const pct = ((e.clientX - rect.left) / rect.width) * 100;
      applySplit(pct);
    };
    const onUp = () => {
      if (!dragging) return;
      dragging = false;
      document.body.classList.remove('is-resizing');
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      savePrefs();
      updatePageEstimate();
    };
    dom.splitter.addEventListener('pointerdown', e => {
      dragging = true;
      document.body.classList.add('is-resizing');
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      e.preventDefault();
    });
    dom.splitter.addEventListener('dblclick', () => {
      applySplit(CONFIG.defaultSplitPct);
      savePrefs();
      updatePageEstimate();
    });
    dom.splitter.addEventListener('keydown', e => {
      if (e.key === 'ArrowLeft') { e.preventDefault(); applySplit(store.settings.splitPct - 2); savePrefs(); }
      if (e.key === 'ArrowRight') { e.preventDefault(); applySplit(store.settings.splitPct + 2); savePrefs(); }
      if (e.key === 'Home') { e.preventDefault(); applySplit(CONFIG.defaultSplitPct); savePrefs(); }
    });
  }

  async function enterWorkspace(withSample = false) {
    store.ui.inWorkspace = true;
    phaseTimers.forEach(clearTimeout);
    phaseTimers = [];
    const hadUnsaved = store.persistence.dirty && hasNoteContent();
    if (store.persistence.activeFolderId) closeFolderView();
    dom.app.hidden = false;
    dom.cover.classList.add('is-leaving');
    // Sidebar is closed by default on EVERY entry, desktop and phone
    setRailOpen(false);

    if (withSample) {
      setTimeout(async () => {
        dom.cover.hidden = true;
        updatePageEstimate();
        await loadSampleDocument({ forceConfirm: hadUnsaved });
        setRailOpen(false);
        dom.ta.focus({ preventScroll: true });
      }, REDUCED_MOTION ? 0 : 240);
      return;
    }

    // Save any unsaved previous draft FIRST; if saving fails, keep it on screen and tell the user!
    if (hadUnsaved) {
      const ok = await saveCurrentNote({ silent: true });
      if (!ok) {
        notify('Could not save your previous draft — kept on screen.', { variant: 'error' });
        setRailTab('notes');
        renderNoteList();
        renderRecentList();
        updateHeaderNoteButtons();
        setTimeout(() => {
          dom.cover.hidden = true;
          updatePageEstimate();
          dom.ta.focus({ preventScroll: true });
        }, REDUCED_MOTION ? 0 : 240);
        return;
      }
    }

    clearTimeout(draftTimer);
    store.editor.pendingFolderId = null;
    store.persistence.activeFolderId = null;
    store.persistence.currentNoteId = null;
    store.settings.theme = 'classic';
    store.editor.title = '';
    store.editor.titleLocked = false;
    store.editor.source = '';
    store.editor.resetPoint = null;
    store.persistence.dirty = false;
    dom.docName.value = '';
    dom.ta.value = '';
    store.assets.map.clear();
    store.editor.lastSavedSignature = currentSignature();
    resetHistory('');
    applyDocumentAppearance();
    renderAssetStrip();
    setRailTab('notes');
    renderNoteList();
    renderRecentList();
    updateHeaderNoteButtons();
    setSaveStatus('saved', 'Saved');
    renderDocument();
    // Do NOT create a file in IndexedDB until the user types or adds an image

    setTimeout(() => {
      dom.cover.hidden = true;
      updatePageEstimate();
      dom.ta.focus({ preventScroll: true });
    }, REDUCED_MOTION ? 0 : 240);
  }

  function returnToCover() {
    store.ui.inWorkspace = false;
    setRailOpen(false);
    dom.cover.hidden = false;
    dom.cover.scrollTop = 0;
    requestAnimationFrame(() => {
      dom.cover.classList.remove('is-leaving');
      if (!REDUCED_MOTION) playTransformation();
    });
  }

  /* Landing page transformation continuous loop (while on cover & not reduced-motion) */
  let phaseTimers = [];
  function playTransformation() {
    const frame = $('transform-frame');
    if (!frame) return;
    const spans = [...document.querySelectorAll('#t-phases span')];
    phaseTimers.forEach(clearTimeout);
    phaseTimers = [];
    const width = frame.clientWidth || 560;
    frame.style.setProperty('--scan-w', `${width}px`);
    frame.classList.remove('is-playing', 'is-settled');
    void frame.offsetWidth;
    if (REDUCED_MOTION) {
      frame.classList.add('is-settled');
      spans.forEach((s, i) => s.classList.toggle('on', i === 3));
      return;
    }
    frame.classList.add('is-playing');
    [0, 520, 1200, 2150].forEach((ms, idx) => {
      phaseTimers.push(setTimeout(() => {
        spans.forEach((s, i) => s.classList.toggle('on', i === idx));
        if (idx === 3) frame.classList.add('is-settled');
      }, ms));
    });
    // Loop continuously while the landing page is visible
    phaseTimers.push(setTimeout(() => {
      if (!store.ui.inWorkspace && !dom.cover.hidden && !REDUCED_MOTION) {
        playTransformation();
      }
    }, 3900));
  }

  const STAGE_ITEMS = [
    {
      label: '01 · Structure & Math',
      meta: 'Faithful rendering',
      dark: false,
      html: () => {
        const eq = window.MathJax?.tex2svg
          ? (() => {
              const node = window.MathJax.tex2svg(String.raw`\boxed{x=\frac{-b\pm\sqrt{b^2-4ac}}{2a}}`, { display: true });
              node.querySelectorAll('mjx-assistive-mml').forEach(el => el.remove());
              return node.outerHTML;
            })()
          : '<div style="font:400 1.4rem var(--font-document)">[ x = (−b ± √(b² − 4ac)) / 2a ]</div>';
        return `<div class="stage-eq-box">${eq}</div>
          <div class="stage-strip"><span>Rendered once</span><span>Exact blank-line spacing</span></div>`;
      }
    },
    {
      label: '02 · Tables & Charts',
      meta: 'Ruled rows & figures',
      dark: false,
      html: () => `<table class="stage-table">
          <thead><tr><th>Quarter</th><th>Revenue</th><th>Growth</th></tr></thead>
          <tbody>
            <tr><td>Q2 2026</td><td>$510K</td><td>+6.3%</td></tr>
            <tr><td>Q3 2026</td><td>$590K</td><td>+5.4%</td></tr>
            <tr><td>Q4 2026</td><td>$720K</td><td>+10.8%</td></tr>
          </tbody>
        </table>
        <div class="stage-strip"><span>Headers repeat on export</span><span>Charts stay sharp</span></div>`
    },
    {
      label: '03 · Folders & Flow',
      meta: 'Project-style organization',
      dark: false,
      html: () => `<div class="stage-folder-mock">
          <div class="sfm-head"><span>▾ &nbsp;Quarterly Reports</span><span style="font-family:var(--font-mono);font-size:10px;opacity:0.7">3 notes</span></div>
          <div class="sfm-item is-act"><span>Q4 Business Review</span><small>just now</small></div>
          <div class="sfm-item"><span>Board Summary Draft</span><small>2h ago</small></div>
          <div class="sfm-item"><span>Hiring Plan Notes</span><small>Yesterday</small></div>
        </div>
        <div class="stage-strip"><span>Drag to reorder</span><span>Dedicated folder pages</span></div>`
    },
    {
      label: '04 · Publishing',
      meta: '6 document-only themes',
      dark: true,
      html: () => `<div class="stage-theme-grid is-six">
          <div class="stage-theme-card" style="background:#F8F4EA;color:#24211C;border:1px solid #DDD5C3">
            <strong>Classic</strong><span>Warm ivory</span>
            <div class="stage-theme-lines"><i></i><i></i></div>
          </div>
          <div class="stage-theme-card" style="background:#000000;color:#E8E6E1;border:1px solid #6B5A36">
            <strong>Dark Classic</strong><span>Black &amp; gold</span>
            <div class="stage-theme-lines"><i></i><i></i></div>
          </div>
          <div class="stage-theme-card" style="background:#FFFFFF;color:#111111;border:1px solid #CCCCCC">
            <strong>Essential</strong><span>Crisp white</span>
            <div class="stage-theme-lines"><i></i><i></i></div>
          </div>
          <div class="stage-theme-card" style="background:#F3E7CE;color:#2F2418;border:1px solid #D6C29C">
            <strong>Sepia</strong><span>Parchment</span>
            <div class="stage-theme-lines"><i></i><i></i></div>
          </div>
          <div class="stage-theme-card is-graph-card">
            <strong>Graph</strong><span>Square grid</span>
            <div class="stage-theme-lines"><i></i><i></i></div>
          </div>
          <div class="stage-theme-card" style="background:#EDF3EC;color:#1E2B21;border:1px solid #C5D6C3">
            <strong>Sage</strong><span>Soft green</span>
            <div class="stage-theme-lines"><i></i><i></i></div>
          </div>
        </div>`
    }
  ];

  function showStage(idx) {
    const body = $('stage-body');
    const content = $('stage-content');
    if (!body || !content) return;
    if (idx === store.ui.activeStage) return;
    store.ui.activeStage = idx;
    const item = STAGE_ITEMS[idx];
    document.querySelectorAll('.story-step').forEach(s => s.classList.toggle('on', +s.dataset.s === idx));
    if ($('stage-label')) $('stage-label').textContent = item.label;
    if ($('stage-meta')) $('stage-meta').textContent = item.meta;
    content.classList.add('swapping');
    setTimeout(() => {
      body.classList.toggle('is-dark', item.dark);
      content.innerHTML = item.html();
      content.classList.remove('swapping');
    }, REDUCED_MOTION ? 0 : 120);
  }

  function populateMobileStages() {
    document.querySelectorAll('[data-mobile-stage]').forEach(el => {
      const item = STAGE_ITEMS[+el.dataset.mobileStage];
      if (!item) return;
      el.innerHTML = `<div class="stage-body${item.dark ? ' is-dark' : ''}">${item.html()}</div>`;
    });
  }

  function wireEvents() {
    // Landing navigation
    dom.cover.addEventListener('scroll', () => {
      dom.coverNav.classList.toggle('scrolled', dom.cover.scrollTop > 12);
    }, { passive: true });
    $('enter-top').addEventListener('click', () => enterWorkspace(false));
    $('footer-open-btn')?.addEventListener('click', () => enterWorkspace(false));
    document.querySelectorAll('[data-enter]').forEach(btn =>
      btn.addEventListener('click', () => enterWorkspace(btn.dataset.enter === 'sample')));
    $('replay')?.addEventListener('click', playTransformation);

    // Interactive 6-theme switcher right on the landing page
    document.querySelectorAll('[data-pick-theme]').forEach(btn => {
      btn.addEventListener('click', () => {
        const theme = btn.dataset.pickTheme;
        if (!CONFIG.themes.includes(theme)) return;
        document.querySelectorAll('[data-pick-theme]').forEach(b => {
          const active = b === btn;
          b.classList.toggle('is-on', active);
          b.setAttribute('aria-pressed', String(active));
        });
        const docLayer = document.querySelector('.t-doc');
        if (docLayer) {
          docLayer.dataset.demoTheme = theme;
          const labelSpan = docLayer.querySelector('.t-head span:last-child');
          if (labelSpan) labelSpan.textContent = `${CONFIG.themeLabels[theme]} · A4`;
        }
      });
    });
    $('back-cover').addEventListener('click', returnToCover);
    $('overview-btn').addEventListener('click', returnToCover);

    // Dialog triggers
    $('shortcuts-btn').addEventListener('click', () => openDialog('shortcuts-dialog'));
    $('footer-shortcuts-btn').addEventListener('click', () => openDialog('shortcuts-dialog'));
    $('footer-privacy-btn').addEventListener('click', () => openDialog('privacy-dialog'));
    document.querySelectorAll('[data-close-dialog]').forEach(btn =>
      btn.addEventListener('click', () => closeDialog(btn.dataset.closeDialog)));
    document.querySelectorAll('.dialog-backdrop').forEach(bd => {
      bd.addEventListener('click', e => { if (e.target === bd) bd.hidden = true; });
    });

    // Story narrative
    document.querySelectorAll('.story-step').forEach(step =>
      step.addEventListener('click', () => showStage(+step.dataset.s)));
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver(entries => {
        const visible = entries.filter(e => e.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible.length) showStage(+visible[0].target.dataset.s);
      }, { root: dom.cover, rootMargin: '-38% 0px -38% 0px', threshold: [0.05, 0.25, 0.5] });
      document.querySelectorAll('.story-step').forEach(s => io.observe(s));
    }

    // Notes rail & Recovery Bin
    dom.railToggleBtn.addEventListener('click', () => setRailOpen(!store.ui.railOpen));
    $('rail-close-btn').addEventListener('click', () => setRailOpen(false));
    $('rail-backdrop').addEventListener('click', () => setRailOpen(false));
    document.querySelectorAll('[data-rail-tab]').forEach(btn =>
      btn.addEventListener('click', () => setRailTab(btn.dataset.railTab)));
    $('empty-bin-btn').addEventListener('click', emptyBin);
    $('save-btn').addEventListener('click', saveCurrentNote);
    $('new-btn').addEventListener('click', () => startNewNote());

    // Always-visible workspace header Save / New / Delete / Recent buttons
    $('ws-save-btn').addEventListener('click', () => saveCurrentNote({ silent: false }));
    $('ws-new-btn').addEventListener('click', () => startNewNote());
    $('ws-delete-btn').addEventListener('click', deleteCurrentNote);
    $('rail-bin-btn')?.addEventListener('click', () => {
      setRailTab(store.ui.railTab === 'bin' ? 'notes' : 'bin');
    });
    $('ws-recent-btn').addEventListener('click', () => {
      setRailTab('recent');
      setRailOpen(true);
      setTimeout(() => dom.noteSearch?.focus(), 60);
    });
    $('editor-more-btn')?.addEventListener('click', e => {
      e.stopPropagation();
      const pop = $('editor-more-popover');
      const willOpen = pop.hidden;
      closeAllPopovers();
      pop.hidden = !willOpen;
      $('editor-more-btn').setAttribute('aria-expanded', String(willOpen));
    });
    $('export-menu-btn')?.addEventListener('click', e => {
      e.stopPropagation();
      const pop = $('export-popover');
      const willOpen = pop.hidden;
      closeAllPopovers();
      pop.hidden = !willOpen;
      $('export-menu-btn').setAttribute('aria-expanded', String(willOpen));
    });
    dom.noteSearch.addEventListener('input', e => {
      store.persistence.searchQuery = e.target.value;
      if (store.ui.railTab === 'recent') renderRecentList();
      else renderNoteList();
    });
    $('export-all-btn').addEventListener('click', () => {
      if (!store.persistence.notes.length) return notify('No saved notes to export.');
      const text = store.persistence.notes
        .map(n => `=== ${n.title} ===\n\n${buildPlainDocument(n.source)}`)
        .join('\n\n\n────────────────────────────────────────\n\n\n');
      downloadBlob(new Blob([text], { type: 'text/plain;charset=utf-8' }), 'plainform-notes.txt');
      notify('Exported all saved notes as plain text.');
    });
    $('backup-json-btn').addEventListener('click', () => {
      if (!store.persistence.notes.length && !store.persistence.folders.length && !store.persistence.trash.length) {
        return notify('Nothing to back up yet.');
      }
      const json = JSON.stringify({
        app: 'Plainform',
        version: 2,
        exportedAt: new Date().toISOString(),
        folders: store.persistence.folders,
        notes: store.persistence.notes,
        trash: store.persistence.trash
      }, null, 2);
      downloadBlob(new Blob([json], { type: 'application/json' }), 'plainform-backup.json');
      notify('Downloaded JSON backup (notes, folders and bin).');
    });
    $('restore-json-input')?.addEventListener('change', async e => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      await restoreBackupFile(file);
    });
    $('new-folder-btn')?.addEventListener('click', () => {
      const parentId = store.persistence.activeFolderId && store.persistence.activeFolderId !== '__unfiled__'
        ? store.persistence.activeFolderId
        : null;
      promptCreateFolder(parentId);
    });

    // Top file-name inline rename (double-click, F2, or Rename button; Enter/blur saves, Esc cancels, empty keeps old)
    let docTitleBeforeEdit = '';
    let docTitleEditing = false;
    const startDocTitleEdit = () => {
      if (docTitleEditing) return;
      docTitleEditing = true;
      docTitleBeforeEdit = store.editor.title;
      dom.docName.readOnly = false;
      dom.docName.focus();
      dom.docName.select();
    };
    const finishDocTitleEdit = save => {
      if (!docTitleEditing) return;
      docTitleEditing = false;
      const trimmed = dom.docName.value.trim().slice(0, 120);
      dom.docName.readOnly = true;
      if (!save || !trimmed) {
        // Esc or empty keeps old name
        dom.docName.value = docTitleBeforeEdit;
        store.editor.title = docTitleBeforeEdit;
        return;
      }
      store.editor.title = trimmed;
      dom.docName.value = trimmed;
      store.editor.titleLocked = true;
      store.persistence.dirty = true;
      updateHeaderNoteButtons();
      renderNoteList();
      scheduleDraftSave();
      if (trimmed !== docTitleBeforeEdit) notify(`Renamed to “${trimmed}”.`);
    };
    dom.docName.addEventListener('dblclick', startDocTitleEdit);
    $('doc-rename-btn')?.addEventListener('click', startDocTitleEdit);
    dom.docName.addEventListener('keydown', e => {
      if (dom.docName.readOnly) {
        if (e.key === 'F2') { e.preventDefault(); startDocTitleEdit(); }
        return;
      }
      if (e.key === 'Enter') { e.preventDefault(); finishDocTitleEdit(true); dom.docName.blur(); }
      else if (e.key === 'Escape') { e.preventDefault(); finishDocTitleEdit(false); dom.docName.blur(); }
    });
    dom.docName.addEventListener('blur', () => {
      if (docTitleEditing) finishDocTitleEdit(true);
    });
    dom.docName.addEventListener('input', e => {
      // Also support programmatic input events cleanly
      if (docTitleEditing) return;
      store.editor.title = e.target.value;
      if (e.target.value.trim()) store.editor.titleLocked = true;
      store.persistence.dirty = true;
      updateHeaderNoteButtons();
      renderNoteList();
      scheduleDraftSave();
    });
    let histTimer;
    dom.ta.addEventListener('input', () => {
      store.editor.source = dom.ta.value;
      store.persistence.dirty = true;
      syncAutoTitle();
      clearTimeout(histTimer);
      histTimer = setTimeout(() => pushHistory(store.editor.source), 250);
      updateHeaderNoteButtons();
      scheduleRender();
      scheduleDraftSave();
    });

    // Guarantee Ctrl/Cmd+A, Ctrl/Cmd+Z, Ctrl/Cmd+Y / Ctrl+Shift+Z always work in the source editor
    dom.ta.addEventListener('keydown', e => {
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;
      const k = e.key.toLowerCase();
      if (k === 'a') {
        e.preventDefault();
        dom.ta.focus();
        dom.ta.setSelectionRange(0, dom.ta.value.length);
      } else if (k === 'z' && !e.shiftKey) {
        if (store.editor.historyIndex > 0) {
          e.preventDefault();
          clearTimeout(histTimer);
          pushHistory(dom.ta.value);
          // Step back one before the snapshot we just ensured
          if (store.editor.historyIndex > 0) undoEditor();
        }
      } else if (k === 'y' || (k === 'z' && e.shiftKey)) {
        if (store.editor.historyIndex < store.editor.history.length - 1) {
          e.preventDefault();
          redoEditor();
        }
      }
    });

    // Editor toolbar: Undo, Redo, Select All, Clean, Sample, Clear, Reset
    $('undo-btn').addEventListener('click', () => {
      clearTimeout(histTimer);
      undoEditor();
    });
    $('redo-btn').addEventListener('click', () => {
      clearTimeout(histTimer);
      redoEditor();
    });
    $('select-all-btn').addEventListener('click', () => {
      dom.ta.focus();
      dom.ta.setSelectionRange(0, dom.ta.value.length);
      notify(`Selected ${dom.ta.value.length.toLocaleString()} characters.`);
    });

    // Rich clipboard paste & image paste (also save resetPoint on first paste)
    dom.ta.addEventListener('paste', e => {
      const dt = e.clipboardData;
      if (!dt) return;
      if (!store.editor.source.trim()) {
        setTimeout(() => {
          if (store.editor.source.trim() && !store.editor.resetPoint) {
            store.editor.resetPoint = { title: store.editor.title, source: store.editor.source, assets: serializeAssets() };
          }
        }, 50);
      }
      if (dt.files?.length && [...dt.files].some(f => f.type.startsWith('image/'))) {
        e.preventDefault();
        addImageFiles(dt.files);
        return;
      }
      const html = dt.getData('text/html');
      if (html && /katex|<img|<table|mjx-container|<math/i.test(html)) {
        e.preventDefault();
        const doc = new DOMParser().parseFromString(html, 'text/html');
        const md = htmlNodeToMd(doc.body).replace(/\n{3,}/g, '\n\n').trim();
        insertAtCursor(md);
        notify('Converted formatted equations, tables or images from clipboard.');
      }
    });

    // File picker & drag-and-drop images
    $('file-input').addEventListener('change', e => {
      if (e.target.files?.length) addImageFiles(e.target.files);
      e.target.value = '';
    });
    let dragDepth = 0;
    dom.editorPane.addEventListener('dragenter', e => {
      if ([...(e.dataTransfer?.types || [])].includes('Files')) {
        e.preventDefault();
        dragDepth++;
        $('drop-overlay').hidden = false;
      }
    });
    dom.editorPane.addEventListener('dragover', e => e.preventDefault());
    dom.editorPane.addEventListener('dragleave', () => {
      dragDepth = Math.max(0, dragDepth - 1);
      if (!dragDepth) $('drop-overlay').hidden = true;
    });
    dom.editorPane.addEventListener('drop', e => {
      dragDepth = 0;
      $('drop-overlay').hidden = true;
      if (e.dataTransfer?.files?.length) {
        e.preventDefault();
        addImageFiles(e.dataTransfer.files);
      }
    });

    // Editor toolbar actions
    $('clean-btn').addEventListener('click', () => {
      const before = store.editor.source;
      const after = cleanRaw(before);
      if (after === before) return notify('Source is already clean.');
      pushHistory(before);
      setEditorSource(after, { recordHistory: true, immediate: true });
      notify('Cleaned pasted formatting artifacts.', {
        duration: 6000,
        actionLabel: 'Undo',
        onAction: () => undoEditor()
      });
    });
    $('sample-btn').addEventListener('click', () => {
      loadSampleDocument();
    });
    $('clear-btn').addEventListener('click', () => {
      if (!store.editor.source && !store.assets.map.size) return;
      const prev = { source: store.editor.source, title: store.editor.title, assets: serializeAssets() };
      pushHistory(prev.source);
      store.editor.source = '';
      dom.ta.value = '';
      store.assets.map.clear();
      store.persistence.dirty = true;
      pushHistory('');
      renderAssetStrip();
      updateHeaderNoteButtons();
      renderDocument();
      scheduleDraftSave();
      dom.ta.focus();
      notify('Editor cleared.', {
        duration: 6000,
        actionLabel: 'Undo',
        onAction: () => {
          store.editor.title = prev.title;
          dom.docName.value = prev.title;
          restoreAssets(prev.assets);
          undoEditor();
        }
      });
    });
    $('reset-btn').addEventListener('click', () => {
      // Reset to last saved note, or initial reset point (first paste/sample), or blank
      const savedNote = store.persistence.currentNoteId
        ? store.persistence.notes.find(n => n.id === store.persistence.currentNoteId)
        : null;
      const target = savedNote
        ? { title: savedNote.title || '', source: savedNote.source || '', assets: savedNote.assets || [], label: `saved note “${savedNote.title}”` }
        : store.editor.resetPoint
          ? { ...store.editor.resetPoint, label: 'original pasted state' }
          : null;

      if (!target) {
        if (!store.editor.source && !store.editor.title) return notify('Nothing to reset.');
        pushHistory(store.editor.source);
        store.editor.title = '';
        dom.docName.value = '';
        setEditorSource('', { recordHistory: true, immediate: true });
        notify('Editor reset to blank.', { duration: 6000, actionLabel: 'Undo', onAction: () => undoEditor() });
        return;
      }

      if (target.source === store.editor.source && target.title === store.editor.title) {
        return notify(`Already matches ${target.label}.`);
      }
      const prev = { title: store.editor.title, source: store.editor.source, assets: serializeAssets() };
      pushHistory(prev.source);
      store.editor.title = target.title;
      dom.docName.value = target.title;
      restoreAssets(target.assets);
      setEditorSource(target.source, { recordHistory: true, immediate: true });
      notify(`Reset to ${target.label}.`, {
        duration: 6000,
        actionLabel: 'Undo',
        onAction: () => {
          store.editor.title = prev.title;
          dom.docName.value = prev.title;
          restoreAssets(prev.assets);
          undoEditor();
        }
      });
    });

    // Math retry if failed
    dom.mathStatusBtn.addEventListener('click', () => {
      if (store.render.mathStatus === 'error') {
        notify('Retrying math engine initialization…');
        initMathJax();
      } else {
        notify(`Math engine: ${dom.mathStatusBtn.textContent} · ${mathCache.size} cached equations.`);
      }
    });

    // Document toolbar
    dom.themeSelect.addEventListener('change', e => setDocumentTheme(e.target.value));
    dom.fsDec.addEventListener('click', () => setFontSize(store.settings.fontSize - CONFIG.fontStep));
    dom.fsInc.addEventListener('click', () => setFontSize(store.settings.fontSize + CONFIG.fontStep));
    dom.fsMenuBtn.addEventListener('click', e => {
      e.stopPropagation();
      const willOpen = dom.fsPopover.hidden;
      closeAllPopovers();
      dom.fsPopover.hidden = !willOpen;
      dom.fsMenuBtn.setAttribute('aria-expanded', String(willOpen));
    });
    dom.fsSlider.addEventListener('input', e => setFontSize(Number(e.target.value)));
    dom.pageSize.addEventListener('change', e => setPageSize(e.target.value));
    document.querySelectorAll('[data-orient]').forEach(btn =>
      btn.addEventListener('click', () => setOrientation(btn.dataset.orient)));
    document.querySelectorAll('[data-view-mode]').forEach(btn =>
      btn.addEventListener('click', () => setViewMode(btn.dataset.viewMode)));

    // Output actions
    dom.pdfBtn?.addEventListener('click', () => { closeAllPopovers(); exportPDF(); });
    dom.imgMenuBtn?.addEventListener('click', e => {
      e.stopPropagation();
      const willOpen = dom.imgPopover.hidden;
      closeAllPopovers();
      dom.imgPopover.hidden = !willOpen;
      dom.imgMenuBtn.setAttribute('aria-expanded', String(willOpen));
    });
    $('export-png-btn').addEventListener('click', () => exportImages('png'));
    $('export-jpg-btn').addEventListener('click', () => exportImages('jpeg'));
    async function saveSelectablePDF() {
      if (!store.editor.source.trim() && store.assets.map.size === 0) return notify('Nothing to export yet.');
      closeAllPopovers();
      if (renderTimer) {
        clearTimeout(renderTimer);
        renderTimer = null;
        await renderDocument();
      }
      const spec = getPageSpec();
      const bgMap = {
        'classic': '#F8F4EA', 'dark-classic': '#000000', 'essential': '#FFFFFF',
        'sepia': '#F3E7CE', 'graph': '#F9FBFC', 'sage': '#EDF3EC'
      };
      let useLight = false;
      if (store.settings.theme === 'dark-classic') {
        const choice = await confirmAction({
          title: 'Save on a light page?',
          message: 'Dark Classic uses a pure black background (#000000). Switch to a light page for this PDF to save ink?',
          buttons: [
            { label: 'Cancel', value: 'cancel' },
            { label: 'Keep Dark Classic', value: 'dark' },
            { label: 'Save light', value: 'light', variant: 'btn-accent' }
          ]
        });
        if (choice === 'cancel') return;
        useLight = choice === 'light';
      }

      const prevClass = dom.out.className;
      const prevTitle = document.title;
      const prevPrintBg = document.documentElement.style.getPropertyValue('--print-page-bg');
      const rawTitle = store.editor.title.trim() || deriveTitle(store.editor.source) || 'plainform-document';
      const desiredName = rawTitle
        .replace(/[<>:"/\\|?*\x00-\x1F—–]+/g, '-')
        .replace(/\s+/g, '-')
        .replace(/-+/g, '-')
        .replace(/^[-.\s]+|[-.\s]+$/g, '')
        .slice(0, 96) || 'plainform-document';
      const printBg = useLight ? '#FFFFFF' : (bgMap[store.settings.theme] || '#FFFFFF');

      if (useLight) dom.out.className = 'paper essential';
      document.documentElement.style.setProperty('--print-page-bg', printBg);
      syncDynamicPrintPage(spec, printBg);
      document.title = desiredName;

      notify('Choose “Save as PDF” in the print dialog (enable “Background graphics” for theme colours).', { duration: 7000 });

      let restoreTimer = null;
      const restore = () => {
        if (restoreTimer) { clearTimeout(restoreTimer); restoreTimer = null; }
        dom.out.className = prevClass;
        document.title = prevTitle;
        const restoredBg = prevPrintBg || (bgMap[store.settings.theme] || '#FFFFFF');
        document.documentElement.style.setProperty('--print-page-bg', restoredBg);
        syncDynamicPrintPage(spec, restoredBg);
        window.removeEventListener('afterprint', restore);
      };
      window.addEventListener('afterprint', restore);
      restoreTimer = setTimeout(restore, 6000);
      await new Promise(r => setTimeout(r, 80));
      window.print();
    }

    $('print-btn').addEventListener('click', saveSelectablePDF);
    $('copy-btn').addEventListener('click', async () => {
      if (!store.editor.source.trim()) return notify('Nothing to copy yet.');
      const text = store.settings.viewMode === 'plain' ? buildPlainDocument(store.editor.source) : store.editor.source;
      try {
        await navigator.clipboard.writeText(text);
        notify(store.settings.viewMode === 'plain' ? 'Copied clean readable plain text.' : 'Copied document source.');
      } catch {
        const tmp = document.createElement('textarea');
        tmp.value = text;
        tmp.style.cssText = 'position:fixed;opacity:0;';
        document.body.append(tmp);
        tmp.select();
        try {
          document.execCommand('copy');
          notify(store.settings.viewMode === 'plain' ? 'Copied clean readable plain text.' : 'Copied document source.');
        } catch {
          notify('Clipboard permission blocked.', { variant: 'error' });
        }
        tmp.remove();
      }
    });

    // Mobile view tabs
    document.querySelectorAll('[data-mobile-tab]').forEach(btn =>
      btn.addEventListener('click', () => setMobileView(btn.dataset.mobileTab)));

    // Close popovers & explorer context menu on outside click
    document.addEventListener('click', e => {
      if (!e.target.closest('.menu-wrap')) closeAllPopovers();
      if (!e.target.closest('.ctx-menu') && !e.target.closest('.tree-more-btn')) closeCtxMenu();
    });

    // Keyboard shortcuts
    document.addEventListener('keydown', e => {
      const mod = e.metaKey || e.ctrlKey;
      const inEditable = e.target.matches?.('input, textarea, select, [contenteditable]');

      if (e.key === 'Escape') {
        closeAllPopovers();
        closeCtxMenu();
        ['shortcuts-dialog', 'privacy-dialog', 'confirm-dialog', 'workspace-launcher'].forEach(closeDialog);
        if (store.ui.railOpen && window.innerWidth <= 1024) setRailOpen(false);
        return;
      }
      if (!store.ui.inWorkspace) return;

      if (mod && e.key.toLowerCase() === 's') {
        e.preventDefault();
        saveCurrentNote();
      } else if (mod && e.key.toLowerCase() === 'e') {
        e.preventDefault();
        saveSelectablePDF();
      } else if (mod && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        setRailOpen(!store.ui.railOpen);
      } else if (e.altKey && !mod && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        startNewNote();
      } else if (e.key === '?' && !inEditable && !mod) {
        e.preventDefault();
        openDialog('shortcuts-dialog');
      }
    });

    wireSplitter();
  }

  /* 14. BOOT SEQUENCE
     ------------------------------------------------------------------------ */
  async function initMathJax() {
    const wait = () => new Promise(resolve => {
      let tries = 0;
      const tick = () => {
        if (window.MathJax?.startup?.promise) return resolve(true);
        if (++tries > 120) return resolve(false);
        setTimeout(tick, 150);
      };
      tick();
    });

    const loaded = await wait();
    if (!loaded) {
      updateMathStatus('error', 'Math unavailable · Retry');
      return;
    }

    try {
      await window.MathJax.startup.promise;
      ensureMathJaxStyles();
      updateMathStatus('ready', 'Math ready');

      // Upgrade hero Gaussian integral equation with crisp MathJax SVG
      if ($('hero-eq')) {
        const eq = window.MathJax.tex2svg(String.raw`\boxed{\int_{-\infty}^{\infty} e^{-x^2}\,dx = \sqrt{\pi}}`, { display: true });
        eq.querySelectorAll('mjx-assistive-mml').forEach(el => el.remove());
        $('hero-eq').replaceChildren(eq);
      }

      // Refresh stage 0 and mobile stages
      const cur = store.ui.activeStage;
      store.ui.activeStage = -1;
      showStage(cur >= 0 ? cur : 0);
      populateMobileStages();

      // Re-render workspace if it has equations
      if (store.editor.source.trim()) renderDocument();
    } catch {
      updateMathStatus('error', 'Math unavailable · Retry');
    }
  }

  async function boot() {
    loadPrefsSync();
    const initialView = store.settings.viewLayout || (window.innerWidth <= 860 ? 'edit' : 'both');
    setMobileView(initialView, { persist: false });
    applySplit(store.settings.splitPct);
    applyDocumentAppearance();
    wireEvents();
    showStage(0);
    populateMobileStages();
    // Start hero Gaussian scan right as the center entrance veil fades away
    if (document.body.classList.contains('is-intro-active')) {
      const waitVeil = () => {
        if (!document.body.classList.contains('is-intro-active')) playTransformation();
        else setTimeout(waitVeil, 80);
      };
      waitVeil();
    } else {
      playTransformation();
    }

    await initStorage();
    updateHeaderNoteButtons();
    renderDocument();
    probeVectorServer();
    initMathJax();
  }

  boot();
})();
