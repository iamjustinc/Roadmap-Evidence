import { loadCohort, loadScenario, loadDraft, approvePlan } from "./api.js";

// Fixed bay order so geometry never shifts between states; SAML sits in the
// center slot of the eight.
const BAYS = [
  "Mobile offline mode",
  "Bulk provisioning",
  "Audit log export",
  "SAML SSO",
  "SCIM provisioning",
  "API rate limits",
  "Custom roles",
  "Data residency"
];
const SHORTLIST = ["Audit log export", "SCIM provisioning"];
const SHORT_NAME = { "Audit log export": "Audit", "SCIM provisioning": "SCIM" };
const VALUE_SCALE_MAX = 3_000_000;
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

const state = {
  view: "dashboard",
  data: null,
  loadError: null,
  pinned: "SAML SSO",
  preview: null,
  scenario: null,
  scenarioBusy: null,
  ejectPending: false,
  assemblePending: false,
  drawer: null,
  shortlistSource: null,
  table: { tab: "features", query: "", shortlistOnly: false, theme: "all", level: "all" },
  plan: {
    feature: "Audit log export",
    drafts: {},
    draftKey: null,
    draftError: null,
    fields: {},
    omitted: {},
    save: { status: "idle" },
    slot: null
  }
};

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ESC[c]);
const money = (n) => (n == null ? "Amount missing" : `$${Math.round(n).toLocaleString("en-US")}`);
const oppName = (name) => name.replace(/^\d+ - /, "");
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const initials = (name) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();

// The one decorative chassis asset, cropped per placement via viewBox.
function mechaSVG(cls, viewBox, align = "xMidYMid") {
  return `<svg class="mecha ${cls}" viewBox="${viewBox}" preserveAspectRatio="${align} slice" aria-hidden="true" focusable="false"><use href="mecha.svg#chassis" width="1600" height="1000" /></svg>`;
}

/* ---------- derived data ---------- */

const baseRow = (t) => state.data.confirmed.rows.find((r) => r.theme === t);
const scenarioRow = (t) => state.scenario?.scenario.find((r) => r.theme === t);
const baseline = (t) => baseRow(t)?.distinctAccounts ?? 0;
const current = (t) => (state.scenario ? scenarioRow(t)?.distinctAccounts ?? 0 : baseline(t));
const valueWhereMentioned = (t) => state.data.mentions.rows.find((r) => r.theme === t)?.value ?? 0;
const ranking = () => (state.scenario ? state.scenario.scenario : state.data.confirmed.rows);
const confirmedSources = (t) => state.data.opps.records.filter((r) => r.theme === t && r.evidenceLevel === "Confirmed");
const mentionSources = (t) => state.data.opps.records.filter((r) => r.theme === t && r.evidenceLevel === "Mention");
const recordById = (id) => state.data.opps.records.find((r) => r.id === id);
const isExcludedAccount = (accountId) => state.scenario?.excludedAccountId === accountId;
const changed = (t) => state.scenario && current(t) !== baseline(t);

function countPhrase(t) {
  if (!changed(t)) return plural(current(t), "confirmed blocker account", "confirmed blocker accounts");
  return `${current(t)} in this scenario, ${baseline(t)} baseline`;
}

/* ---------- routing ---------- */

const VIEWS = ["dashboard", "shortlist", "table", "plan"];

function viewFromHash() {
  const v = location.hash.replace("#", "");
  return VIEWS.includes(v) ? v : "dashboard";
}

function go(view) {
  if (location.hash !== `#${view}`) location.hash = view;
  else setView(view);
}

function setView(view) {
  state.view = view;
  closeDrawer({ restoreFocus: false });
  render();
  $("#main").focus({ preventScroll: true });
  window.scrollTo(0, 0);
  if (view === "plan") ensureDrafts();
}

window.addEventListener("hashchange", () => setView(viewFromHash()));

/* ---------- top-level render ---------- */

function render() {
  document.body.dataset.view = state.view;
  $$("[data-nav]").forEach((a) => {
    const active = a.dataset.nav === state.view && !a.classList.contains("brand");
    a.classList.toggle("active", active);
    if (active) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
  renderSourceLabel();
  renderScenarioBar();

  const main = $("#main");
  if (state.loadError) {
    main.innerHTML = `
      <section class="load-error">
        <h1>Couldn't read Salesforce</h1>
        <p>${esc(state.loadError)}</p>
        <p>Check that <code>sf org display --target-org h360-lab</code> works in a terminal, then try again.</p>
        <button type="button" class="btn primary" data-action="retry-load">Try again</button>
      </section>`;
    return;
  }
  if (state.view === "dashboard") renderDashboard(main);
  else if (!state.data) main.innerHTML = `<section class="loading-view"><p>Reading closed-lost evidence from Salesforce…</p></section>`;
  else if (state.view === "shortlist") renderShortlist(main);
  else if (state.view === "table") renderTable(main);
  else if (state.view === "plan") renderPlan(main);
}

function renderSourceLabel() {
  const label = $("#source-label");
  const btn = $("#source-btn");
  if (!state.data) {
    label.textContent = state.loadError ? "Salesforce unavailable" : "Reading Salesforce…";
    btn.dataset.state = state.loadError ? "error" : "loading";
    return;
  }
  const { fetchedAt, isStale } = state.data.confirmed;
  const mins = Math.max(0, Math.round((Date.now() - Date.parse(fetchedAt)) / 60000));
  const ago = mins === 0 ? "just now" : `${mins} min ago`;
  label.textContent = isStale ? `Stale: last Salesforce read ${ago}` : `Read from Salesforce ${ago}`;
  btn.dataset.state = isStale ? "stale" : "live";
}

function renderScenarioBar() {
  const bar = $("#scenario-bar");
  document.body.classList.toggle("has-scenario", Boolean(state.scenario || state.scenarioBusy));
  if (state.scenarioBusy && !state.scenario) {
    bar.hidden = false;
    bar.innerHTML = `<span>Testing the counts without ${esc(state.scenarioBusy)}…</span>`;
    return;
  }
  if (!state.scenario) {
    bar.hidden = true;
    bar.innerHTML = "";
    return;
  }
  bar.hidden = false;
  bar.innerHTML = `
    <span><strong>Scenario:</strong> ${esc(state.scenario.excludedAccountName)} excluded from confirmed counts. Dollar values stay full-cohort.</span>
    <button type="button" class="link-btn" data-action="reset-scenario">Reset scenario</button>`;
}

/* ---------- dashboard ---------- */

function heroHTML() {
  if (!state.data) {
    return `
      <div class="hero-copy">
        <h1 class="headline loading-text">Reading closed-lost evidence…</h1>
        <p class="subline">Counting confirmed blocker accounts across 100 Salesforce opportunities.</p>
      </div>`;
  }
  const rows = ranking();
  const [lead, next, third] = rows;
  const tie = third && third.distinctAccounts === next.distinctAccounts ? ` (tied with ${third.theme})` : "";
  const nextCount = changed(next.theme)
    ? `${next.distinctAccounts} in this scenario, ${baseline(next.theme)} baseline`
    : `${next.distinctAccounts}`;
  return `
    <div class="hero-copy">
      <h1 class="headline">${esc(lead.theme)} leads the cohort</h1>
      <p class="subline">${plural(lead.distinctAccounts, "confirmed blocker account", "confirmed blocker accounts")}. ${esc(next.theme)} is next with ${nextCount}${esc(tie)}.</p>
    </div>`;
}

function ctaHTML() {
  return `
    <div class="hero-cta">
      <a class="btn primary big" href="#plan">Plan discovery sprint</a>
      <a class="btn secondary" href="#shortlist">Compare Audit vs. SCIM</a>
      <p class="cta-note">The sprint chooses between the shortlist: Audit log export or SCIM provisioning. SAML SSO leads the full cohort.</p>
    </div>`;
}

function renderDashboard(main) {
  main.innerHTML = `
    <section class="dashboard">
      <div class="hero">${heroHTML()}${ctaHTML()}</div>
      <section class="map-card" aria-labelledby="map-title">
        <div class="map-head">
          <h2 id="map-title">Evidence map</h2>
          <p class="map-hint">Tower height is distinct confirmed blocker accounts. Hover or focus a feature to preview, click or press Enter to open its evidence.</p>
          ${excludedDockHTML()}
        </div>
        <div class="preview" id="preview" aria-live="polite"></div>
        <div class="map-body" id="map-body">
          ${mechaSVG("map-mecha", "40 150 1520 760", "xMidYMin")}
          ${state.data ? baysHTML() : `<p class="map-loading">Reading 100 closed-lost opportunities through the Salesforce CLI…</p>`}
          <div class="map-rail" aria-hidden="true"></div>
        </div>
      </section>
    </section>`;
  if (!state.data) return;
  updatePreview();
  layoutModules();
  if (state.assemblePending) playAssemble();
  if (state.ejectPending) {
    state.ejectPending = false;
    setTimeout(() => $$(".module.ejecting").forEach((m) => m.classList.replace("ejecting", "ejected")), 1400);
  }
}

function excludedDockHTML() {
  if (!state.scenario) return `<span class="dock-empty">One module = one confirmed blocker account</span>`;
  const src = state.data.opps.records.find((r) => r.accountId === state.scenario.excludedAccountId && r.evidenceLevel === "Confirmed");
  return `
    <div class="excluded-dock" role="group" aria-label="Excluded from this scenario">
      <span class="dock-chip"><span class="chip-module" aria-hidden="true"></span>${esc(state.scenario.excludedAccountName)} excluded</span>
      ${src ? `<button type="button" class="link-btn amber" data-action="open-record" data-id="${src.id}">Read source</button>` : ""}
      <button type="button" class="link-btn amber" data-action="reset-scenario">Reset</button>
    </div>`;
}

function baysHTML() {
  return `<div class="bays" role="list">${BAYS.map((t, i) => bayHTML(t, i)).join("")}</div>`;
}

function bayHTML(theme, bayIndex) {
  const base = baseline(theme);
  const now = current(theme);
  const lost = Math.max(0, base - now);
  const pinned = state.pinned === theme;
  const shortlisted = SHORTLIST.includes(theme);
  const modules = [];
  for (let i = 0; i < base; i++) {
    const leaving = i >= now;
    const cls = leaving ? (state.ejectPending ? "ejecting" : "ejected") : "";
    modules.push(`<span class="module ${cls}" style="--i:${i};--b:${bayIndex}"></span>`);
  }
  const countLabel = lost
    ? `<span class="tower-count amber"><s>${base}</s><span aria-hidden="true">→</span>${now}</span>`
    : `<span class="tower-count">${now}</span>`;
  const value = valueWhereMentioned(theme);
  const label = `${theme}. ${countPhrase(theme)}. ${money(value)} opportunity value where mentioned, full cohort.${pinned ? " Pinned." : ""} Open evidence.`;
  return `
    <div class="bay ${pinned ? "pinned" : ""} ${lost ? "changed" : ""}" data-theme="${esc(theme)}" role="listitem" style="--b:${bayIndex}">
      <div class="bay-stage" aria-hidden="true">
        ${countLabel}
        <div class="tower" style="--now:${now}">
          ${lost ? `<span class="ghost" style="--n:${base}"></span>` : ""}
          ${modules.join("")}
        </div>
        <span class="clamp left"></span><span class="clamp right"></span>
        <span class="plate"></span>
      </div>
      <button type="button" class="bay-hit" data-theme="${esc(theme)}" aria-pressed="${pinned}" aria-label="${esc(label)}">
        <span class="nameplate">
          ${shortlisted ? `<span class="np-tag">Shortlist</span>` : ""}
          <span class="np-name">${esc(theme)}</span>
          <span class="np-count">${changed(theme) ? `${now} of ${base} confirmed` : `${now} confirmed`}</span>
        </span>
      </button>
    </div>`;
}

function layoutModules() {
  const body = $("#map-body");
  const stage = $(".bay-stage");
  if (!body || !stage) return;
  const max = Math.max(...BAYS.map(baseline), 1);
  const available = stage.clientHeight - 44 - 20;
  const gap = 3;
  const mh = Math.max(6, Math.min(30, Math.floor(available / max) - gap));
  body.style.setProperty("--mh", `${mh}px`);
  body.style.setProperty("--gap", `${gap}px`);
}

new ResizeObserver(() => layoutModules()).observe(document.documentElement);

function updatePreview() {
  const el = $("#preview");
  if (!el || !state.data) return;
  const theme = state.preview || state.pinned;
  const isPinned = theme === state.pinned;
  el.dataset.mode = isPinned ? "pinned" : "preview";
  el.innerHTML = `
    <span class="pv-name">${esc(theme)}</span>
    <span class="pv-stat"><strong>${current(theme)}</strong> ${changed(theme) ? `confirmed blocker accounts in this scenario <em class="amber">${baseline(theme)} baseline</em>` : "confirmed blocker accounts"}</span>
    <span class="pv-stat"><strong>${money(valueWhereMentioned(theme))}</strong> opportunity value where mentioned, full cohort</span>
    <span class="pv-state">${isPinned ? "Pinned" : "Previewing. Click to pin and open evidence"}</span>`;
}

function setPinned(theme) {
  state.pinned = theme;
  $$(".bay").forEach((b) => {
    const on = b.dataset.theme === theme;
    b.classList.toggle("pinned", on);
    const btn = $(".bay-hit", b);
    btn.setAttribute("aria-pressed", String(on));
  });
  updatePreview();
}

function playAssemble({ handoff = false } = {}) {
  state.assemblePending = false;
  if (reducedMotion.matches) return;
  const body = $("#map-body");
  body.classList.add("assembling");
  if (handoff) body.classList.add("handoff");
  setTimeout(() => body.classList.remove("assembling", "handoff"), 2500);
}

/* ---------- drawer ---------- */

let drawerReturn = null;

function openDrawer(spec, returnSelector) {
  state.drawer = spec;
  if (returnSelector !== undefined) drawerReturn = returnSelector;
  renderDrawer();
  const drawer = $("#drawer");
  const scrim = $("#scrim");
  scrim.hidden = false;
  drawer.hidden = false;
  requestAnimationFrame(() => {
    drawer.classList.add("open");
    scrim.classList.add("open");
  });
  $(".drawer-close", drawer).focus();
}

function closeDrawer({ restoreFocus = true } = {}) {
  if (!state.drawer) return;
  state.drawer = null;
  const drawer = $("#drawer");
  drawer.classList.remove("open");
  $("#scrim").classList.remove("open");
  drawer.hidden = true;
  $("#scrim").hidden = true;
  if (restoreFocus && drawerReturn) {
    const target = $(drawerReturn);
    if (target) target.focus();
  }
  drawerReturn = null;
}

function renderDrawer() {
  const drawer = $("#drawer");
  if (!state.drawer) return;
  drawer.innerHTML = state.drawer.type === "feature" ? featureDrawerHTML(state.drawer.theme) : recordDrawerHTML(state.drawer.id);
}

function featureDrawerHTML(theme) {
  const sources = confirmedSources(theme);
  const mentions = mentionSources(theme);
  return `
    <div class="drawer-head">
      <p class="kind">Feature evidence, aggregated from Salesforce</p>
      <button type="button" class="drawer-close" data-action="close-drawer">Close <span aria-hidden="true">×</span></button>
    </div>
    <h2 id="drawer-title" class="drawer-title">${esc(theme)}</h2>
    <div class="drawer-stats">
      <div><strong class="${changed(theme) ? "amber" : ""}">${current(theme)}</strong><span>${changed(theme) ? `confirmed accounts in this scenario, ${baseline(theme)} baseline` : "confirmed blocker accounts"}</span></div>
      <div><strong>${money(valueWhereMentioned(theme))}</strong><span>opportunity value where mentioned, full cohort</span></div>
    </div>
    <h3 class="drawer-sub">Confirmed blocker sources <span>${plural(sources.length, "opportunity", "opportunities")}</span></h3>
    <ul class="source-list">
      ${sources.map((r) => sourceItemHTML(r)).join("")}
    </ul>
    ${
      mentions.length
        ? `<details class="mentions"><summary>${plural(mentions.length, "mention", "mentions")} not counted as blockers</summary>
            <ul class="source-list quiet">${mentions.map((r) => sourceItemHTML(r, { quiet: true })).join("")}</ul></details>`
        : ""
    }`;
}

function sourceItemHTML(r, { quiet = false } = {}) {
  const excluded = isExcludedAccount(r.accountId);
  const canTest = !quiet && !state.scenario;
  return `
    <li class="source ${excluded ? "excluded" : ""}">
      <div class="source-top">
        <span class="source-account">${esc(r.accountName)}</span>
        <span class="source-amount">${money(r.amount)}</span>
      </div>
      <p class="source-opp">${esc(oppName(r.name))}</p>
      ${r.missingNote ? `<p class="quote missing">No debrief recorded.</p>` : `<blockquote class="quote">${esc(r.note)}</blockquote>`}
      ${excluded ? `<p class="tag amber">Excluded from the scenario count</p>` : ""}
      <div class="source-actions">
        <button type="button" class="link-btn" data-action="open-record" data-id="${r.id}">Full record</button>
        ${canTest ? `<button type="button" class="link-btn amber" data-action="test-without" data-account="${r.accountId}" data-name="${esc(r.accountName)}">Test without ${esc(r.accountName)}</button>` : ""}
        ${excluded ? `<button type="button" class="link-btn amber" data-action="reset-scenario">Reset scenario</button>` : ""}
      </div>
    </li>`;
}

function recordDrawerHTML(id) {
  const r = recordById(id);
  if (!r) return `<div class="drawer-head"><button type="button" class="drawer-close" data-action="close-drawer">Close</button></div><p>Record not found in this read.</p>`;
  const excluded = isExcludedAccount(r.accountId);
  const fromFeature = state.drawer.from;
  const debrief = r.missingNote
    ? `<div class="missing-evidence">
         <p><strong>No debrief recorded in Salesforce.</strong></p>
         <p>This opportunity stays <em>Unknown</em>: it isn't counted toward any feature, and its recorded loss reason (${esc(r.recordedReason)}) is kept as-is.</p>
       </div>`
    : `<blockquote class="quote large">${esc(r.note)}</blockquote>`;
  return `
    <div class="drawer-head">
      <p class="kind">Salesforce opportunity, source record</p>
      <button type="button" class="drawer-close" data-action="close-drawer">Close <span aria-hidden="true">×</span></button>
    </div>
    ${fromFeature ? `<button type="button" class="link-btn back" data-action="open-feature" data-theme="${esc(fromFeature)}">← ${esc(fromFeature)} evidence</button>` : ""}
    <h2 id="drawer-title" class="drawer-title">${esc(r.accountName)}</h2>
    <p class="record-opp">${esc(oppName(r.name))}</p>
    ${excluded ? `<p class="tag amber">Excluded from the scenario count. The record itself is unchanged.</p>` : ""}
    <dl class="record-facts">
      <dt>Reviewed feature</dt><dd>${r.theme === "None" ? "None" : esc(r.theme)}</dd>
      <dt>Evidence</dt><dd><span class="level level-${r.evidenceLevel.toLowerCase()}">${esc(r.evidenceLevel)}</span></dd>
      <dt>Recorded loss reason</dt><dd>${esc(r.recordedReason)}</dd>
      <dt>Amount</dt><dd>${money(r.amount)}</dd>
      <dt>Closed</dt><dd>${esc(r.closeDate ?? "Unknown")}</dd>
    </dl>
    <h3 class="drawer-sub">Debrief</h3>
    ${debrief}
    ${r.sfLink ? `<p><a class="link-btn" href="${esc(r.sfLink)}" target="_blank" rel="noopener">Open in Salesforce</a></p>` : ""}`;
}

/* ---------- scenario ---------- */

async function applyScenario(accountId, accountName) {
  if (state.scenarioBusy) return;
  state.scenarioBusy = accountName;
  renderScenarioBar();
  try {
    const result = await loadScenario(accountId);
    state.scenario = result;
    state.ejectPending = !reducedMotion.matches;
    invalidateDrafts();
    const impacted = result.impactedThemes.find((t) => SHORTLIST.includes(t)) || result.impactedThemes[0];
    if (impacted) state.pinned = impacted;
    closeDrawer({ restoreFocus: false });
    state.scenarioBusy = null;
    // The animation only makes sense where the towers are visible.
    if (state.view !== "dashboard") location.hash = "dashboard";
    else render();
    setTimeout(() => {
      $(".map-card")?.scrollIntoView({ block: "nearest", behavior: reducedMotion.matches ? "auto" : "smooth" });
      $(`.bay[data-theme="${CSS.escape(state.pinned)}"] .bay-hit`)?.focus({ preventScroll: true });
    }, 60);
  } catch (err) {
    state.scenarioBusy = null;
    renderScenarioBar();
    announce(`Couldn't run the scenario: ${err.message}`);
  }
}

function resetScenario() {
  state.scenario = null;
  state.ejectPending = false;
  invalidateDrafts();
  render();
  if (state.drawer) renderDrawer();
  announce("Scenario reset. Counts are back to the full cohort.");
}

function announce(text) {
  let live = $("#announcer");
  if (!live) {
    live = document.createElement("div");
    live.id = "announcer";
    live.className = "sr-only";
    live.setAttribute("aria-live", "polite");
    document.body.appendChild(live);
  }
  live.textContent = text;
}

/* ---------- shortlist ---------- */

function renderShortlist(main) {
  const [a, s] = SHORTLIST;
  if (!state.shortlistSource) state.shortlistSource = confirmedSources(a)[0]?.id;
  const diff = valueWhereMentioned(s) - valueWhereMentioned(a);
  const more = diff >= 0 ? s : a;
  const fewer = more === s ? a : s;
  const leader = current(a) >= current(s) ? a : s;
  const other = leader === a ? s : a;
  main.innerHTML = `
    <section class="shortlist">
      <div class="hero compact">${heroHTML()}${ctaHTML()}</div>
      <div class="shortlist-grid">
        <section class="compare" aria-label="Shortlist comparison">
          <div class="compare-head">
            <span>Opportunity value where mentioned<small>Shared $0–$3M scale, full cohort</small></span>
            <span>Confirmed blocker accounts<small>One module = one distinct account</small></span>
          </div>
          ${SHORTLIST.map((t) => compareRowHTML(t)).join("")}
          <div class="dock-row">
            <span class="dock-label">Excluded from this scenario</span>
            ${
              state.scenario
                ? `<button type="button" class="dock-card" data-action="open-record" data-id="${esc(scenarioSourceId() ?? "")}">
                     <span class="initials amber">${esc(initials(state.scenario.excludedAccountName))}</span>
                     <span>${esc(state.scenario.excludedAccountName)}</span>
                     <span class="amber">${impactPhrase()}</span>
                   </button>
                   <button type="button" class="link-btn amber" data-action="reset-scenario">Reset scenario</button>`
                : `<span class="dock-empty">Pick a source on the right and test the counts without it.</span>`
            }
          </div>
          <div class="compare-foot">
            <p>${esc(SHORT_NAME[more])} appeared in ${money(Math.abs(diff))} more opportunity value than ${esc(SHORT_NAME[fewer])}. ${esc(SHORT_NAME[leader])} has more confirmed blocker accounts, ${current(leader)} to ${current(other)}${state.scenario ? " in this scenario" : ""}.</p>
            <a class="btn ivory" href="#plan">Review discovery plan</a>
          </div>
        </section>
        <div class="source-col">
          <aside class="source-panel" aria-label="Selected Salesforce debrief">${shortlistSourceHTML()}</aside>
        </div>
      </div>
      ${slotBarHTML()}
    </section>`;
}

function scenarioSourceId() {
  return state.data.opps.records.find((r) => r.accountId === state.scenario?.excludedAccountId && r.evidenceLevel === "Confirmed")?.id;
}

function impactPhrase() {
  const hits = SHORTLIST.filter((t) => changed(t)).map((t) => `${SHORT_NAME[t]} −${baseline(t) - current(t)}`);
  return hits.length ? hits.join(", ") : "No shortlist change";
}

function compareRowHTML(t) {
  const sources = confirmedSources(t);
  const pct = Math.min(100, (valueWhereMentioned(t) / VALUE_SCALE_MAX) * 100);
  return `
    <div class="compare-row">
      <div class="value-col">
        <h3>${esc(t)}</h3>
        <p class="big-money">${money(valueWhereMentioned(t))}</p>
        <div class="value-bar" role="img" aria-label="${money(valueWhereMentioned(t))} on a $0 to $3 million scale"><span style="width:${pct}%"></span></div>
        <div class="value-scale" aria-hidden="true"><span>$0</span><span>$1M</span><span>$2M</span><span>$3M</span></div>
      </div>
      <div class="accounts-col">
        <p class="big-count ${changed(t) ? "amber" : ""}">${changed(t) ? `<s>${baseline(t)}</s> → ${current(t)}` : current(t)} <small>${changed(t) ? "accounts in this scenario" : "accounts"}</small></p>
        <div class="account-cards">
          ${sources
            .map((r) => {
              const ex = isExcludedAccount(r.accountId);
              const sel = state.shortlistSource === r.id;
              return `<button type="button" class="account-card ${ex ? "excluded" : ""} ${sel ? "selected" : ""}" data-action="select-source" data-id="${r.id}" aria-pressed="${sel}">
                <span class="initials">${esc(initials(r.accountName))}</span>
                <span class="ac-name">${esc(r.accountName)}</span>
                <span class="ac-sub">${ex ? "Excluded in scenario" : "Read debrief"}</span>
              </button>`;
            })
            .join("")}
        </div>
      </div>
    </div>`;
}

function shortlistSourceHTML() {
  const r = recordById(state.shortlistSource);
  if (!r) return `<p class="dock-empty">Select an account to read its Salesforce debrief.</p>`;
  const excluded = isExcludedAccount(r.accountId);
  return `
    <p class="kind">Salesforce debrief, source record</p>
    <h3 class="panel-title">${esc(r.accountName)}</h3>
    ${excluded ? `<p class="tag amber">Excluded from the scenario count</p>` : ""}
    <div class="panel-meta"><span>${esc(oppName(r.name))}</span><strong>${money(r.amount)}</strong></div>
    <blockquote class="quote large">${esc(r.note)}</blockquote>
    <div class="panel-actions">
      ${
        state.scenario
          ? excluded
            ? `<button type="button" class="btn amber-outline" data-action="reset-scenario">Reset scenario</button>`
            : `<p class="hint">One account can be excluded at a time. Reset the current scenario to test this one.</p>`
          : `<button type="button" class="btn primary" data-action="test-without" data-account="${r.accountId}" data-name="${esc(r.accountName)}">Test without ${esc(r.accountName)}</button>`
      }
      <button type="button" class="link-btn" data-action="open-record" data-id="${r.id}">Full record</button>
    </div>`;
}

function slotBarHTML() {
  const slot = state.plan.slot;
  return `
    <section class="slot-bar ${slot ? "filled" : ""}" id="slot-bar" aria-label="Discovery sprint">
      <span class="slot-label">Discovery sprint</span>
      ${
        slot
          ? `<span class="slot-dock"><span class="chip-module verified" aria-hidden="true"></span><strong>${esc(slot.feature)}</strong></span>
             <span class="verified-badge">Verified in Salesforce</span>
             <span class="slot-id">Discovery_Plan__c ${esc(slot.id)}</span>`
          : `<span class="slot-dock empty"><span class="slot-socket" aria-hidden="true"></span><strong>1 slot open</strong></span>
             <span class="slot-note">Evidence chooses where to learn next, not the roadmap answer.</span>`
      }
      ${state.view !== "plan" ? `<a class="btn ivory" href="#plan">${slot ? "Review saved plan" : "Review discovery plan"}</a>` : ""}
    </section>`;
}

/* ---------- evidence table ---------- */

function renderTable(main) {
  const t = state.table;
  main.innerHTML = `
    <section class="table-view">
      <div class="hero compact">${heroHTML()}${ctaHTML()}</div>
      <div class="table-card">
        <div class="table-toolbar">
          <div class="segmented" role="tablist" aria-label="Table level">
            <button type="button" role="tab" aria-selected="${t.tab === "features"}" data-action="table-tab" data-tab="features">Features</button>
            <button type="button" role="tab" aria-selected="${t.tab === "sources"}" data-action="table-tab" data-tab="sources">Source opportunities</button>
          </div>
          <p class="table-explain">${t.tab === "features" ? "Each row aggregates opportunities by reviewed feature." : "Each row is one Salesforce opportunity. Open it to read the debrief."}</p>
          <div class="table-filters" id="table-filters">${tableFiltersHTML()}</div>
        </div>
        <div class="table-wrap" id="table-wrap">${t.tab === "features" ? featureTableHTML() : sourceTableHTML()}</div>
      </div>
    </section>`;
}

function tableFiltersHTML() {
  const t = state.table;
  if (t.tab === "features") {
    return `
      <label class="field"><span class="sr-only">Search features</span><input type="search" placeholder="Search features" data-filter="query" value="${esc(t.query)}" /></label>
      <label class="check"><input type="checkbox" data-filter="shortlistOnly" ${t.shortlistOnly ? "checked" : ""} /> Shortlist only</label>`;
  }
  return `
    <label class="field"><span class="sr-only">Search accounts or opportunities</span><input type="search" placeholder="Search accounts" data-filter="query" value="${esc(t.query)}" /></label>
    <label class="field"><span class="sr-only">Feature</span>
      <select data-filter="theme">
        <option value="all">All features</option>
        ${BAYS.map((b) => `<option value="${esc(b)}" ${t.theme === b ? "selected" : ""}>${esc(b)}</option>`).join("")}
        <option value="None" ${t.theme === "None" ? "selected" : ""}>No feature recorded</option>
      </select></label>
    <label class="field"><span class="sr-only">Evidence level</span>
      <select data-filter="level">
        ${["all", "Confirmed", "Mention", "Unknown"].map((l) => `<option value="${l}" ${t.level === l ? "selected" : ""}>${l === "all" ? "All evidence" : l}</option>`).join("")}
      </select></label>`;
}

function featureTableHTML() {
  const t = state.table;
  const q = t.query.trim().toLowerCase();
  const rows = ranking()
    .map((r) => r.theme)
    .filter((th) => (!q || th.toLowerCase().includes(q)) && (!t.shortlistOnly || SHORTLIST.includes(th)));
  if (!rows.length) return `<p class="empty">No features match “${esc(t.query)}”.</p>`;
  return `
    <table class="data-table">
      <caption class="sr-only">Features ranked by confirmed blocker accounts</caption>
      <thead><tr>
        <th scope="col">Feature</th>
        <th scope="col" class="num">Opportunity value where mentioned<small>full cohort</small></th>
        <th scope="col" class="num">Confirmed accounts<small>baseline</small></th>
        ${state.scenario ? `<th scope="col" class="num amber">Confirmed accounts<small>scenario</small></th>` : ""}
        <th scope="col" class="num">Confirmed opportunities</th>
        <th scope="col"><span class="sr-only">Actions</span></th>
      </tr></thead>
      <tbody>
        ${rows
          .map((th) => {
            const pinned = th === state.pinned;
            const opps = (state.scenario ? scenarioRow(th) : baseRow(th))?.distinctOpportunities ?? 0;
            return `<tr class="${pinned ? "pinned" : ""}">
              <th scope="row">${esc(th)}${SHORTLIST.includes(th) ? `<span class="np-tag">shortlist</span>` : ""}</th>
              <td class="num">${money(valueWhereMentioned(th))}</td>
              <td class="num">${baseline(th)}</td>
              ${state.scenario ? `<td class="num ${changed(th) ? "amber strong" : ""}">${current(th)}</td>` : ""}
              <td class="num">${opps}</td>
              <td class="actions">
                <button type="button" class="link-btn" data-action="open-feature" data-theme="${esc(th)}">Evidence</button>
                <button type="button" class="link-btn" data-action="show-on-dashboard" data-theme="${esc(th)}">Show on dashboard</button>
              </td>
            </tr>`;
          })
          .join("")}
      </tbody>
    </table>`;
}

function sourceTableHTML() {
  const t = state.table;
  const q = t.query.trim().toLowerCase();
  const rows = state.data.opps.records.filter(
    (r) =>
      (!q || r.accountName.toLowerCase().includes(q) || r.name.toLowerCase().includes(q)) &&
      (t.theme === "all" || r.theme === t.theme) &&
      (t.level === "all" || r.evidenceLevel === t.level)
  );
  if (!rows.length) return `<p class="empty">No opportunities match these filters.</p>`;
  return `
    <p class="table-count">${plural(rows.length, "opportunity", "opportunities")}</p>
    <table class="data-table">
      <caption class="sr-only">Closed-lost source opportunities</caption>
      <thead><tr>
        <th scope="col">Account</th>
        <th scope="col">Opportunity</th>
        <th scope="col">Reviewed feature</th>
        <th scope="col">Evidence</th>
        <th scope="col" class="num">Amount</th>
        <th scope="col">Debrief</th>
      </tr></thead>
      <tbody>
        ${rows
          .map(
            (r) => `<tr class="${isExcludedAccount(r.accountId) ? "excluded-row" : ""}">
              <th scope="row"><button type="button" class="row-link" data-action="open-record" data-id="${r.id}">${esc(r.accountName)}</button>${isExcludedAccount(r.accountId) ? `<span class="np-tag amber">excluded</span>` : ""}</th>
              <td>${esc(oppName(r.name))}</td>
              <td>${r.theme === "None" ? `<span class="muted">None</span>` : esc(r.theme)}</td>
              <td><span class="level level-${r.evidenceLevel.toLowerCase()}">${esc(r.evidenceLevel)}</span></td>
              <td class="num">${money(r.amount)}</td>
              <td>${r.missingNote ? `<span class="missing-tag">Missing</span>` : "Recorded"}</td>
            </tr>`
          )
          .join("")}
      </tbody>
    </table>`;
}

/* ---------- discovery plan workspace ---------- */

function draftKey() {
  return state.scenario?.excludedAccountId ?? "baseline";
}

function invalidateDrafts() {
  state.plan.drafts = {};
  state.plan.draftKey = null;
  if (state.view === "plan") ensureDrafts();
}

async function ensureDrafts() {
  if (!state.data) return;
  const key = draftKey();
  if (state.plan.draftKey === key && SHORTLIST.every((t) => state.plan.drafts[t])) return;
  state.plan.draftKey = key;
  state.plan.draftError = null;
  try {
    const results = await Promise.all(SHORTLIST.map((t) => loadDraft(t, state.scenario?.excludedAccountId)));
    if (state.plan.draftKey !== key) return;
    SHORTLIST.forEach((t, i) => {
      const draft = results[i].draft;
      state.plan.drafts[t] = draft;
      const f = (state.plan.fields[t] ||= {});
      if (!f.questionEdited) f.question = draft.researchQuestion;
      if (!f.criterionEdited) f.criterion = draft.decisionCriterion;
    });
  } catch (err) {
    state.plan.draftError = err.message;
  }
  if (state.view === "plan") renderPlan($("#main"));
}

function citedSources(feature) {
  const draft = state.plan.drafts[feature];
  if (!draft) return [];
  const omitted = state.plan.omitted[feature] || new Set();
  return draft.sources.filter((s) => !omitted.has(s.opportunityId));
}

function scopeText() {
  return state.scenario ? `Confirmed blockers; scenario excluding ${state.scenario.excludedAccountName}` : "Confirmed blockers; full cohort";
}

function buildPayload() {
  const feature = state.plan.feature;
  const f = state.plan.fields[feature] || {};
  return {
    name: `${feature} discovery sprint`,
    feature,
    scope: scopeText(),
    researchQuestion: (f.question || "").trim(),
    decisionCriterion: (f.criterion || "").trim(),
    sourceOpportunityIds: citedSources(feature).map((s) => s.opportunityId),
    scenarioSnapshot: {
      mode: "confirmed-blockers",
      excludedAccount: state.scenario ? { id: state.scenario.excludedAccountId, name: state.scenario.excludedAccountName } : null,
      shortlist: Object.fromEntries(
        SHORTLIST.map((t) => [t, { baselineAccounts: baseline(t), scenarioAccounts: current(t), valueWhereMentioned: valueWhereMentioned(t) }])
      ),
      cohortFetchedAt: state.data.confirmed.fetchedAt
    }
  };
}

// The request id is derived from exactly the reviewed fields, so a retry of
// the same approval is idempotent server-side while any edit is a new plan.
async function requestIdFor(payload) {
  const { scenarioSnapshot, ...reviewed } = payload;
  const material = JSON.stringify({ ...reviewed, excluded: scenarioSnapshot.excludedAccount?.id ?? null });
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(material));
  return "re-" + [...new Uint8Array(digest)].slice(0, 16).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function planReady(payload) {
  return payload.researchQuestion.length > 0 && payload.decisionCriterion.length > 0 && payload.sourceOpportunityIds.length > 0;
}

function renderPlan(main) {
  const p = state.plan;
  const feature = p.feature;
  const draft = p.drafts[feature];
  const f = p.fields[feature] || {};
  const lead = ranking()[0];
  main.innerHTML = `
    <section class="plan">
      <header class="plan-head">
        <a class="link-btn back" href="#dashboard">← Back to dashboard</a>
        <div>
          <p class="plan-kicker">1 discovery slot</p>
          <h1 class="headline">Plan discovery sprint</h1>
        </div>
        <p class="plan-context">Choosing between the current two-feature shortlist, Audit log export and SCIM provisioning. ${esc(lead.theme)} leads the full cohort with ${lead.distinctAccounts} confirmed accounts.</p>
      </header>

      <section class="plan-step" aria-labelledby="step1">
        <h2 id="step1" class="step-title"><span>1</span>Choose a feature</h2>
        <div class="choice-cards" role="radiogroup" aria-label="Feature to investigate">
          ${SHORTLIST.map((t) => choiceCardHTML(t)).join("")}
        </div>
      </section>

      <section class="plan-step" aria-labelledby="step2">
        <h2 id="step2" class="step-title"><span>2</span>Define what to learn</h2>
        ${
          p.draftError
            ? `<p class="error-text">Couldn't load the suggested question: ${esc(p.draftError)}. You can still write your own.</p>`
            : ""
        }
        <div class="learn-grid">
          <label class="generated-field">
            <span class="field-head">Research question
              <span class="provenance">${draft ? `Suggested by a deterministic template from the fetched Salesforce records. No AI model was called.${state.scenario ? " The template wording uses baseline counts." : ""}` : "Loading suggestion…"}</span>
              ${f.questionEdited ? `<span class="edited">Edited by you</span>` : ""}
            </span>
            <textarea data-field="question" rows="3">${esc(f.question ?? "")}</textarea>
            ${f.questionEdited && draft ? `<button type="button" class="link-btn" data-action="restore-field" data-field="question">Restore suggestion</button>` : ""}
          </label>
          <label class="generated-field">
            <span class="field-head">What would change our decision?
              <span class="provenance">Saved with the plan as its decision criterion.</span>
              ${f.criterionEdited ? `<span class="edited">Edited by you</span>` : ""}
            </span>
            <textarea data-field="criterion" rows="3">${esc(f.criterion ?? "")}</textarea>
            ${f.criterionEdited && draft ? `<button type="button" class="link-btn" data-action="restore-field" data-field="criterion">Restore suggestion</button>` : ""}
          </label>
        </div>
        ${draft ? `<p class="rationale"><span>Template rationale</span> ${esc(draft.rationale)}</p>` : ""}
      </section>

      <section class="plan-step" aria-labelledby="step3">
        <h2 id="step3" class="step-title"><span>3</span>Review the evidence</h2>
        <p class="evidence-count">${esc(feature)}: <strong class="${changed(feature) ? "amber" : ""}">${current(feature)} ${state.scenario ? "scenario" : "confirmed"}</strong> · ${baseline(feature)} baseline accounts. Cited sources are saved with the plan.</p>
        <ul class="cite-list">
          ${draft ? draft.sources.map((s) => citeHTML(feature, s)).join("") : `<li class="dock-empty">Loading Salesforce sources…</li>`}
        </ul>
      </section>

      <footer class="plan-foot" id="plan-foot">${planFootHTML()}</footer>
      ${slotBarHTML()}
    </section>`;
}

function choiceCardHTML(t) {
  const selected = state.plan.feature === t;
  const pips = Array.from({ length: baseline(t) }, (_, i) => `<span class="pip ${i >= current(t) ? "out" : ""}"></span>`).join("");
  const other = SHORTLIST.find((x) => x !== t);
  const note =
    current(t) > current(other)
      ? `More confirmed blocker accounts in this shortlist${state.scenario ? " scenario" : ""}.`
      : current(t) === current(other)
        ? "Tied on confirmed accounts."
        : valueWhereMentioned(t) > valueWhereMentioned(other)
          ? `Appeared in ${money(valueWhereMentioned(t) - valueWhereMentioned(other))} more opportunity value.`
          : "Fewer confirmed accounts and less opportunity value.";
  return `
    <button type="button" role="radio" aria-checked="${selected}" class="choice ${selected ? "selected" : ""}" data-action="choose-feature" data-theme="${esc(t)}">
      <span class="choice-top"><span class="choice-name">${esc(t)}</span><span class="choice-count ${changed(t) ? "amber" : ""}">${current(t)}</span></span>
      <span class="choice-sub">${changed(t) ? `confirmed accounts in this scenario · <span class="baseline-label">${baseline(t)} baseline</span>` : "confirmed accounts"}</span>
      <span class="choice-value">${money(valueWhereMentioned(t))} opportunity value where mentioned, full cohort</span>
      <span class="pips" aria-hidden="true">${pips}</span>
      <span class="choice-note">${esc(note)}</span>
    </button>`;
}

function citeHTML(feature, s) {
  const omitted = state.plan.omitted[feature]?.has(s.opportunityId);
  const r = recordById(s.opportunityId);
  return `
    <li class="cite ${s.excludedFromScenario ? "excluded" : ""}">
      <label class="check">
        <input type="checkbox" data-action="toggle-cite" data-id="${s.opportunityId}" ${omitted ? "" : "checked"} />
        <span class="sr-only">Cite ${esc(s.accountName)}</span>
      </label>
      <div>
        <p class="cite-src">Salesforce source · ${esc(s.accountName)}${r ? ` · ${esc(oppName(r.name))} · ${money(r.amount)}` : ""}</p>
        <blockquote class="quote">${esc(s.excerpt)}</blockquote>
        ${s.excludedFromScenario ? `<p class="tag amber">Excluded from the scenario count. Still citable as evidence.</p>` : ""}
      </div>
      <button type="button" class="link-btn" data-action="open-record" data-id="${s.opportunityId}">Full record</button>
    </li>`;
}

function planFootHTML() {
  const save = state.plan.save;
  const payload = state.data ? buildPayload() : null;
  const ready = payload && planReady(payload);
  let status = "";
  if (save.status === "pending") {
    status = `<p class="save-status pending" role="status"><span class="spinner" aria-hidden="true"></span>Saving to Salesforce, then reading the record back by ID…</p>`;
  } else if (save.status === "verified") {
    status = `<div class="save-status verified" role="status">
        <span class="verified-badge">Verified in Salesforce</span>
        <span>Discovery_Plan__c ${esc(save.result.plan.id)}. Read back: feature, question, criterion, scope and ${plural(save.result.plan.sourceOpportunityIds.length, "source", "sources")} match what you approved.${save.result.wasExisting ? " This exact plan was already saved, so the existing record was returned and no duplicate was created." : ""}</span>
      </div>`;
  } else if (save.status === "unverified") {
    status = `<div class="save-status unverified" role="alert">
        <strong>Saved, not verified.</strong> The read-back of ${esc(save.result.plan.id)} differed on: ${esc(save.result.mismatches.join(", "))}. Check the record in Salesforce before relying on it.
      </div>`;
  } else if (save.status === "failed") {
    status = `<div class="save-status failed" role="alert">
        <strong>Not saved.</strong> ${esc(save.error)} Retrying sends the same request ID, so it can't create a duplicate.
      </div>`;
  } else if (save.status === "stale") {
    status = `<p class="save-status muted" role="status">Edited since the last save. The saved record keeps the earlier version until you save again.</p>`;
  } else if (!ready && payload) {
    status = `<p class="save-status muted">Add a research question, a decision criterion, and at least one cited source to save.</p>`;
  }
  const label = save.status === "pending" ? "Saving…" : save.status === "failed" ? "Retry save" : save.status === "verified" ? "Saved" : "Save discovery plan";
  return `
    <div class="foot-selected"><span>Selected feature</span><strong>${esc(state.plan.feature)}</strong></div>
    <div class="foot-status">${status}</div>
    <button type="button" class="btn primary big" data-action="save-plan" ${!ready || save.status === "pending" || save.status === "verified" ? "disabled" : ""}>${label}</button>`;
}

function refreshPlanFoot() {
  const foot = $("#plan-foot");
  if (foot) foot.innerHTML = planFootHTML();
}

function markEdited() {
  const s = state.plan.save;
  if (s.status === "verified" || s.status === "unverified") state.plan.save = { status: "stale" };
  else if (s.status === "failed") state.plan.save = { status: "idle" };
}

async function savePlan() {
  const payload = buildPayload();
  if (!planReady(payload)) return;
  payload.requestId = await requestIdFor(payload);
  state.plan.save = { status: "pending", requestId: payload.requestId };
  refreshPlanFoot();
  try {
    const result = await approvePlan(payload);
    if (result.status === "verified") {
      state.plan.save = { status: "verified", result, requestId: payload.requestId };
      const fromEl = $(".choice.selected .pips");
      state.plan.slot = { feature: payload.feature, id: result.plan.id };
      renderPlan($("#main"));
      dockAnimation(fromEl);
      announce(`Verified in Salesforce. ${payload.feature} is in the discovery slot.`);
    } else {
      state.plan.save = { status: "unverified", result, requestId: payload.requestId };
      refreshPlanFoot();
    }
  } catch (err) {
    state.plan.save = { status: "failed", error: err.message.endsWith(".") ? err.message : `${err.message}.`, requestId: payload.requestId };
    refreshPlanFoot();
  }
}

function dockAnimation(fromEl) {
  const to = $(".slot-dock");
  if (!to || reducedMotion.matches) return;
  const fromRect = fromEl?.getBoundingClientRect() ?? to.getBoundingClientRect();
  const toRect = to.getBoundingClientRect();
  const ghost = document.createElement("span");
  ghost.className = "module flying";
  Object.assign(ghost.style, { left: `${fromRect.left}px`, top: `${fromRect.top}px` });
  document.body.appendChild(ghost);
  const dx = toRect.left - fromRect.left;
  const dy = toRect.top + toRect.height / 2 - 9 - fromRect.top;
  ghost
    .animate(
      [
        { transform: "translate(0,0) scale(1)", opacity: 0.9 },
        { transform: `translate(${dx * 0.6}px, ${dy * 0.5 - 40}px) scale(1.1)`, opacity: 1, offset: 0.6 },
        { transform: `translate(${dx}px, ${dy}px) scale(0.8)`, opacity: 1 }
      ],
      { duration: 900, easing: "cubic-bezier(.2,.7,.2,1)" }
    )
    .finished.then(() => {
      ghost.remove();
      to.classList.add("locked");
    });
}

/* ---------- events ---------- */

document.addEventListener("click", (e) => {
  const nav = e.target.closest("[data-nav]");
  if (nav) {
    e.preventDefault();
    go(nav.dataset.nav);
    return;
  }
  const bay = e.target.closest(".bay-hit");
  if (bay) {
    const theme = bay.dataset.theme;
    setPinned(theme);
    openDrawer({ type: "feature", theme }, `.bay[data-theme="${CSS.escape(theme)}"] .bay-hit`);
    return;
  }
  const el = e.target.closest("[data-action]");
  if (!el) {
    if (e.target.id === "scrim") closeDrawer();
    return;
  }
  const a = el.dataset.action;
  if (a === "close-drawer") closeDrawer();
  else if (a === "open-record") {
    const from = state.drawer?.type === "feature" ? state.drawer.theme : null;
    const returnSel = state.drawer ? undefined : selectorFor(el);
    openDrawer({ type: "record", id: el.dataset.id, from }, returnSel);
  } else if (a === "open-feature") {
    const returnSel = state.drawer ? undefined : selectorFor(el);
    openDrawer({ type: "feature", theme: el.dataset.theme }, returnSel);
  } else if (a === "test-without") applyScenario(el.dataset.account, el.dataset.name);
  else if (a === "reset-scenario") resetScenario();
  else if (a === "retry-load") boot();
  else if (a === "select-source") {
    state.shortlistSource = el.dataset.id;
    renderShortlist($("#main"));
    $(`[data-action="select-source"][data-id="${el.dataset.id}"]`)?.focus();
  } else if (a === "table-tab") {
    state.table.tab = el.dataset.tab;
    state.table.query = "";
    renderTable($("#main"));
    $(`[data-action="table-tab"][data-tab="${el.dataset.tab}"]`)?.focus();
  } else if (a === "show-on-dashboard") {
    state.pinned = el.dataset.theme;
    go("dashboard");
    requestAnimationFrame(() => $(`.bay[data-theme="${CSS.escape(state.pinned)}"] .bay-hit`)?.focus());
  } else if (a === "choose-feature") {
    state.plan.feature = el.dataset.theme;
    markEdited();
    renderPlan($("#main"));
    $(`.choice[data-theme="${CSS.escape(el.dataset.theme)}"]`)?.focus();
  } else if (a === "restore-field") {
    const f = state.plan.fields[state.plan.feature];
    const draft = state.plan.drafts[state.plan.feature];
    if (el.dataset.field === "question") {
      f.question = draft.researchQuestion;
      f.questionEdited = false;
    } else {
      f.criterion = draft.decisionCriterion;
      f.criterionEdited = false;
    }
    markEdited();
    renderPlan($("#main"));
  } else if (a === "toggle-cite") {
    const set = (state.plan.omitted[state.plan.feature] ||= new Set());
    if (el.checked) set.delete(el.dataset.id);
    else set.add(el.dataset.id);
    markEdited();
    refreshPlanFoot();
  } else if (a === "save-plan") savePlan();
});

function selectorFor(el) {
  if (el.dataset.id) return `[data-action="${el.dataset.action}"][data-id="${CSS.escape(el.dataset.id)}"]`;
  if (el.dataset.theme) return `[data-action="${el.dataset.action}"][data-theme="${CSS.escape(el.dataset.theme)}"]`;
  return null;
}

document.addEventListener("input", (e) => {
  const field = e.target.dataset.field;
  if (field) {
    const f = (state.plan.fields[state.plan.feature] ||= {});
    f[field] = e.target.value;
    f[`${field}Edited`] = true;
    markEdited();
    refreshPlanFoot();
    return;
  }
  const filter = e.target.dataset.filter;
  if (filter) {
    state.table[filter] = e.target.type === "checkbox" ? e.target.checked : e.target.value;
    $("#table-wrap").innerHTML = state.table.tab === "features" ? featureTableHTML() : sourceTableHTML();
  }
});

// Preview follows hover and keyboard focus; the pinned feature stays pinned.
document.addEventListener("pointerover", (e) => {
  const bay = e.target.closest?.(".bay-hit");
  if (bay && state.preview !== bay.dataset.theme) {
    state.preview = bay.dataset.theme;
    $$(".bay").forEach((b) => b.classList.toggle("previewing", b.dataset.theme === state.preview));
    updatePreview();
  }
});
document.addEventListener("pointerout", (e) => {
  const bay = e.target.closest?.(".bay-hit");
  if (bay && !bay.contains(e.relatedTarget)) clearPreview();
});
document.addEventListener("focusin", (e) => {
  const bay = e.target.closest?.(".bay-hit");
  if (bay) {
    state.preview = bay.dataset.theme;
    $$(".bay").forEach((b) => b.classList.toggle("previewing", b.dataset.theme === state.preview));
    updatePreview();
  }
});
document.addEventListener("focusout", (e) => {
  if (e.target.closest?.(".bay-hit")) clearPreview();
});

function clearPreview() {
  state.preview = null;
  $$(".bay.previewing").forEach((b) => b.classList.remove("previewing"));
  updatePreview();
}

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (state.drawer) {
      e.preventDefault();
      closeDrawer();
    } else if (!$("#source-pop").hidden) toggleSourcePop(false);
    return;
  }
  if (e.key === "Tab" && state.drawer) trapFocus(e);
  const bay = e.target.closest?.(".bay-hit");
  if (bay && (e.key === "ArrowRight" || e.key === "ArrowLeft")) {
    const all = $$(".bay-hit");
    const i = all.indexOf(bay) + (e.key === "ArrowRight" ? 1 : -1);
    all[(i + all.length) % all.length].focus();
    e.preventDefault();
  }
});

function trapFocus(e) {
  const items = $$('#drawer button, #drawer a[href], #drawer summary, #drawer [tabindex]:not([tabindex="-1"])').filter((n) => n.offsetParent !== null);
  if (!items.length) return;
  const first = items[0];
  const last = items[items.length - 1];
  if (e.shiftKey && document.activeElement === first) {
    last.focus();
    e.preventDefault();
  } else if (!e.shiftKey && document.activeElement === last) {
    first.focus();
    e.preventDefault();
  }
}

function toggleSourcePop(open) {
  const pop = $("#source-pop");
  pop.hidden = !open;
  $("#source-btn").setAttribute("aria-expanded", String(open));
}
$("#source-btn").addEventListener("click", () => toggleSourcePop($("#source-pop").hidden));
document.addEventListener("click", (e) => {
  if (!e.target.closest("#source-pop") && !e.target.closest("#source-btn")) toggleSourcePop(false);
});

/* ---------- launch ---------- */

let launchTimers = [];

function playLaunch() {
  const launch = $("#launch");
  launchTimers.forEach(clearTimeout);
  launchTimers = [];
  launch.hidden = false;
  launch.className = "launch";
  void launch.offsetWidth;
  if (reducedMotion.matches) {
    launch.classList.add("static", "locked");
    $("#launch-skip").focus();
    launchTimers.push(setTimeout(endLaunch, 1200));
    return;
  }
  // 0-1.2s chassis + brackets, 1.2-3.6s readable hold, 3.6-5.6s towers
  // assemble on the live dashboard, ~6.0s watermark settles to its faint
  // resting state. The overlay stops taking input at 3.6s.
  launch.classList.add("playing");
  $("#launch-skip").focus();
  launchTimers.push(setTimeout(() => launch.classList.add("locked"), 1200));
  launchTimers.push(
    setTimeout(() => {
      launch.classList.add("leaving");
      state.assemblePending = true;
      if (state.view === "dashboard" && state.data) playAssemble({ handoff: true });
    }, 3600)
  );
  launchTimers.push(setTimeout(endLaunch, 4400));
}

function endLaunch() {
  launchTimers.forEach(clearTimeout);
  launchTimers = [];
  const launch = $("#launch");
  launch.hidden = true;
  launch.className = "launch";
  $("#main").focus({ preventScroll: true });
}

$("#launch-skip").addEventListener("click", () => {
  state.assemblePending = false;
  endLaunch();
});
$("#replay-btn").addEventListener("click", () => {
  if (state.view !== "dashboard") go("dashboard");
  playLaunch();
});

/* ---------- boot ---------- */

async function boot() {
  state.loadError = null;
  render();
  try {
    state.data = await loadCohort();
  } catch (err) {
    state.loadError = err.message;
  }
  render();
}

setInterval(renderSourceLabel, 30_000);
state.view = viewFromHash();
playLaunch();
boot();
