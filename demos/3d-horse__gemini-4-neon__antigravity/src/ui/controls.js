import './styles.css';

const SPEED_MIN = 0.25;
const SPEED_MAX = 2.0;
const SPEED_STEP = 0.05;

const GAIT_OPTIONS = [
  { id: 'idle', label: 'Idle' },
  { id: 'walk', label: 'Walk' },
  { id: 'trot', label: 'Trot' },
  { id: 'canter', label: 'Canter' },
  { id: 'gallop', label: 'Gallop' },
];

const GAIT_LABELS = Object.fromEntries(GAIT_OPTIONS.map((item) => [item.id, item.label]));

const ACTION_OPTIONS = [
  { id: 'rear', label: 'Rear Up' },
  { id: 'headShake', label: 'Head Shake' },
  { id: 'graze', label: 'Graze' },
];

const DEFAULT_COAT_PRESETS = [
  {
    id: 'bay',
    label: 'Mahogany Bay',
    swatch: '#6b2e1a',
    description: 'Rich mahogany coat with jet-black points',
  },
  {
    id: 'dappleGrey',
    label: 'Dapple Grey',
    swatch: '#b5bac2',
    description: 'Silver-white coat with soft charcoal dapples',
  },
  {
    id: 'chestnut',
    label: 'Copper Chestnut',
    swatch: '#9c4a24',
    description: 'Burnished copper coat with warm sorrel sheen',
  },
  {
    id: 'black',
    label: 'Black Friesian',
    swatch: '#1c1e24',
    description: 'Deep obsidian coat with satin blue-black luster',
  },
  {
    id: 'palomino',
    label: 'Golden Palomino',
    swatch: '#d6a456',
    description: 'Luminous honey-gold coat with ivory mane',
  },
];

const DEFAULT_COAT_BY_ID = Object.fromEntries(
  DEFAULT_COAT_PRESETS.map((preset) => [preset.id, preset])
);

const LIGHTING_OPTIONS = [
  { id: 'golden', label: 'Golden Hour' },
  { id: 'daylight', label: 'Daylight' },
  { id: 'studio', label: 'Studio' },
];

const CAMERA_OPTIONS = [
  { id: 'hero', label: 'Hero 3/4' },
  { id: 'side', label: 'Profile' },
  { id: 'head', label: 'Head' },
  { id: 'rear', label: 'Croup' },
];

const SVG_NS = 'http://www.w3.org/2000/svg';

function createSvgIcon(paths, className) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.45');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  if (className) {
    svg.setAttribute('class', className);
  }

  for (const def of paths) {
    const node = document.createElementNS(SVG_NS, def.tag);
    for (const [attr, value] of Object.entries(def.attrs)) {
      node.setAttribute(attr, String(value));
    }
    svg.appendChild(node);
  }

  return svg;
}

const ICONS = {
  sliders: () =>
    createSvgIcon(
      [
        { tag: 'line', attrs: { x1: 2.5, y1: 4.5, x2: 13.5, y2: 4.5 } },
        { tag: 'circle', attrs: { cx: 5.5, cy: 4.5, r: 1.4, fill: 'currentColor' } },
        { tag: 'line', attrs: { x1: 2.5, y1: 8, x2: 13.5, y2: 8 } },
        { tag: 'circle', attrs: { cx: 10.5, cy: 8, r: 1.4, fill: 'currentColor' } },
        { tag: 'line', attrs: { x1: 2.5, y1: 11.5, x2: 13.5, y2: 11.5 } },
        { tag: 'circle', attrs: { cx: 6.5, cy: 11.5, r: 1.4, fill: 'currentColor' } },
      ],
      'equus-drawer-icon'
    ),

  chevronUp: () =>
    createSvgIcon(
      [{ tag: 'polyline', attrs: { points: '4 10 8 6 12 10' } }],
      'equus-drawer-chevron'
    ),

  rear: () =>
    createSvgIcon(
      [
        { tag: 'path', attrs: { d: 'M4.5 12.5C5 8.5 7.2 5.5 11.5 3.5' } },
        { tag: 'polyline', attrs: { points: '8.2 3.2 11.8 3.3 11.2 6.8' } },
      ],
      'equus-btn-icon'
    ),

  headShake: () =>
    createSvgIcon(
      [
        { tag: 'path', attrs: { d: 'M3.2 6.5C4.8 4.4 6.7 4.4 8 6.5C9.3 8.6 11.2 8.6 12.8 6.5' } },
        { tag: 'path', attrs: { d: 'M3.2 10.2C4.8 8.1 6.7 8.1 8 10.2C9.3 12.3 11.2 12.3 12.8 10.2' } },
      ],
      'equus-btn-icon'
    ),

  graze: () =>
    createSvgIcon(
      [
        { tag: 'path', attrs: { d: 'M4.2 3.8C7.6 4.8 9.8 7.4 10.5 11.5' } },
        { tag: 'path', attrs: { d: 'M3.5 12.8H12.5' } },
        { tag: 'path', attrs: { d: 'M6.4 12.8L5.8 10.6' } },
        { tag: 'path', attrs: { d: 'M8.4 12.8L8.9 10.4' } },
      ],
      'equus-btn-icon'
    ),

  pause: () =>
    createSvgIcon(
      [
        { tag: 'rect', attrs: { x: 4.5, y: 3.5, width: 2.3, height: 9, rx: 0.7, fill: 'currentColor', stroke: 'none' } },
        { tag: 'rect', attrs: { x: 9.2, y: 3.5, width: 2.3, height: 9, rx: 0.7, fill: 'currentColor', stroke: 'none' } },
      ],
      'equus-btn-icon'
    ),

  play: () =>
    createSvgIcon(
      [
        { tag: 'polygon', attrs: { points: '5.2,3.4 12.6,8 5.2,12.6', fill: 'currentColor', stroke: 'none' } },
      ],
      'equus-btn-icon'
    ),
};

function clampSpeed(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 1.0;
  const clamped = Math.min(SPEED_MAX, Math.max(SPEED_MIN, num));
  return Math.round(clamped * 100) / 100;
}

function formatSpeed(speed) {
  return `${clampSpeed(speed).toFixed(2)}×`;
}

function normalizeSwatchColor(swatch, fallback) {
  if (typeof swatch === 'string' && swatch.trim().length > 0) {
    return swatch.trim();
  }
  if (typeof swatch === 'number' && Number.isFinite(swatch)) {
    return `#${(swatch & 0xffffff).toString(16).padStart(6, '0')}`;
  }
  return fallback || '#7a5a42';
}

function normalizeCoatPresets(presets) {
  let list = presets;
  if (!Array.isArray(list) && list && typeof list === 'object') {
    list = Object.entries(list).map(([id, value]) => ({ id, ...(value || {}) }));
  }

  if (!Array.isArray(list) || list.length === 0) {
    return DEFAULT_COAT_PRESETS.map((preset) => ({ ...preset }));
  }

  const normalized = list
    .filter((item) => item && typeof item.id === 'string' && item.id.length > 0)
    .map((item) => {
      const fallback = DEFAULT_COAT_BY_ID[item.id];
      return {
        id: item.id,
        label: item.label || item.name || fallback?.label || item.id,
        swatch: normalizeSwatchColor(item.swatch ?? item.color, fallback?.swatch),
        description:
          typeof item.description === 'string'
            ? item.description
            : fallback?.description || '',
      };
    });

  return normalized.length > 0
    ? normalized
    : DEFAULT_COAT_PRESETS.map((preset) => ({ ...preset }));
}

function el(tag, className, attrs) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (attrs) {
    for (const [key, value] of Object.entries(attrs)) {
      if (value !== undefined && value !== null) {
        node.setAttribute(key, String(value));
      }
    }
  }
  return node;
}

function createSection(title) {
  const section = el('section', 'equus-section');
  const header = el('div', 'equus-section-header');
  const label = el('span', 'equus-section-label');
  label.textContent = title;
  header.appendChild(label);
  section.appendChild(header);
  return { section, header };
}

function blurOnPointerClick(event) {
  if (event.detail > 0 && event.currentTarget && typeof event.currentTarget.blur === 'function') {
    event.currentTarget.blur();
  }
}

/**
 * Create the Equus museum-showcase HUD overlay.
 *
 * @param {HTMLElement} container
 * @param {object} callbacks
 * @param {object} initialState
 * @returns {{ updateState: (partial: object) => void, setFps: (fps: number) => void, dispose: () => void }}
 */
export function createHorseUI(container, callbacks = {}, initialState = {}) {
  const mountTarget =
    container && typeof container.appendChild === 'function' ? container : document.body;
  const cb = callbacks || {};
  const controller = new AbortController();
  const { signal } = controller;
  const activeTimers = new Set();
  let disposed = false;
  let lastRenderedFps = null;

  const state = {
    gait: initialState?.gait ?? 'idle',
    speed: clampSpeed(initialState?.speed ?? 1.0),
    paused: Boolean(initialState?.paused ?? false),
    coat: initialState?.coat ?? 'bay',
    lighting: initialState?.lighting ?? 'golden',
    cameraPreset: initialState?.cameraPreset !== undefined ? initialState.cameraPreset : 'hero',
    autoOrbit: Boolean(initialState?.autoOrbit ?? false),
    lookAt: initialState?.lookAt !== undefined ? Boolean(initialState.lookAt) : true,
    coatPresets: normalizeCoatPresets(initialState?.coatPresets),
    collapsed: false,
  };

  const emit = (fn, ...args) => {
    if (typeof fn === 'function') {
      fn(...args);
    }
  };

  // Root overlay container (pointer-events: none)
  const root = el('div', 'equus-hud', {
    'data-testid': 'equus-hud',
  });

  // =========================================================================
  // Top-Left Title Badge
  // =========================================================================
  const brand = el('header', 'equus-brand', {
    'data-testid': 'hud-title',
  });
  const brandTop = el('div', 'equus-brand-top');
  const titleEl = el('h1', 'equus-title');
  titleEl.textContent = 'EQUUS';

  const statusPill = el('span', 'equus-status-pill', {
    'data-testid': 'status-gait',
    'aria-live': 'polite',
  });
  const statusDot = el('span', 'equus-status-dot', { 'aria-hidden': 'true' });
  const statusText = el('span', 'equus-status-text');
  statusPill.append(statusDot, statusText);

  brandTop.append(titleEl, statusPill);

  const subtitleEl = el('p', 'equus-subtitle');
  subtitleEl.textContent = 'Interactive 3D Thoroughbred';

  brand.append(brandTop, subtitleEl);
  root.appendChild(brand);

  // =========================================================================
  // Right-Hand Floating Collapsible Control Drawer
  // =========================================================================
  const drawer = el('aside', 'equus-drawer', {
    'data-testid': 'control-drawer',
    'aria-label': 'Horse studio controls',
  });

  // Prevent canvas camera/zoom handlers from reacting to drawer interactions
  drawer.addEventListener(
    'pointerdown',
    (e) => {
      e.stopPropagation();
    },
    { signal }
  );
  drawer.addEventListener(
    'wheel',
    (e) => {
      e.stopPropagation();
    },
    { signal, passive: true }
  );

  const panelId = 'equus-drawer-panel';
  const drawerToggle = el('button', 'equus-drawer-toggle', {
    type: 'button',
    'data-testid': 'drawer-toggle',
    'aria-expanded': 'true',
    'aria-controls': panelId,
    'aria-label': 'Collapse controls panel',
  });
  const toggleLeft = el('span', 'equus-drawer-toggle-left');
  const toggleHeading = el('span', 'equus-drawer-heading');
  toggleHeading.textContent = 'Controls';
  toggleLeft.append(ICONS.sliders(), toggleHeading);
  drawerToggle.append(toggleLeft, ICONS.chevronUp());

  drawerToggle.addEventListener(
    'click',
    (e) => {
      blurOnPointerClick(e);
      state.collapsed = !state.collapsed;
      syncCollapsed();
    },
    { signal }
  );

  const drawerPanel = el('div', 'equus-drawer-panel', {
    id: panelId,
    'aria-hidden': 'false',
  });
  const drawerBody = el('div', 'equus-drawer-body');

  // -------------------------------------------------------------------------
  // Section 1: Gait
  // -------------------------------------------------------------------------
  const gaitSection = createSection('Gait');
  const gaitGrid = el('div', 'equus-gait-grid', {
    role: 'group',
    'aria-label': 'Horse gait',
  });
  const gaitButtons = new Map();

  for (const option of GAIT_OPTIONS) {
    const btn = el('button', 'equus-btn equus-gait-btn', {
      type: 'button',
      'data-testid': `gait-${option.id}`,
      'data-gait': option.id,
      'aria-label': `Gait: ${option.label}`,
      'aria-pressed': 'false',
    });
    btn.textContent = option.label;
    btn.addEventListener(
      'click',
      (e) => {
        blurOnPointerClick(e);
        state.gait = option.id;
        syncGait();
        emit(cb.onGaitChange, option.id);
      },
      { signal }
    );
    gaitButtons.set(option.id, btn);
    gaitGrid.appendChild(btn);
  }
  gaitSection.section.appendChild(gaitGrid);
  drawerBody.appendChild(gaitSection.section);

  // -------------------------------------------------------------------------
  // Section 2: Actions
  // -------------------------------------------------------------------------
  const actionsSection = createSection('Actions');
  const actionsGrid = el('div', 'equus-actions-grid', {
    role: 'group',
    'aria-label': 'Horse actions',
  });
  const actionButtons = new Map();

  for (const action of ACTION_OPTIONS) {
    const btn = el('button', 'equus-btn equus-action-btn', {
      type: 'button',
      'data-testid': `action-${action.id}`,
      'data-action': action.id,
      'aria-label': `Action: ${action.label}`,
    });
    const iconFactory = ICONS[action.id];
    if (iconFactory) {
      btn.appendChild(iconFactory());
    }
    const textSpan = el('span');
    textSpan.textContent = action.label;
    btn.appendChild(textSpan);

    btn.addEventListener(
      'click',
      (e) => {
        blurOnPointerClick(e);
        btn.classList.add('is-triggered');
        const timerId = globalThis.setTimeout(() => {
          activeTimers.delete(timerId);
          btn.classList.remove('is-triggered');
        }, 480);
        activeTimers.add(timerId);
        emit(cb.onAction, action.id);
      },
      { signal }
    );
    actionButtons.set(action.id, btn);
    actionsGrid.appendChild(btn);
  }
  actionsSection.section.appendChild(actionsGrid);
  drawerBody.appendChild(actionsSection.section);

  // -------------------------------------------------------------------------
  // Section 3: Motion (Play/Pause + Speed Slider)
  // -------------------------------------------------------------------------
  const motionSection = createSection('Motion');
  const motionRow = el('div', 'equus-motion-row');

  const pauseBtn = el('button', 'equus-btn equus-pause-btn', {
    type: 'button',
    'data-testid': 'pause-toggle',
    'aria-pressed': 'false',
    'aria-label': 'Pause animation',
  });
  const pauseIconHost = el('span', 'equus-pause-icon');
  pauseIconHost.style.display = 'inline-flex';
  const pauseLabel = el('span');
  pauseBtn.append(pauseIconHost, pauseLabel);

  pauseBtn.addEventListener(
    'click',
    (e) => {
      blurOnPointerClick(e);
      state.paused = !state.paused;
      syncPaused();
      emit(cb.onPauseToggle, state.paused);
    },
    { signal }
  );

  const speedMeta = el('div', 'equus-speed-meta');
  const speedCaption = el('span', 'equus-speed-caption');
  speedCaption.textContent = 'Speed';
  const speedBadge = el('span', 'equus-speed-badge', {
    'data-testid': 'speed-value',
    title: 'Double-click to reset to 1.00×',
  });
  speedBadge.addEventListener(
    'dblclick',
    () => {
      state.speed = 1.0;
      syncSpeed();
      emit(cb.onSpeedChange, state.speed);
    },
    { signal }
  );
  speedMeta.append(speedCaption, speedBadge);
  motionRow.append(pauseBtn, speedMeta);

  const sliderWrap = el('div', 'equus-slider-wrap');
  const speedSlider = el('input', 'equus-slider', {
    type: 'range',
    min: String(SPEED_MIN),
    max: String(SPEED_MAX),
    step: String(SPEED_STEP),
    value: String(state.speed),
    'data-testid': 'speed-slider',
    'aria-label': 'Playback speed',
    'aria-valuemin': String(SPEED_MIN),
    'aria-valuemax': String(SPEED_MAX),
  });

  speedSlider.addEventListener(
    'input',
    () => {
      state.speed = clampSpeed(speedSlider.value);
      syncSpeed();
      emit(cb.onSpeedChange, state.speed);
    },
    { signal }
  );
  speedSlider.addEventListener(
    'pointerup',
    () => {
      speedSlider.blur();
    },
    { signal }
  );
  sliderWrap.appendChild(speedSlider);

  motionSection.section.append(motionRow, sliderWrap);
  drawerBody.appendChild(motionSection.section);

  // -------------------------------------------------------------------------
  // Section 4: Coat Swatches
  // -------------------------------------------------------------------------
  const coatSection = createSection('Coat');
  const coatNameEl = el('span', 'equus-section-value', {
    'data-testid': 'coat-label',
  });
  coatSection.header.appendChild(coatNameEl);

  const swatchRow = el('div', 'equus-swatch-row', {
    role: 'group',
    'aria-label': 'Coat color',
  });
  const coatDescEl = el('p', 'equus-coat-desc', {
    'data-testid': 'coat-description',
  });
  const swatchButtons = new Map();

  function buildCoatSwatches() {
    swatchRow.replaceChildren();
    swatchButtons.clear();

    for (const preset of state.coatPresets) {
      const btn = el('button', 'equus-swatch', {
        type: 'button',
        'data-testid': `coat-${preset.id}`,
        'data-coat': preset.id,
        'aria-label': `Coat: ${preset.label}`,
        'aria-pressed': 'false',
        title: preset.label,
      });
      btn.style.setProperty('--swatch-bg', preset.swatch);

      btn.addEventListener(
        'click',
        (e) => {
          blurOnPointerClick(e);
          state.coat = preset.id;
          syncCoat();
          emit(cb.onCoatChange, preset.id);
        },
        { signal }
      );

      swatchButtons.set(preset.id, btn);
      swatchRow.appendChild(btn);
    }
  }

  buildCoatSwatches();
  coatSection.section.append(swatchRow, coatDescEl);
  drawerBody.appendChild(coatSection.section);

  // -------------------------------------------------------------------------
  // Section 5: Atmosphere
  // -------------------------------------------------------------------------
  const atmosphereSection = createSection('Atmosphere');
  const segmented = el('div', 'equus-segmented', {
    role: 'group',
    'aria-label': 'Lighting atmosphere',
  });
  const lightingButtons = new Map();

  for (const option of LIGHTING_OPTIONS) {
    const btn = el('button', 'equus-btn equus-segment-btn', {
      type: 'button',
      'data-testid': `lighting-${option.id}`,
      'data-lighting': option.id,
      'aria-label': `Atmosphere: ${option.label}`,
      'aria-pressed': 'false',
    });
    btn.textContent = option.label;
    btn.addEventListener(
      'click',
      (e) => {
        blurOnPointerClick(e);
        state.lighting = option.id;
        syncLighting();
        emit(cb.onLightingChange, option.id);
      },
      { signal }
    );
    lightingButtons.set(option.id, btn);
    segmented.appendChild(btn);
  }
  atmosphereSection.section.appendChild(segmented);
  drawerBody.appendChild(atmosphereSection.section);

  // -------------------------------------------------------------------------
  // Section 6: Camera Presets & Toggles
  // -------------------------------------------------------------------------
  const cameraSection = createSection('Camera');
  const cameraGrid = el('div', 'equus-camera-grid', {
    role: 'group',
    'aria-label': 'Camera presets',
  });
  const cameraButtons = new Map();

  for (const option of CAMERA_OPTIONS) {
    const btn = el('button', 'equus-btn equus-camera-btn', {
      type: 'button',
      'data-testid': `camera-${option.id}`,
      'data-camera': option.id,
      'aria-label': `Camera preset: ${option.label}`,
      'aria-pressed': 'false',
    });
    btn.textContent = option.label;
    btn.addEventListener(
      'click',
      (e) => {
        blurOnPointerClick(e);
        state.cameraPreset = option.id;
        syncCameraPreset();
        emit(cb.onCameraPreset, option.id);
      },
      { signal }
    );
    cameraButtons.set(option.id, btn);
    cameraGrid.appendChild(btn);
  }

  const switchesWrap = el('div', 'equus-switches');

  function createToggleSwitch(labelText, testId, onToggle) {
    const row = el('button', 'equus-switch-row', {
      type: 'button',
      role: 'switch',
      'data-testid': testId,
      'aria-checked': 'false',
      'aria-label': labelText,
    });
    const text = el('span');
    text.textContent = labelText;
    const track = el('span', 'equus-switch-track', { 'aria-hidden': 'true' });
    const thumb = el('span', 'equus-switch-thumb');
    track.appendChild(thumb);
    row.append(text, track);

    row.addEventListener(
      'click',
      (e) => {
        blurOnPointerClick(e);
        onToggle();
      },
      { signal }
    );

    return row;
  }

  const autoOrbitSwitch = createToggleSwitch('Auto-Orbit', 'toggle-autoOrbit', () => {
    state.autoOrbit = !state.autoOrbit;
    syncAutoOrbit();
    emit(cb.onAutoOrbitToggle, state.autoOrbit);
  });

  const lookAtSwitch = createToggleSwitch('Cursor Look-At', 'toggle-lookAt', () => {
    state.lookAt = !state.lookAt;
    syncLookAt();
    emit(cb.onLookAtToggle, state.lookAt);
  });

  switchesWrap.append(autoOrbitSwitch, lookAtSwitch);
  cameraSection.section.append(cameraGrid, switchesWrap);
  drawerBody.appendChild(cameraSection.section);

  // -------------------------------------------------------------------------
  // Drawer Footer (Discreet FPS Readout)
  // -------------------------------------------------------------------------
  const drawerFooter = el('footer', 'equus-drawer-footer');
  const footerTag = el('span', 'equus-footer-tag');
  footerTag.textContent = 'Equus Studio';
  const fpsReadout = el('span', 'equus-fps', {
    'data-testid': 'fps-readout',
    'aria-label': 'Frames per second',
  });
  fpsReadout.textContent = '-- FPS';
  drawerFooter.append(footerTag, fpsReadout);

  drawerPanel.append(drawerBody, drawerFooter);
  drawer.append(drawerToggle, drawerPanel);
  root.appendChild(drawer);

  // =========================================================================
  // Bottom-Center Interaction Hint Bar
  // =========================================================================
  const hintBar = el('div', 'equus-hint', {
    'data-testid': 'interaction-hint',
    role: 'note',
  });

  const hintParts = [
    { text: 'Drag to orbit', desktopOnly: false },
    { text: 'Scroll to zoom', desktopOnly: false },
    { text: 'Click horse to interact', desktopOnly: false },
    { text: 'Space to pause', desktopOnly: true },
  ];

  hintParts.forEach((part, index) => {
    if (index > 0) {
      const sep = el('span', part.desktopOnly ? 'equus-hint-sep equus-hint-desktop-only' : 'equus-hint-sep', {
        'aria-hidden': 'true',
      });
      sep.textContent = '·';
      hintBar.appendChild(sep);
    }
    const span = el('span', part.desktopOnly ? 'equus-hint-desktop-only' : '');
    span.textContent = part.text;
    hintBar.appendChild(span);
  });

  root.appendChild(hintBar);

  // =========================================================================
  // DOM Sync Helpers (never fire callbacks)
  // =========================================================================
  function syncStatusPill() {
    const gaitLabel = GAIT_LABELS[state.gait] || String(state.gait || 'Idle');
    statusText.textContent = state.paused ? `${gaitLabel} · Paused` : gaitLabel;
    statusPill.dataset.gait = state.gait;
    statusPill.classList.toggle('is-paused', state.paused);
  }

  function syncGait() {
    for (const [id, btn] of gaitButtons.entries()) {
      const active = id === state.gait;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    }
    syncStatusPill();
  }

  function syncSpeed() {
    const pct = ((state.speed - SPEED_MIN) / (SPEED_MAX - SPEED_MIN)) * 100;
    const formatted = formatSpeed(state.speed);
    speedSlider.value = String(state.speed);
    speedSlider.style.setProperty('--slider-pct', `${pct.toFixed(2)}%`);
    speedSlider.setAttribute('aria-valuenow', String(state.speed));
    speedSlider.setAttribute('aria-valuetext', formatted);
    speedBadge.textContent = formatted;
  }

  function syncPaused() {
    pauseBtn.classList.toggle('is-paused', state.paused);
    pauseBtn.setAttribute('aria-pressed', String(state.paused));
    pauseBtn.setAttribute('aria-label', state.paused ? 'Resume animation' : 'Pause animation');
    pauseIconHost.replaceChildren(state.paused ? ICONS.play() : ICONS.pause());
    pauseLabel.textContent = state.paused ? 'Play' : 'Pause';
    syncStatusPill();
  }

  function syncCoat() {
    let activePreset = null;
    for (const preset of state.coatPresets) {
      if (preset.id === state.coat) {
        activePreset = preset;
      }
      const btn = swatchButtons.get(preset.id);
      if (btn) {
        const active = preset.id === state.coat;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', String(active));
      }
    }

    coatNameEl.textContent = activePreset ? activePreset.label : String(state.coat || '');
    coatDescEl.textContent = activePreset?.description || '';
  }

  function syncLighting() {
    for (const [id, btn] of lightingButtons.entries()) {
      const active = id === state.lighting;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    }
  }

  function syncCameraPreset() {
    for (const [id, btn] of cameraButtons.entries()) {
      const active = id === state.cameraPreset;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    }
  }

  function syncAutoOrbit() {
    autoOrbitSwitch.setAttribute('aria-checked', String(state.autoOrbit));
  }

  function syncLookAt() {
    lookAtSwitch.setAttribute('aria-checked', String(state.lookAt));
  }

  function syncCollapsed() {
    drawer.classList.toggle('is-collapsed', state.collapsed);
    drawerToggle.setAttribute('aria-expanded', String(!state.collapsed));
    drawerToggle.setAttribute(
      'aria-label',
      state.collapsed ? 'Expand controls panel' : 'Collapse controls panel'
    );
    drawerPanel.setAttribute('aria-hidden', String(state.collapsed));
  }

  // Initial DOM sync & mount
  syncGait();
  syncSpeed();
  syncPaused();
  syncCoat();
  syncLighting();
  syncCameraPreset();
  syncAutoOrbit();
  syncLookAt();
  syncCollapsed();

  mountTarget.appendChild(root);

  // =========================================================================
  // Public API
  // =========================================================================
  function updateState(partial) {
    if (disposed || !partial || typeof partial !== 'object') return;

    if (Array.isArray(partial.coatPresets) && partial.coatPresets.length > 0) {
      state.coatPresets = normalizeCoatPresets(partial.coatPresets);
      buildCoatSwatches();
      syncCoat();
    }

    if (partial.gait !== undefined) {
      state.gait = partial.gait;
      syncGait();
    }

    if (partial.speed !== undefined) {
      state.speed = clampSpeed(partial.speed);
      syncSpeed();
    }

    if (partial.paused !== undefined) {
      state.paused = Boolean(partial.paused);
      syncPaused();
    }

    if (partial.coat !== undefined) {
      state.coat = partial.coat;
      syncCoat();
    }

    if (partial.lighting !== undefined) {
      state.lighting = partial.lighting;
      syncLighting();
    }

    if (Object.prototype.hasOwnProperty.call(partial, 'cameraPreset')) {
      state.cameraPreset = partial.cameraPreset;
      syncCameraPreset();
    }

    if (partial.autoOrbit !== undefined) {
      state.autoOrbit = Boolean(partial.autoOrbit);
      syncAutoOrbit();
    }

    if (partial.lookAt !== undefined) {
      state.lookAt = Boolean(partial.lookAt);
      syncLookAt();
    }
  }

  function setFps(fps) {
    if (disposed) return;
    const numeric = Number(fps);
    if (!Number.isFinite(numeric) || numeric < 0) {
      if (lastRenderedFps !== '--') {
        lastRenderedFps = '--';
        fpsReadout.textContent = '-- FPS';
      }
      return;
    }
    const rounded = Math.round(numeric);
    if (rounded !== lastRenderedFps) {
      lastRenderedFps = rounded;
      fpsReadout.textContent = `${rounded} FPS`;
    }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    controller.abort();
    for (const timerId of activeTimers) {
      globalThis.clearTimeout(timerId);
    }
    activeTimers.clear();
    root.remove();
  }

  return {
    updateState,
    setFps,
    dispose,
  };
}
