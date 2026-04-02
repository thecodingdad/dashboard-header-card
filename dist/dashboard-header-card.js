/**
 * Dashboard Header Card for Home Assistant
 * ==========================================
 * v2.2.0 — Multi-language support (EN + DE)
 *
 * Config options:
 *   type: custom:dashboard-header-card
 *   person_entity:       person.sebastian   # optional – auto-detected from logged-in user
 *   weather_entity:      weather.home       # optional
 *   background:          ""                 # CSS color/var – defaults to sidebar background
 *   floating_mobile:     false              # floating on mobile  (< breakpoint px)
 *   floating_desktop:    true               # floating on desktop (>= breakpoint px)
 *   scroll_in_landscape: false              # when true: header scrolls in landscape (height < breakpoint)
 *   breakpoint:          768                # px threshold between mobile/desktop AND landscape detection
 *   respect_sidebar:     true               # offset left by sidebar width (non-floating mode)
 *   top_offset:          auto               # 'auto' = JS-measured HA header height; or e.g. "56px"
 *   max_width:                              # floating mode only: cap card width and centre in section
 *   badges:                                 # optional list of badge configs shown above the header row
 *     - type: entity
 *       entity: sensor.temperature
 *     - type: custom:mushroom-entity-badge
 *       entity: light.living_room
 *   badges_align:    left                   # badge row alignment: left | center | right
 *   badges_overflow: wrap                   # wrap: badges wrap; scroll: row scrolls horizontally
 *
 * Floating mode explained:
 *   Both floating=true and floating=false use position:fixed for reliable sticky behaviour.
 *   The difference is width:
 *     floating=false → spans from sidebar edge to viewport right edge (full content width)
 *     floating=true  → JS reads the bounding rect of the surrounding hui-section and matches it
 */

const VERSION = '1.0.0';

const { t } = await import(`./i18n/index.js?v=${VERSION}`);

const FLOATING_GAP = 16;

// Default Jinja2 template for the greeting title
const DEFAULT_TITLE_TEMPLATE =
  '{% set h = now().hour %}'
  + '{% if h >= 5 and h < 12 %}Good Morning'
  + '{% elif h >= 12 and h < 18 %}Hello'
  + '{% elif h >= 18 and h < 22 %}Good Evening'
  + '{% else %}Good Night{% endif %}, {{user.name}}!';

// Default Jinja2 template for the subtitle
const DEFAULT_SUBTITLE_TEMPLATE =
  "{% if person_entity %}"
  + "{% if is_state(person_entity, 'home') %}Welcome Home"
  + "{% else %}I'll keep watch while you're away{% endif %}"
  + "{% endif %}";

// Default German Jinja2 template for the greeting title
const DEFAULT_TITLE_TEMPLATE_DE =
  '{% set h = now().hour %}'
  + '{% if h >= 5 and h < 12 %}Guten Morgen'
  + '{% elif h >= 12 and h < 18 %}Hallo'
  + '{% elif h >= 18 and h < 22 %}Guten Abend'
  + '{% else %}Gute Nacht{% endif %}, {{user.name}}!';

// Default German Jinja2 template for the subtitle
const DEFAULT_SUBTITLE_TEMPLATE_DE =
  "{% if person_entity %}"
  + "{% if is_state(person_entity, 'home') %}Willkommen Daheim"
  + "{% else %}Ich passe auf, während du weg bist{% endif %}"
  + "{% endif %}";

// ── Weather maps ──────────────────────────────────────────────────────────────

const WEATHER_ICONS = {
  'clear-night':     'mdi:weather-night',
  'cloudy':          'mdi:weather-cloudy',
  'exceptional':     'mdi:alert-circle',
  'fog':             'mdi:weather-fog',
  'hail':            'mdi:weather-hail',
  'lightning':       'mdi:weather-lightning',
  'lightning-rainy': 'mdi:weather-lightning-rainy',
  'partlycloudy':    'mdi:weather-partly-cloudy',
  'pouring':         'mdi:weather-pouring',
  'rainy':           'mdi:weather-rainy',
  'snowy':           'mdi:weather-snowy',
  'snowy-rainy':     'mdi:weather-snowy-rainy',
  'sunny':           'mdi:weather-sunny',
  'windy':           'mdi:weather-windy',
  'windy-variant':   'mdi:weather-windy-variant',
};

// ── Extract LitElement from HA bundle ─────────────────────────────────────────

const LitElement = Object.getPrototypeOf(customElements.get('ha-panel-lovelace'));
const { html, css } = LitElement.prototype;

// ── Static card styles ────────────────────────────────────────────────────────
// Dynamic values injected via CSS custom properties on the host:
//   --dhc-bg                 background color / variable
//   --dhc-badges-justify     justify-content for the badge row
//   --dhc-badges-flex-wrap   flex-wrap  for the badge row
//   --dhc-badges-overflow-x  overflow-x for the badge row

const CARD_STYLES = css`
  :host { display: block; }

  /* Spacer – reserves layout space while the card is position:fixed */
  .spacer { display: block; /* height synced by JS */ }

  /* ── Shared base ── */
  ha-card {
    background: var(--dhc-bg);
    padding: 6px 16px 8px 16px;
    box-sizing: border-box;
    transition: none;
  }

  /* ── Fixed mode (full-width and floating-style) ── */
  ha-card.fixed {
    position: fixed;
    z-index: 4;
    box-shadow: 0 2px 8px rgba(0,0,0,0.22);
    border-radius: 0;
    border-left: none;
    border-right: none;
    border-top: none;
  }

  /* ── Floating style ── */
  ha-card.fixed.floating-style {
    border-radius: var(--ha-card-border-radius, 12px);
    border: var(--ha-card-border-width, 1px) solid var(--ha-card-border-color, var(--divider-color, #e0e0e0));
  }

  /* ── Edit mode ── */
  ha-card.edit-mode {
    width: 100%;
  }

  /* ── Scroll mode ── */
  ha-card.scroll-mode {
    width: 100%;
  }

  /* ── Badges row ── */
  .badges-row {
    display: flex;
    flex-wrap: var(--dhc-badges-flex-wrap, wrap);
    overflow-x: var(--dhc-badges-overflow-x, visible);
    -webkit-overflow-scrolling: touch;
    justify-content: var(--dhc-badges-justify, flex-start);
    gap: 4px;
    margin-bottom: 6px;
  }

  /* ── Main content grid ── */
  .main-row {
    display: grid;
    grid-template-columns: auto 1fr auto;
    align-items: center;
    gap: 12px;
  }

  /* ── Avatar ── */
  #avatar-wrap {
    display: inline-flex;
    border-radius: 50%;
    outline: none;
  }
  #avatar-wrap:focus-visible { box-shadow: 0 0 0 3px var(--primary-color, #03a9f4); }
  #avatar-wrap:hover .avatar,
  #avatar-wrap:hover .avatar-fallback { opacity: 0.8; }
  .avatar, .avatar-fallback {
    width: 52px; height: 52px;
    border-radius: 30%; flex-shrink: 0;
    border: unset;
    transition: opacity 0.15s;
  }
  .avatar { object-fit: cover; display: block; }
  .avatar-fallback {
    background: var(--primary-color, #03a9f4); color: #fff;
    display: flex; align-items: center; justify-content: center;
    font-size: 22px; font-weight: 600; line-height: 1;
  }

  /* ── User info ── */
  .user-info { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
  .greeting {
    font-size: 18px; font-weight: 600; color: var(--primary-text-color);
    margin: 0; line-height: 1.2;
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  }
  .subtitle {
    font-size: 13px; margin: 0; line-height: 1.3;
    color: var(--secondary-text-color, #727272);
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  }

  /* ── Weather ── */
  .weather {
    display: flex; flex-direction: row; align-items: center; gap: 2px;
    padding: 4px 8px 4px 6px; border-radius: 10px; min-width: 56px;
    cursor: pointer; transition: background 0.15s;
  }
  .weather:hover { background: rgba(var(--rgb-primary-text-color, 0,0,0), 0.07); }
  .weather ha-icon { --mdc-icon-size: 32px; color: var(--primary-color, #03a9f4); }
  .weather-temp { font-size: 14px; font-weight: 700; color: var(--primary-text-color); line-height: 1; }
`;

// ── Card class ────────────────────────────────────────────────────────────────

class DashboardHeaderCard extends LitElement {
  static get properties() {
    return {
      _config:           { state: true },
      _titleRendered:    { state: true },
      _subtitleRendered: { state: true },
      _titleError:       { state: true },
      _subtitleError:    { state: true },
      _badgeEls:         { state: true },
    };
  }

  static get styles() { return CARD_STYLES; }

  constructor() {
    super();
    this._config           = null;
    this._hass             = null;
    this._badgeEls         = [];
    const cache            = this._loadTemplateCache();
    this._titleRendered    = cache.title ?? '';
    this._subtitleRendered = cache.subtitle ?? '';
    this._titleError       = null;
    this._subtitleError    = null;
    this._resizeObserver   = null;
    this._lovelaceHandler  = null;
    this._titleUnsubscribe    = null;
    this._subtitleUnsubscribe = null;
    this._lastEditMode     = false;
    this._lastFloating     = false;
    this._lastScrollMode   = false;
    this._badgesKey        = null;
    this._templateKey      = null;
  }

  // ── hass (managed manually, not a reactive property) ──────────────────────

  get hass() { return this._hass; }

  set hass(hass) {
    const prev = this._hass;
    this._hass = hass;
    for (const el of this._badgeEls) {
      try { el.hass = hass; } catch (_) {}
    }
    if (this._needsRender(prev)) this.requestUpdate();
  }

  // ── HA card API ───────────────────────────────────────────────────────────

  static getStubConfig() {
    return {
      person_entity:    '',
      weather_entity:   'weather.home',
      floating_mobile:  false,
      floating_desktop: false,
      breakpoint:       768,
      respect_sidebar:  true,
      top_offset:       'auto',
    };
  }

  static getConfigElement() {
    return document.createElement('dashboard-header-card-editor');
  }

  static getCardSize() { return 2; }

  static getGridOptions() {
    return { rows: 2, columns: 12, min_rows: 2 };
  }

  setConfig(config) {
    if (!config) throw new Error('[dashboard-header-card] Invalid configuration.');
    this._config = {
      breakpoint:          768,
      respect_sidebar:     true,
      top_offset:          'auto',
      scroll_in_landscape: false,
      ...config,
    };

    const titleText    = this._config.title    ?? DEFAULT_TITLE_TEMPLATE;
    const subtitleText = this._config.subtitle ?? DEFAULT_SUBTITLE_TEMPLATE;
    if (!this._isTemplate(titleText)) {
      this._titleRendered = titleText;
      this._titleError    = null;
    }
    if (!this._isTemplate(subtitleText)) {
      this._subtitleRendered = subtitleText;
      this._subtitleError    = null;
    }

    this._badgeEls  = [];
    this._badgesKey  = null;
    this._templateKey = null;
  }

  connectedCallback() {
    super.connectedCallback();
    // Force a render cycle so updated() restarts position tracking & templates
    this.requestUpdate();
    this._lovelaceHandler = () => setTimeout(() => {
      this._stopPositionTracking();
      this.requestUpdate();
    }, 50);
    window.addEventListener('ll-rebuild',       this._lovelaceHandler);
    window.addEventListener('lovelace-changed', this._lovelaceHandler);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this._stopPositionTracking();
    this._unsubscribeTemplates();
    window.removeEventListener('ll-rebuild',       this._lovelaceHandler);
    window.removeEventListener('lovelace-changed', this._lovelaceHandler);
    this._lovelaceHandler = null;
  }

  // ── Mode detection ────────────────────────────────────────────────────────

  _isFloating() {
    const cfg        = this._config ?? {};
    const breakpoint = cfg.breakpoint ?? 768;
    const isDesktop  = window.innerWidth >= breakpoint;
    return isDesktop ? !!cfg.floating_desktop : !!cfg.floating_mobile;
  }

  _isScrollMode() {
    const cfg = this._config ?? {};
    if (!cfg.scroll_in_landscape) return false;
    const breakpoint = cfg.breakpoint ?? 768;
    return window.innerHeight < breakpoint && window.innerWidth > window.innerHeight;
  }

  _isInEditMode() {
    try {
      const huiRoot = this._getHuiRoot();
      if (huiRoot) {
        if (huiRoot.lovelace?.editMode === true) return true;
        if (huiRoot.editMode           === true) return true;
      }
    } catch (_) {}

    let el = this;
    for (let i = 0; i < 25; i++) {
      if (!el) break;
      const tag = el.tagName?.toLowerCase() ?? '';
      if (tag === 'ha-dialog')        return true;
      if (tag === 'hui-card-options') return true;
      if (el.classList?.contains('edit-mode')) return true;
      if (tag === 'hui-root' && (el.editMode || el.lovelace?.editMode)) return true;
      const root = el.getRootNode?.();
      el = root instanceof ShadowRoot ? root.host : el.parentElement;
    }
    return false;
  }

  // ── Layout tracking ───────────────────────────────────────────────────────

  _setupPositionTracking() {
    this._stopPositionTracking();
    if (this._isInEditMode()) return;

    const update = () => this._updateFixedPosition();
    this._resizeObserver = new ResizeObserver(update);
    this._resizeObserver.observe(document.body);

    const observeSidebar = () => {
      try {
        const haMain  = document.querySelector('home-assistant')
                          ?.shadowRoot?.querySelector('home-assistant-main');
        const sidebar = haMain?.shadowRoot?.querySelector('ha-sidebar');
        if (sidebar) { this._resizeObserver.observe(sidebar); return true; }
      } catch (_) {}
      return false;
    };
    if (!observeSidebar()) {
      [100, 500, 1200].forEach(d => setTimeout(observeSidebar, d));
    }

    [0, 50, 300, 800, 1800].forEach(d => setTimeout(update, d));
  }

  _stopPositionTracking() {
    this._resizeObserver?.disconnect();
    this._resizeObserver = null;
  }

  // ── Position update ───────────────────────────────────────────────────────

  _updateFixedPosition() {
    const editMode    = this._isInEditMode();
    const scrollMode  = !editMode && this._isScrollMode();
    const nowFloating = !editMode && !scrollMode && this._isFloating();

    // Mode change → clear stale inline positioning and trigger re-render
    if (editMode !== this._lastEditMode || scrollMode !== this._lastScrollMode ||
        nowFloating !== this._lastFloating) {
      this._lastEditMode   = editMode;
      this._lastScrollMode = scrollMode;
      this._lastFloating   = nowFloating;
      const card = this.shadowRoot?.querySelector('ha-card');
      if (card) { card.style.top = ''; card.style.left = ''; card.style.right = ''; }
      const spacer = this.shadowRoot?.querySelector('.spacer');
      if (spacer) { spacer.style.height = ''; }
      this.requestUpdate();
      return;
    }

    const card   = this.shadowRoot?.querySelector('ha-card.fixed');
    const spacer = this.shadowRoot?.querySelector('.spacer');
    if (!card || editMode || scrollMode) return;

    let top = this._getHAHeaderHeight();
    let left, right;

    if (nowFloating) {
      top += FLOATING_GAP;
      const bounds = this._getSectionBounds();
      if (bounds && bounds.width > 0) {
        let sLeft  = Math.round(bounds.left);
        let sRight = Math.round(window.innerWidth - bounds.right);

        const maxW = this._config.max_width
          ? Math.round(parseFloat(this._config.max_width))
          : null;
        if (maxW && !isNaN(maxW)) {
          const excess = Math.round((bounds.width - maxW) / 2);
          sLeft  += excess;
          sRight += excess;
        }

        left  = sRight < 0 ? sLeft - sRight : sLeft;
        right = sRight < 0 ? 0 : sRight;

        if (right < FLOATING_GAP) {
          const offset = FLOATING_GAP - right;
          right += offset;
          left  += offset;
        }
      } else {
        left  = this._getSidebarWidth();
        right = 0;
      }
    } else {
      left  = this._getSidebarWidth();
      right = 0;
    }

    card.style.top   = `${top}px`;
    card.style.left  = `${left}px`;
    card.style.right = `${right}px`;

    if (spacer) {
      const applyHeight = () => {
        const h = card.getBoundingClientRect().height;
        if (h <= 0) return false;
        spacer.style.height = `${nowFloating ? h + FLOATING_GAP - 16 : h - 16}px`;
        return true;
      };
      if (!applyHeight()) requestAnimationFrame(applyHeight);
    }
  }

  // ── DOM helpers ───────────────────────────────────────────────────────────

  _getHuiRoot() {
    return document.querySelector('home-assistant')
      ?.shadowRoot?.querySelector('home-assistant-main')
      ?.shadowRoot?.querySelector('partial-panel-resolver')
      ?.querySelector('ha-panel-lovelace')
      ?.shadowRoot?.querySelector('hui-root')
      ?? null;
  }

  _getSectionBounds() {
    let result = null;
    const handler = (e) => {
      const path = e.composedPath();
      for (const node of path) {
        if (!(node instanceof Element)) continue;
        const tag = node.tagName.toLowerCase();
        if (tag === 'hui-section' || tag === 'hui-grid-section') {
          result = node.getBoundingClientRect();
          break;
        }
        if (tag === 'div') {
          const r = node.getBoundingClientRect();
          if (r.width > 50 && r.width < window.innerWidth * 0.99) {
            result = r;
            break;
          }
        }
        if (tag === 'hui-masonry-view' || tag === 'hui-sections-view' ||
            tag === 'hui-panel-view'   || tag === 'hui-root') break;
      }
    };
    this.addEventListener('_dhc-find-section', handler, { once: true });
    this.dispatchEvent(new Event('_dhc-find-section', { bubbles: true, composed: true }));
    return result;
  }

  _getHAHeaderHeight() {
    const cfg = this._config;
    if (cfg?.top_offset && cfg.top_offset !== 'auto') {
      const v = parseFloat(cfg.top_offset);
      return isNaN(v) ? 56 : v;
    }
    try {
      const huiRoot = this._getHuiRoot();
      if (!huiRoot) return 56;
      const header = huiRoot.shadowRoot?.querySelector('.header')
                  ?? huiRoot.shadowRoot?.querySelector('app-toolbar')
                  ?? huiRoot.shadowRoot?.querySelector('.toolbar');
      if (!header) return 56;
      return Math.round(header.getBoundingClientRect().height);
    } catch (_) { return 56; }
  }

  _getSidebarWidth() {
    const cfg        = this._config ?? {};
    const breakpoint = cfg.breakpoint ?? 768;
    const isDesktop  = window.innerWidth >= breakpoint;
    if (this._config?.respect_sidebar === false || !isDesktop) return 0;
    try {
      const haMain  = document.querySelector('home-assistant')
                        ?.shadowRoot?.querySelector('home-assistant-main');
      const sidebar = haMain?.shadowRoot?.querySelector('ha-sidebar');
      return Math.round(sidebar?.getBoundingClientRect().width ?? 0);
    } catch (_) { return 0; }
  }

  // ── Change detection ──────────────────────────────────────────────────────

  _needsRender(prev) {
    if (!prev) return true;
    const cfg = this._config;
    if (prev.user !== this._hass.user) return true;
    if (cfg?.person_entity  && prev.states[cfg.person_entity]  !== this._hass.states[cfg.person_entity])  return true;
    if (cfg?.weather_entity && prev.states[cfg.weather_entity] !== this._hass.states[cfg.weather_entity]) return true;
    const nowEdit = this._isInEditMode();
    if (nowEdit !== this._lastEditMode) return true;
    return false;
  }

  // ── Person entity helper ──────────────────────────────────────────────────

  _getPersonEntity() {
    if (!this._hass) return null;
    if (this._config?.person_entity) {
      return this._hass.states[this._config.person_entity] || null;
    }
    const rawName = this._hass.user?.name || '';
    const slug    = rawName.toLowerCase().replace(/\s+/g, '_');
    if (slug && this._hass.states[`person.${slug}`]) {
      return this._hass.states[`person.${slug}`];
    }
    for (const [id, state] of Object.entries(this._hass.states)) {
      if (!id.startsWith('person.')) continue;
      if ((state.attributes.friendly_name || '').toLowerCase() === rawName.toLowerCase()) return state;
    }
    return null;
  }

  // ── Jinja2 template helpers ───────────────────────────────────────────────

  _isTemplate(str) {
    return typeof str === 'string' && (str.includes('{{') || str.includes('{%'));
  }

  _unsubscribeTemplates() {
    if (this._titleUnsubscribe)    { try { this._titleUnsubscribe();    } catch (_) {} this._titleUnsubscribe    = null; }
    if (this._subtitleUnsubscribe) { try { this._subtitleUnsubscribe(); } catch (_) {} this._subtitleUnsubscribe = null; }
  }

  _resolveDefaultTitle() {
    const lang = (this._hass?.locale?.language || this._hass?.language || 'en').split('-')[0].toLowerCase();
    return lang === 'de' ? DEFAULT_TITLE_TEMPLATE_DE : DEFAULT_TITLE_TEMPLATE;
  }

  _resolveDefaultSubtitle() {
    const lang = (this._hass?.locale?.language || this._hass?.language || 'en').split('-')[0].toLowerCase();
    return lang === 'de' ? DEFAULT_SUBTITLE_TEMPLATE_DE : DEFAULT_SUBTITLE_TEMPLATE;
  }

  async _subscribeTemplates() {
    this._unsubscribeTemplates();
    if (!this._hass?.connection) return;

    const titleText    = this._config?.title    ?? this._resolveDefaultTitle();
    const subtitleText = this._config?.subtitle ?? this._resolveDefaultSubtitle();
    const personState  = this._getPersonEntity();
    const variables    = {
      user:          this._hass.user,
      person_entity: personState?.entity_id ?? this._config?.person_entity ?? '',
    };

    if (this._isTemplate(titleText)) {
      try {
        this._titleUnsubscribe = await this._hass.connection.subscribeMessage(
          (msg) => {
            if (msg.error != null) {
              this._titleError = msg.error;
            } else {
              this._titleRendered = msg.result ?? '';
              this._titleError    = null;
              this._saveTemplateCache();
            }
          },
          { type: 'render_template', template: titleText, variables },
        );
      } catch (e) {
        this._titleError = e;
        console.error('[dashboard-header-card] Title template error:', e);
      }
    }

    if (this._isTemplate(subtitleText)) {
      try {
        this._subtitleUnsubscribe = await this._hass.connection.subscribeMessage(
          (msg) => {
            if (msg.error != null) {
              this._subtitleError = msg.error;
            } else {
              this._subtitleRendered = msg.result ?? '';
              this._subtitleError    = null;
              this._saveTemplateCache();
            }
          },
          { type: 'render_template', template: subtitleText, variables },
        );
      } catch (e) {
        this._subtitleError = e;
        console.error('[dashboard-header-card] Subtitle template error:', e);
      }
    }
  }

  // ── More-info dialog ──────────────────────────────────────────────────────

  _openMoreInfo(entityId) {
    if (!entityId) return;
    this.dispatchEvent(new CustomEvent('hass-more-info', {
      bubbles: true, composed: true, detail: { entityId },
    }));
  }

  // ── Template cache (localStorage) ───────────────────────────────────────

  _loadTemplateCache() {
    try { return JSON.parse(localStorage.getItem('dhc-template-cache')) || {}; }
    catch (_) { return {}; }
  }

  _saveTemplateCache() {
    try {
      localStorage.setItem('dhc-template-cache', JSON.stringify({
        title: this._titleRendered, subtitle: this._subtitleRendered,
      }));
    } catch (_) {}
  }

  // ── CSS custom properties ─────────────────────────────────────────────────

  _applyCSSVars() {
    const cfg         = this._config ?? {};
    const bgColor     = cfg.background?.trim()
      || 'var(--sidebar-background-color, var(--secondary-background-color, var(--ha-card-background, #fff)))';
    const align       = cfg.badges_align    ?? 'left';
    const overflow    = cfg.badges_overflow ?? 'wrap';
    const justify     = align    === 'right'  ? 'flex-end' : align    === 'center' ? 'center' : 'flex-start';
    const flexWrap    = overflow === 'scroll' ? 'nowrap'   : 'wrap';
    const overflowX   = overflow === 'scroll' ? 'auto'     : 'visible';
    this.style.setProperty('--dhc-bg',                bgColor);
    this.style.setProperty('--dhc-badges-justify',    justify);
    this.style.setProperty('--dhc-badges-flex-wrap',  flexWrap);
    this.style.setProperty('--dhc-badges-overflow-x', overflowX);
  }

  // ── Main render ───────────────────────────────────────────────────────────

  render() {
    if (!this._config || !this._hass) return html``;

    const editMode = this._isInEditMode();
    this._lastEditMode = editMode;

    const scrollMode = !editMode && this._isScrollMode();
    this._lastScrollMode = scrollMode;

    const floating = !editMode && !scrollMode && this._isFloating();
    this._lastFloating = floating;

    const person   = this._getPersonEntity();
    const picture  = person?.attributes?.entity_picture;
    const initial  = (this._hass.user?.name || 'U').charAt(0).toUpperCase();
    const personId = person?.entity_id ?? this._config.person_entity ?? '';

    const subtitleText = this._config.subtitle ?? DEFAULT_SUBTITLE_TEMPLATE;

    const weatherId = this._config.weather_entity;
    const weather   = weatherId ? this._hass.states[weatherId] : null;
    const wIcon     = WEATHER_ICONS[weather?.state] ?? 'mdi:weather-cloudy';
    const wTemp     = weather?.attributes?.temperature;
    const wUnit     = weather?.attributes?.temperature_unit ?? '°C';

    const hasBadges = Array.isArray(this._config.badges) && this._config.badges.length > 0;

    const cardClass = editMode    ? 'edit-mode'
                    : scrollMode  ? 'scroll-mode'
                    : floating    ? 'fixed floating-style'
                    :               'fixed';

    const titleErrorMsg = this._titleError != null
      ? (typeof this._titleError === 'object'
          ? (this._titleError.message ?? JSON.stringify(this._titleError))
          : String(this._titleError))
      : '';

    const subtitleErrorMsg = this._subtitleError != null
      ? (typeof this._subtitleError === 'object'
          ? (this._subtitleError.message ?? JSON.stringify(this._subtitleError))
          : String(this._subtitleError))
      : '';

    return html`
      ${(!editMode && !scrollMode) ? html`<div class="spacer"></div>` : ''}
      <ha-card class="${cardClass}">
        ${hasBadges && this._badgeEls?.length ? html`<div class="badges-row">${this._badgeEls.map(el => html`${el}`)}</div>` : ''}
        <div class="main-row">
          <div id="avatar-wrap" role="button" tabindex="0" aria-label="Person Details"
               style="${personId ? 'cursor:pointer' : ''}"
               @click=${() => this._openMoreInfo(personId)}
               @keydown=${(e) => { if (e.key === 'Enter' || e.key === ' ') this._openMoreInfo(personId); }}>
            ${picture
              ? html`<img class="avatar" src="${picture}" alt="Avatar">`
              : html`<div class="avatar-fallback">${initial}</div>`
            }
          </div>
          <div class="user-info">
            ${this._titleError != null
              ? html`<hui-warning>${titleErrorMsg}</hui-warning>`
              : (this._titleRendered ? html`<p class="greeting">${this._titleRendered}</p>` : '')
            }
            ${subtitleText
              ? (this._subtitleError != null
                ? html`<hui-warning>${subtitleErrorMsg}</hui-warning>`
                : (this._subtitleRendered ? html`<p class="subtitle">${this._subtitleRendered}</p>` : '')
              )
              : ''
            }
          </div>
          ${weather ? html`
            <div class="weather" @click=${() => this._openMoreInfo(weatherId)}>
              <ha-icon icon="${wIcon}"></ha-icon>
              ${wTemp !== undefined ? html`<span class="weather-temp">${Math.round(wTemp)}${wUnit}</span>` : ''}
            </div>
          ` : ''}
        </div>
      </ha-card>
    `;
  }

  // ── Post-render imperative work ───────────────────────────────────────────

  updated() {
    if (!this._config || !this._hass) return;

    this._applyCSSVars();

    // Badges: re-create when config.badges changes
    const badgesKey = JSON.stringify(this._config.badges ?? []);
    if (badgesKey !== this._badgesKey) {
      this._badgesKey = badgesKey;
      this._renderBadges();
    }

    // Template subscriptions: re-subscribe when template config changes
    const templateKey = `${this._config.title ?? ''}|${this._config.subtitle ?? ''}|${this._config.person_entity ?? ''}`;
    if (templateKey !== this._templateKey) {
      this._templateKey = templateKey;
      this._subscribeTemplates();
    }

    // Position tracking: start once after first real render
    if (!this._resizeObserver && !this._isInEditMode()) {
      this._setupPositionTracking();
    }
    if (this._isInEditMode() || this._isScrollMode()) {
      const card = this.shadowRoot?.querySelector('ha-card');
      if (card) { card.style.top = ''; card.style.left = ''; card.style.right = ''; }
      const spacer = this.shadowRoot?.querySelector('.spacer');
      if (spacer) { spacer.style.height = ''; }
    } else {
      this._updateFixedPosition();
    }
  }

  // ── Badges ────────────────────────────────────────────────────────────────

  _renderBadges() {
    const badges = this._config.badges;
    if (!Array.isArray(badges)) { this._badgeEls = []; return; }

    const els = [];
    const pending = [];

    for (const badgeConfig of badges) {
      if (!badgeConfig?.type) continue;
      const el = document.createElement('hui-badge');
      const init = () => {
        try { el.config = badgeConfig; } catch (_) {}
        if (this._hass) { try { el.hass = this._hass; } catch (_) {} }
        try { if (typeof el.load === 'function') el.load(); } catch (_) {}
      };
      if (customElements.get('hui-badge')) {
        init();
      } else {
        pending.push(customElements.whenDefined('hui-badge').then(init));
      }
      els.push(el);
    }

    this._badgeEls = els;
    if (pending.length) Promise.all(pending).then(() => this.requestUpdate());
  }
}

// ── Visual editor ───────────────────────────────────────────────────────────

// SVG previews for the visual badge-settings selectors (as lit templates)
const SVG_OVERFLOW_WRAP = html`
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 72 44" width="72" height="44">
    <rect x="1" y="1" width="70" height="42" rx="4" stroke="currentColor" stroke-width="1.5" stroke-dasharray="4 2" fill="none" opacity="0.4"/>
    <rect x="4"  y="8"  width="13" height="8" rx="4" fill="currentColor" opacity="0.75"/>
    <rect x="19" y="8"  width="13" height="8" rx="4" fill="currentColor" opacity="0.75"/>
    <rect x="34" y="8"  width="13" height="8" rx="4" fill="currentColor" opacity="0.75"/>
    <rect x="49" y="8"  width="13" height="8" rx="4" fill="currentColor" opacity="0.75"/>
    <rect x="4"  y="20" width="13" height="8" rx="4" fill="currentColor" opacity="0.75"/>
    <rect x="19" y="20" width="13" height="8" rx="4" fill="currentColor" opacity="0.75"/>
  </svg>`;

const SVG_OVERFLOW_SCROLL = html`
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 72 26" width="72" height="26">
    <rect x="1" y="1" width="70" height="24" rx="4" stroke="currentColor" stroke-width="1.5" stroke-dasharray="4 2" fill="none" opacity="0.4"/>
    <rect x="4"  y="8" width="13" height="8" rx="4" fill="currentColor" opacity="0.75"/>
    <rect x="19" y="8" width="13" height="8" rx="4" fill="currentColor" opacity="0.75"/>
    <rect x="34" y="8" width="13" height="8" rx="4" fill="currentColor" opacity="0.75"/>
    <rect x="49" y="8" width="13" height="8" rx="4" fill="currentColor" opacity="0.75"/>
    <rect x="64" y="8" width="13" height="8" rx="4" fill="currentColor" opacity="0.25"/>
  </svg>`;

const SVG_ALIGN_LEFT = html`
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 72 26" width="72" height="26">
    <rect x="1" y="1" width="70" height="24" rx="4" stroke="currentColor" stroke-width="1.5" stroke-dasharray="4 2" fill="none" opacity="0.4"/>
    <rect x="4"  y="8" width="13" height="8" rx="4" fill="currentColor" opacity="0.75"/>
    <rect x="19" y="8" width="13" height="8" rx="4" fill="currentColor" opacity="0.75"/>
    <rect x="34" y="8" width="13" height="8" rx="4" fill="currentColor" opacity="0.75"/>
  </svg>`;

const SVG_ALIGN_CENTER = html`
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 72 26" width="72" height="26">
    <rect x="1" y="1" width="70" height="24" rx="4" stroke="currentColor" stroke-width="1.5" stroke-dasharray="4 2" fill="none" opacity="0.4"/>
    <rect x="14" y="8" width="13" height="8" rx="4" fill="currentColor" opacity="0.75"/>
    <rect x="29" y="8" width="13" height="8" rx="4" fill="currentColor" opacity="0.75"/>
    <rect x="44" y="8" width="13" height="8" rx="4" fill="currentColor" opacity="0.75"/>
  </svg>`;

const SVG_ALIGN_RIGHT = html`
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 72 26" width="72" height="26">
    <rect x="1" y="1" width="70" height="24" rx="4" stroke="currentColor" stroke-width="1.5" stroke-dasharray="4 2" fill="none" opacity="0.4"/>
    <rect x="24" y="8" width="13" height="8" rx="4" fill="currentColor" opacity="0.75"/>
    <rect x="39" y="8" width="13" height="8" rx="4" fill="currentColor" opacity="0.75"/>
    <rect x="54" y="8" width="13" height="8" rx="4" fill="currentColor" opacity="0.75"/>
  </svg>`;

// ── SVG templates for layout visual selectors ─────────────────────────────────

const SVG_DOCKED = html`
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 72 44" width="72" height="44">
    <rect x="1" y="1" width="70" height="42" rx="4" stroke="currentColor" stroke-width="1.5" stroke-dasharray="4 2" fill="none" opacity="0.4"/>
    <rect x="1" y="1" width="70" height="11" fill="currentColor" opacity="0.75"/>
  </svg>`;

const SVG_FLOATING = html`
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 72 44" width="72" height="44">
    <rect x="1" y="1" width="70" height="42" rx="4" stroke="currentColor" stroke-width="1.5" stroke-dasharray="4 2" fill="none" opacity="0.4"/>
    <rect x="10" y="3" width="52" height="11" rx="6" fill="currentColor" opacity="0.75"/>
  </svg>`;

// ── Editor labels / helpers / schemas ─────────────────────────────────────────

const EDITOR_LABELS = {
  person_entity:       'Person Entity',
  title:               'Title',
  subtitle:            'Subtitle',
  weather_entity:      'Weather Entity',
  background:          'Background Color (CSS)',
  top_offset:          'Top Offset',
  max_width:           'Max Width',
  scroll_in_landscape: 'Landscape: Scroll With Page',
};

const EDITOR_HELPERS = {
  person_entity:       'Auto-detected if left empty',
  title:               'Supports Jinja2 templates, e.g. {{ states(\'sensor.name\') }}',
  subtitle:            'Supports Jinja2 templates, e.g. {% if is_state(\'person.me\', \'home\') %}Home{% endif %}',
  background:          'CSS value or variable, e.g. var(--sidebar-background-color)',
  top_offset:          '"auto" measures the HA header bar automatically',
  max_width:           'In floating mode: card is centered when the section is wider',
  scroll_in_landscape: 'In landscape mode on mobile (height < breakpoint) scroll with page instead of staying fixed',
};

// Schema definitions (stable references for ha-form)
const SCHEMA_CONTENT = [
  { name: 'person_entity', selector: { entity: { domain: 'person' } } },
  { name: 'title',         selector: { text: {} } },
  { name: 'subtitle',      selector: { text: {} } },
];
const SCHEMA_WEATHER = [
  { name: 'weather_entity', selector: { entity: { domain: 'weather' } } },
];
const SCHEMA_APPEARANCE = [
  { name: 'background', selector: { text: {} } },
];
const SCHEMA_MAX_WIDTH = [
  { name: 'max_width', selector: { number: { min: 100, max: 3840, mode: 'box', unit_of_measurement: 'px' } } },
];
const SCHEMA_POSITION = [
  { name: 'top_offset',          selector: { text: {} } },
  { name: 'scroll_in_landscape', selector: { boolean: {} } },
];

// ── Editor styles ───────────────────────────────────────────────────────────

const EDITOR_STYLES = css`
  :host { display: block; }

  /* ── Tab bar ── */
  .tabs {
    display: flex;
    border-bottom: 1px solid var(--divider-color, rgba(0,0,0,.12));
    margin-bottom: 16px;
  }
  .tab {
    flex: 1;
    padding: 10px 4px;
    background: none;
    border: none;
    border-bottom: 2px solid transparent;
    margin-bottom: -1px;
    cursor: pointer;
    font-family: var(--mdc-typography-button-font-family, Roboto, sans-serif);
    font-size: var(--mdc-typography-button-font-size, 13px);
    font-weight: var(--mdc-typography-button-font-weight, 500);
    color: var(--secondary-text-color, #727272);
    transition: color 150ms, border-color 150ms;
    text-transform: var(--mdc-typography-button-text-transform, uppercase);
    letter-spacing: var(--mdc-typography-button-letter-spacing, 0.0892857143em);
    -webkit-tap-highlight-color: transparent;
  }
  .tab.active {
    color: var(--primary-color, #03a9f4);
    border-bottom-color: var(--primary-color, #03a9f4);
  }
  .tab-panel        { display: none; }
  .tab-panel.active { display: block; }

  /* ── Expansion panels ── */
  ha-expansion-panel {
    margin-bottom: 8px;
  }

  /* ── Badge list items ── */
  .badge-item {
    border: 1px solid var(--divider-color, rgba(0,0,0,.12));
    border-radius: 8px;
    margin-bottom: 4px;
    overflow: hidden;
    transition: opacity 0.15s, border-color 0.15s;
  }
  .badge-item.dragging         { opacity: 0.35; }
  .badge-item.drag-over-top    { border-top:    2px solid var(--primary-color, #03a9f4); }
  .badge-item.drag-over-bottom { border-bottom: 2px solid var(--primary-color, #03a9f4); }
  .badge-item-header {
    display: flex;
    align-items: center;
    gap: 2px;
    padding: 4px 4px 4px 0;
  }
  .badge-item-header.editor-open {
    border-bottom: 1px solid var(--divider-color, rgba(0,0,0,.12));
  }
  .drag-handle {
    cursor: grab;
    color: var(--secondary-text-color, #727272);
    display: flex;
    align-items: center;
    padding: 4px 2px;
    flex-shrink: 0;
  }
  .drag-handle:active { cursor: grabbing; }
  .badge-item-label-wrap {
    flex: 1;
    display: flex;
    flex-direction: column;
    min-width: 0;
    padding: 4px 0;
  }
  .badge-item-label {
    font-size: 13px;
    font-weight: 500;
    color: var(--primary-text-color);
    font-family: var(--mdc-typography-font-family, Roboto, sans-serif);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .badge-item-sublabel {
    font-size: 11px;
    color: var(--secondary-text-color, #727272);
    font-family: var(--mdc-typography-font-family, Roboto, sans-serif);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .badge-icon-btn {
    background: none;
    border: none;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 36px;
    height: 36px;
    border-radius: 50%;
    color: var(--secondary-text-color, #727272);
    transition: color 0.15s, background 0.15s;
    flex-shrink: 0;
  }
  .badge-icon-btn:hover {
    background: var(--secondary-background-color, rgba(0,0,0,.06));
    color: var(--primary-text-color);
  }
  .badge-icon-btn.edit-active  { color: var(--primary-color, #03a9f4); }
  .badge-icon-btn.delete-btn   { color: var(--error-color, #f44336); }
  .badge-icon-btn.delete-btn:hover { color: var(--error-color, #f44336); }
  .badge-editor-slot { padding: 4px 4px 8px; }
  .badge-item ha-expansion-panel {
    --expansion-panel-summary-padding: 0 12px;
    --expansion-panel-content-padding: 0 12px 12px;
  }

  /* ── Add badge button ── */
  .add-badge-btn {
    width: 100%;
    margin-top: 4px;
    padding: 10px;
    background: none;
    border: 1px dashed var(--divider-color, rgba(0,0,0,.2));
    border-radius: 8px;
    color: var(--primary-color, #03a9f4);
    cursor: pointer;
    font-size: 13px;
    font-family: var(--mdc-typography-button-font-family, Roboto, sans-serif);
    font-weight: 500;
    letter-spacing: var(--mdc-typography-button-letter-spacing, 0.0892857143em);
  }
  .add-badge-btn:hover {
    background: var(--secondary-background-color, rgba(0,0,0,.04));
  }
  #badge-type-picker { margin-top: 8px; }

  /* ── Visual selectors (overflow / align) ── */
  .visual-selector-label {
    font-size: 12px;
    font-weight: 500;
    color: var(--secondary-text-color, #727272);
    font-family: var(--mdc-typography-font-family, Roboto, sans-serif);
    margin: 14px 0 6px;
  }
  .visual-selector-row {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    margin-bottom: 4px;
  }
  .visual-option {
    flex: 1;
    min-width: 70px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    padding: 10px 8px 8px;
    border: 2px solid var(--divider-color, rgba(0,0,0,.12));
    border-radius: 12px;
    cursor: pointer;
    background: transparent;
    transition: border-color 0.15s, background 0.15s;
    position: relative;
    user-select: none;
    -webkit-tap-highlight-color: transparent;
  }
  .visual-option input[type="radio"] {
    position: absolute;
    top: 8px;
    left: 8px;
    margin: 0;
    accent-color: var(--primary-color, #03a9f4);
    pointer-events: none;
  }
  .visual-option.selected {
    border-color: var(--primary-color, #03a9f4);
    background: color-mix(in srgb, var(--primary-color, #03a9f4) 8%, transparent);
  }
  .visual-preview {
    color: var(--secondary-text-color, #727272);
    margin-top: 10px;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .visual-option.selected .visual-preview {
    color: var(--primary-color, #03a9f4);
  }
  .visual-option-label {
    font-size: 12px;
    color: var(--primary-text-color, #212121);
    font-family: var(--mdc-typography-font-family, Roboto, sans-serif);
  }
`;

// ── Editor class ────────────────────────────────────────────────────────────

class DashboardHeaderCardEditor extends LitElement {
  static get properties() {
    return {
      _config:         { state: true },
      _activeTab:      { state: true },
      _openBadgeIndex: { state: true },
      _showAddPicker:  { state: true },
    };
  }

  static get styles() { return EDITOR_STYLES; }

  constructor() {
    super();
    this._config         = {};
    this._hass           = null;
    this._lovelace       = null;
    this._activeTab      = 'settings';
    this._openBadgeIndex = null;
    this._showAddPicker  = false;
    this._mountedEditors  = [];
    this._addPickerEditor = null;
  }

  // ── hass / lovelace (managed manually) ────────────────────────────────────

  get hass() { return this._hass; }

  set hass(hass) {
    this._hass = hass;
    this.shadowRoot?.querySelectorAll('ha-form').forEach(f => { f.hass = hass; });
    for (const { editor } of this._mountedEditors) {
      try { editor.hass = hass; } catch (_) {}
    }
    if (this._addPickerEditor) {
      try { this._addPickerEditor.hass = hass; } catch (_) {}
    }
  }

  get lovelace() { return this._lovelace; }

  set lovelace(lovelace) {
    this._lovelace = lovelace;
    for (const { editor } of this._mountedEditors) {
      try { editor.lovelace = lovelace; } catch (_) {}
    }
  }

  setConfig(config) {
    this._config = { ...config };
  }

  // ── Form data ─────────────────────────────────────────────────────────────

  _formData() {
    const cfg  = this._config;
    const data = {
      person_entity:       cfg.person_entity       ?? '',
      title:               cfg.title               ?? DEFAULT_TITLE_TEMPLATE,
      subtitle:            cfg.subtitle            ?? DEFAULT_SUBTITLE_TEMPLATE,
      weather_entity:      cfg.weather_entity      ?? '',
      background:          cfg.background          ?? '',
      top_offset:          cfg.top_offset          ?? 'auto',
      scroll_in_landscape: cfg.scroll_in_landscape ?? false,
    };
    if (cfg.max_width != null) data.max_width = cfg.max_width;
    return data;
  }

  // ── Event handlers ────────────────────────────────────────────────────────

  _onValueChanged(e) {
    const updated = { ...this._config, ...e.detail.value };
    if (!updated.max_width) delete updated.max_width;
    this._fireConfigChanged(updated);
  }

  _setVisualOption(name, value) {
    this._fireConfigChanged({ ...this._config, [name]: value });
  }

  _toggleBadgeEditor(i) {
    if (this._openBadgeIndex === i) {
      this._openBadgeIndex = null;
    } else {
      this._openBadgeIndex = i;
    }
    this._mountedEditors = [];
  }

  _deleteBadge(i) {
    const newBadges = (this._config.badges ?? []).filter((_, idx) => idx !== i);
    const newConfig = { ...this._config };
    if (newBadges.length) newConfig.badges = newBadges;
    else delete newConfig.badges;
    if (this._openBadgeIndex === i)    this._openBadgeIndex = null;
    else if (this._openBadgeIndex > i) this._openBadgeIndex--;
    this._mountedEditors = [];
    this._fireConfigChanged(newConfig);
  }

  _fireConfigChanged(config) {
    this._config = config;
    this.dispatchEvent(new CustomEvent('config-changed', {
      bubbles: true, composed: true, detail: { config },
    }));
  }

  // ── Drag-and-drop (imperative DOM manipulation) ───────────────────────────

  _onDragStart(e, i) {
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(i));
    setTimeout(() => e.currentTarget.classList.add('dragging'), 0);
  }

  _onDragEnd(e) {
    e.currentTarget.classList.remove('dragging');
    this.shadowRoot.querySelectorAll('.drag-over-top, .drag-over-bottom')
      .forEach(el => el.classList.remove('drag-over-top', 'drag-over-bottom'));
  }

  _onDragOver(e) {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    this.shadowRoot.querySelectorAll('.drag-over-top, .drag-over-bottom')
      .forEach(el => el.classList.remove('drag-over-top', 'drag-over-bottom'));
    const item = e.currentTarget;
    const rect = item.getBoundingClientRect();
    item.classList.add(e.clientY < rect.top + rect.height / 2 ? 'drag-over-top' : 'drag-over-bottom');
  }

  _onDragLeave(e) {
    if (!e.currentTarget.contains(e.relatedTarget)) {
      e.currentTarget.classList.remove('drag-over-top', 'drag-over-bottom');
    }
  }

  _onDrop(e, toIndex) {
    e.preventDefault();
    e.currentTarget.classList.remove('drag-over-top', 'drag-over-bottom');
    const fromIndex = parseInt(e.dataTransfer.getData('text/plain'));
    if (fromIndex === toIndex) return;
    const rect         = e.currentTarget.getBoundingClientRect();
    const insertBefore = e.clientY < rect.top + rect.height / 2;
    const newBadges    = [...(this._config.badges ?? [])];
    const [moved]      = newBadges.splice(fromIndex, 1);
    let insertAt = fromIndex < toIndex ? toIndex - 1 : toIndex;
    if (!insertBefore) insertAt++;
    newBadges.splice(Math.max(0, Math.min(insertAt, newBadges.length)), 0, moved);
    this._openBadgeIndex = null;
    this._mountedEditors = [];
    this._fireConfigChanged({ ...this._config, badges: newBadges });
  }

  // ── Render ────────────────────────────────────────────────────────────────

  render() {
    return html`
      <div class="tabs">
        <button class="tab ${this._activeTab === 'settings' ? 'active' : ''}"
                @click=${() => { this._activeTab = 'settings'; }}>${t(this._hass, 'Settings')}</button>
        <button class="tab ${this._activeTab === 'badges' ? 'active' : ''}"
                @click=${() => { this._activeTab = 'badges'; }}>${t(this._hass, 'Badges')}</button>
      </div>
      <div class="tab-panel ${this._activeTab === 'settings' ? 'active' : ''}">
        ${this._renderSettingsPanel()}
      </div>
      <div class="tab-panel ${this._activeTab === 'badges' ? 'active' : ''}">
        ${this._renderBadgesPanel()}
      </div>
    `;
  }

  _renderSettingsPanel() {
    const data = this._formData();
    const _computeLabel  = (s) => t(this._hass, EDITOR_LABELS[s.name] ?? s.name);
    const _computeHelper = (s) => t(this._hass, EDITOR_HELPERS[s.name] ?? '');
    const floatMobile  = !!this._config.floating_mobile;
    const floatDesktop = !!this._config.floating_desktop;
    const isFloating   = floatMobile || floatDesktop;
    return html`
      <ha-expansion-panel .header=${t(this._hass, 'Content')} leftChevron outlined expanded>
        <ha-icon slot="leading-icon" icon="mdi:text-short"></ha-icon>
        <ha-form .hass=${this._hass} .data=${data} .schema=${SCHEMA_CONTENT}
                 .computeLabel=${_computeLabel} .computeHelper=${_computeHelper}
                 @value-changed=${(e) => this._onValueChanged(e)}></ha-form>
      </ha-expansion-panel>
      <ha-expansion-panel .header=${t(this._hass, 'Weather')} leftChevron outlined>
        <ha-icon slot="leading-icon" icon="mdi:weather-partly-cloudy"></ha-icon>
        <ha-form .hass=${this._hass} .data=${data} .schema=${SCHEMA_WEATHER}
                 .computeLabel=${_computeLabel} .computeHelper=${_computeHelper}
                 @value-changed=${(e) => this._onValueChanged(e)}></ha-form>
      </ha-expansion-panel>
      <ha-expansion-panel .header=${t(this._hass, 'Appearance')} leftChevron outlined>
        <ha-icon slot="leading-icon" icon="mdi:palette-outline"></ha-icon>
        <ha-form .hass=${this._hass} .data=${data} .schema=${SCHEMA_APPEARANCE}
                 .computeLabel=${_computeLabel} .computeHelper=${_computeHelper}
                 @value-changed=${(e) => this._onValueChanged(e)}></ha-form>
      </ha-expansion-panel>
      <ha-expansion-panel .header=${t(this._hass, 'Layout')} leftChevron outlined>
        <ha-icon slot="leading-icon" icon="mdi:page-layout-header"></ha-icon>
        <div class="visual-selector-label">${t(this._hass, 'Mobile')}</div>
        <div class="visual-selector-row">
          ${this._renderVisualOption('floating_mobile', false, floatMobile, t(this._hass, 'Docked'), SVG_DOCKED)}
          ${this._renderVisualOption('floating_mobile', true, floatMobile, t(this._hass, 'Floating'), SVG_FLOATING)}
        </div>
        <div class="visual-selector-label">${t(this._hass, 'Desktop')}</div>
        <div class="visual-selector-row">
          ${this._renderVisualOption('floating_desktop', false, floatDesktop, t(this._hass, 'Docked'), SVG_DOCKED)}
          ${this._renderVisualOption('floating_desktop', true, floatDesktop, t(this._hass, 'Floating'), SVG_FLOATING)}
        </div>
        ${isFloating ? html`
          <ha-form .hass=${this._hass} .data=${data} .schema=${SCHEMA_MAX_WIDTH}
                   .computeLabel=${_computeLabel} .computeHelper=${_computeHelper}
                   @value-changed=${(e) => this._onValueChanged(e)}></ha-form>
        ` : ''}
      </ha-expansion-panel>
      <ha-expansion-panel .header=${t(this._hass, 'Position & Behavior')} leftChevron outlined>
        <ha-icon slot="leading-icon" icon="mdi:dock-top"></ha-icon>
        <ha-form .hass=${this._hass} .data=${data} .schema=${SCHEMA_POSITION}
                 .computeLabel=${_computeLabel} .computeHelper=${_computeHelper}
                 @value-changed=${(e) => this._onValueChanged(e)}></ha-form>
      </ha-expansion-panel>
    `;
  }

  _renderBadgesPanel() {
    const badges   = this._config.badges ?? [];
    const overflow = this._config.badges_overflow ?? 'wrap';
    const align    = this._config.badges_align    ?? 'left';

    return html`
      <div class="visual-selector-label">${t(this._hass, 'Badges Overflow')}</div>
      <div class="visual-selector-row">
        ${this._renderVisualOption('badges_overflow', 'wrap',   overflow, t(this._hass, 'Wrap'),  SVG_OVERFLOW_WRAP)}
        ${this._renderVisualOption('badges_overflow', 'scroll', overflow, t(this._hass, 'Scroll'),  SVG_OVERFLOW_SCROLL)}
      </div>
      <div class="visual-selector-label">${t(this._hass, 'Badges Alignment')}</div>
      <div class="visual-selector-row">
        ${this._renderVisualOption('badges_align', 'left',   align, t(this._hass, 'Left'),  SVG_ALIGN_LEFT)}
        ${this._renderVisualOption('badges_align', 'center', align, t(this._hass, 'Center'),  SVG_ALIGN_CENTER)}
        ${this._renderVisualOption('badges_align', 'right',  align, t(this._hass, 'Right'), SVG_ALIGN_RIGHT)}
      </div>
      <div class="visual-selector-label">${t(this._hass, 'Badges')}</div>
      <div id="badges-list">
        ${badges.map((badge, i) => this._renderBadgeItem(badge, i))}
      </div>
      ${this._showAddPicker
        ? html`<div id="badge-type-picker"></div>`
        : html`<button class="add-badge-btn" @click=${() => { this._showAddPicker = true; }}>${t(this._hass, '+ Add Badge')}</button>`
      }
    `;
  }

  _renderVisualOption(name, value, current, label, svgTemplate) {
    const selected = value === current;
    return html`
      <label class="visual-option ${selected ? 'selected' : ''}"
             @click=${() => this._setVisualOption(name, value)}>
        <input type="radio" name="${name}" value="${value}" .checked=${selected}>
        <div class="visual-preview">${svgTemplate}</div>
        <span class="visual-option-label">${label}</span>
      </label>
    `;
  }

  _renderBadgeItem(badge, i) {
    const isOpen = this._openBadgeIndex === i;
    return html`
      <div class="badge-item" draggable="true"
           @dragstart=${(e) => this._onDragStart(e, i)}
           @dragend=${(e) => this._onDragEnd(e)}
           @dragover=${(e) => this._onDragOver(e)}
           @dragleave=${(e) => this._onDragLeave(e)}
           @drop=${(e) => this._onDrop(e, i)}>
        <div class="badge-item-header ${isOpen ? 'editor-open' : ''}">
          <span class="drag-handle" title="${t(this._hass, 'Move')}">
            <ha-icon icon="mdi:drag"></ha-icon>
          </span>
          <div class="badge-item-label-wrap">
            <span class="badge-item-label">${this._badgeDisplayName(badge)}</span>
            ${badge.entity ? html`<span class="badge-item-sublabel">${badge.entity}</span>` : ''}
          </div>
          <button class="badge-icon-btn ${isOpen ? 'edit-active' : ''}" title="${t(this._hass, 'Edit')}"
                  @click=${() => this._toggleBadgeEditor(i)}>
            <ha-icon icon="mdi:pencil"></ha-icon>
          </button>
          <button class="badge-icon-btn delete-btn" title="${t(this._hass, 'Remove')}"
                  @click=${() => this._deleteBadge(i)}>
            <ha-icon icon="mdi:delete"></ha-icon>
          </button>
        </div>
        ${isOpen ? html`
          <div class="badge-editor-slot" id="badge-editor-${i}"></div>
          <ha-expansion-panel .header=${t(this._hass, 'Visibility')} leftChevron outlined>
            <ha-icon slot="leading-icon" icon="mdi:eye-off-outline"></ha-icon>
            <ha-card-conditions-editor
              .hass=${this._hass}
              .conditions=${badge.visibility ?? []}
              @value-changed=${(e) => this._onBadgeVisibilityChanged(e, i)}
            ></ha-card-conditions-editor>
          </ha-expansion-panel>
        ` : ''}
      </div>
    `;
  }

  _onBadgeVisibilityChanged(e, index) {
    e.stopPropagation();
    const conditions = e.detail.value;
    const newBadges = [...(this._config.badges ?? [])];
    const updated = { ...newBadges[index] };
    if (conditions?.length) updated.visibility = conditions;
    else delete updated.visibility;
    newBadges[index] = updated;
    this._fireConfigChanged({ ...this._config, badges: newBadges });
  }

  // ── Post-render imperative work ───────────────────────────────────────────

  updated() {
    // Mount badge editor if slot is visible and empty
    if (this._openBadgeIndex !== null) {
      const badges = this._config.badges ?? [];
      if (this._openBadgeIndex < badges.length) {
        const slot = this.shadowRoot?.getElementById(`badge-editor-${this._openBadgeIndex}`);
        if (slot && !slot.firstChild) {
          this._mountBadgeElementEditor(slot, badges[this._openBadgeIndex], this._openBadgeIndex);
        }
      }
    }

    // Mount add-badge picker if shown and empty
    if (this._showAddPicker) {
      const picker = this.shadowRoot?.getElementById('badge-type-picker');
      if (picker && !picker.firstChild) {
        this._mountAddBadgePicker();
      }
    }
  }

  // ── Imperative editor mounting ────────────────────────────────────────────

  _mountBadgeElementEditor(slot, badgeConfig, index) {
    const mount = () => {
      const editor    = document.createElement('hui-card-element-editor');
      editor.hass     = this._hass;
      editor.lovelace = this._lovelace;
      editor.value    = badgeConfig;

      editor.addEventListener('config-changed', (e) => {
        e.stopPropagation();
        if (!e.detail?.config) return;
        const newBadges = [...(this._config.badges ?? [])];
        newBadges[index] = e.detail.config;
        this._fireConfigChanged({ ...this._config, badges: newBadges });
      });
      editor.addEventListener('GUImode-changed', (e) => e.stopPropagation());

      slot.appendChild(editor);
      this._mountedEditors.push({ editor, index });
    };

    if (customElements.get('hui-card-element-editor')) {
      mount();
    } else {
      customElements.whenDefined('hui-card-element-editor').then(mount);
    }
  }

  _mountAddBadgePicker() {
    const slot = this.shadowRoot?.getElementById('badge-type-picker');
    if (!slot || this._addPickerEditor) return;

    const customOpts = (window.customBadges ?? [])
      .map(b => ({ value: `custom:${b.type}`, label: b.name || b.type }));
    const options = [
      { value: 'entity', label: t(this._hass, 'Entity Badge') },
      ...customOpts,
    ];

    const mount = () => {
      const form = document.createElement('ha-form');
      form.hass   = this._hass;
      form.schema = [{ name: 'type', label: t(this._hass, 'Badge Type'), selector: { select: { options, mode: 'dropdown' } } }];
      form.data   = { type: '' };
      form.computeLabel = (s) => s.label;

      form.addEventListener('value-changed', (e) => {
        e.stopPropagation();
        const type = e.detail.value?.type;
        if (!type) return;
        const newBadges = [...(this._config.badges ?? []), { type }];
        this._showAddPicker  = false;
        this._addPickerEditor = null;
        this._fireConfigChanged({ ...this._config, badges: newBadges });
      });

      slot.appendChild(form);
      this._addPickerEditor = form;
    };

    if (customElements.get('ha-form')) {
      mount();
    } else {
      customElements.whenDefined('ha-form').then(mount);
    }
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  _badgeDisplayName(cfg) {
    if (!cfg?.type) return 'Badge';
    const raw = cfg.type.replace(/^custom:/, '');
    return raw.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  }
}

// ── Registration ────────────────────────────────────────────────────────────

customElements.define('dashboard-header-card-editor', DashboardHeaderCardEditor);
customElements.define('dashboard-header-card', DashboardHeaderCard);

window.customCards = window.customCards || [];
window.customCards.push({
  type:        'dashboard-header-card',
  name:        'Dashboard Header Card',
  description: 'Sticky header with user avatar, greeting, presence and weather',
  preview:     true,
});

console.info(
  `%c DASHBOARD-HEADER-CARD %c v${VERSION} `,
  'color:#fff;background:#1565c0;font-weight:bold;padding:2px 6px;border-radius:4px 0 0 4px;',
  'color:#1565c0;background:#fff;font-weight:bold;padding:2px 6px;border-radius:0 4px 4px 0;',
);
