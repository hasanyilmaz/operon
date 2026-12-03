import { checkInfoBarAndOpenCompact, assertCompactWeek, compactControls, assertTaskActivity, installTaskActivity } from './test-support/mini-calendar-task-activity.mjs';
import { assertMiniCalendarGeometry, moveThroughMiniCalendarGap } from './test-support/mini-calendar-geometry.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { build } from 'esbuild';
const root = path.resolve(import.meta.dirname, '..');
const require = createRequire(import.meta.url);
const { chromium, webkit } = require(process.env.OPERON_TEST_PLAYWRIGHT || 'playwright');
const bundle = await build({
 stdin: { contents: "export { MiniCalendarView } from './src/ui/calendar/mini-calendar-view'; export { cleanupTaskContextualHoverMenus } from './src/ui/contextual-hover-menu'; export { SidebarTaskRows } from './src/ui/sidebar-task-rows'; export { DEFAULT_SETTINGS } from './src/types/settings'; export { renderOperonDayPicker } from './src/ui/field-pickers/day-picker';", resolveDir: root },
 bundle: true, write: false, format: 'iife', globalName: 'Subject', platform: 'browser', logLevel: 'silent',
 plugins: [{ name: 'obsidian-host', setup(builder) {
  builder.onResolve({ filter: /^obsidian$/ }, () => ({ path: 'host', namespace: 'host' }));
  builder.onLoad({ filter: /.*/, namespace: 'host' }, () => ({ contents: `
   export * from ${JSON.stringify(path.join(root, 'scripts/test-support/obsidian.ts'))};
   export class ItemView {
    constructor(leaf) { this.app = leaf.app; this.leaf = leaf; this.contentEl = leaf.contentEl; this.containerEl = leaf.containerEl; }
   }
  `, resolveDir: root }));
 } }],
});
async function installHost(page) { await page.evaluate(() => {
   Element.prototype.createEl = function(tag, options = {}) {
    const el = this.ownerDocument.createElement(tag);
    if (typeof options === 'string') el.className = options;
    else { if (options.cls) el.className = options.cls; if (options.text) el.textContent = options.text;
     for (const [key, value] of Object.entries(options.attr ?? {})) el.setAttribute(key, value); }
    this.appendChild(el); return el;
   };
   Element.prototype.createDiv = function(options) { return this.createEl('div', options); };
   Element.prototype.createSpan = function(options) { return this.createEl('span', options); };
   Element.prototype.addClass = function(...names) { this.classList.add(...names); };
   Element.prototype.removeClass = function(...names) { this.classList.remove(...names); };
   Element.prototype.toggleClass = function(name, value) { this.classList.toggle(name, value); };
   Element.prototype.setCssStyles = function(styles) { Object.assign(this.style, styles); };
   Element.prototype.setCssProps = function(styles) { for (const [key, value] of Object.entries(styles)) this.style.setProperty(key, value); };
   Element.prototype.setText = function(text) { this.textContent = text; };
   Element.prototype.empty = function() { this.replaceChildren(); };
   Element.prototype.onWindowMigrated = function(callback) { this.migrate = callback; return () => { this.migrate = null; }; };
   document.win = window;
   window.createEl = (tag, options) => document.body.createEl(tag, options);
   window.createSpan = options => document.body.createSpan(options);
  });
}
const engine = process.env.OPERON_TEST_ENGINE || 'chromium';
const browser = await ({ chromium, webkit })[engine].launch({ headless: true });
const css = readFileSync(path.join(root, 'styles.css'), 'utf8');
let scenarios = 0;
async function settle(page) { await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))); }
async function state(page) {
 return page.evaluate(() => {
  const scroll = document.querySelector('.operon-mini-calendar-scroll'), rect = scroll.getBoundingClientRect();
  const rows = [...scroll.querySelectorAll('.operon-mini-calendar-week')];
  const centers = rows.map(row => ({ date: row.dataset.weekStart, rect: row.getBoundingClientRect() }));
  const center = centers.find(row => row.rect.top <= rect.top + rect.height / 2 && row.rect.bottom > rect.top + rect.height / 2);
  const today = document.querySelector('[data-date-key="2027-01-13"]')?.closest('.operon-mini-calendar-week')?.getBoundingClientRect();
  return { center: center?.date, fraction: center ? (rect.top + rect.height / 2 - center.rect.top) / center.rect.height : null,
   top: scroll.scrollTop, height: rect.height, pitch: rows[0].getBoundingClientRect().height, count: rows.length,
   days: [...scroll.querySelectorAll('[data-date-key]')].map(button => button.dataset.dateKey),
   selected: view.anchorDate, reference: view.navigationDate, opened: opened.length,
   todayOffset: today ? today.top + today.height / 2 - rect.top - rect.height / 2 : null,
   overflow: document.getElementById('panel').scrollWidth - document.getElementById('panel').clientWidth,
   tabOutside: rows.filter(row => { const r = row.getBoundingClientRect(); return r.bottom <= rect.top || r.top >= rect.bottom; }).some(row => [...row.querySelectorAll('button')].some(button => button.tabIndex === 0)) };
 });
}
try {
 for (const touch of [false, true]) for (const width of [240, 320, 420]) for (const height of [240, 480, 720]) {
  const context = await browser.newContext({ viewport: { width: 900, height: 900 }, hasTouch: touch, timezoneId: 'Europe/Berlin' });
  const page = await context.newPage(), errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(4000);
  console.log(`${engine} ${width}x${height} touch=${touch}`);
  await page.setContent(`<style>*{box-sizing:border-box}body{margin:0;--font-ui-small:13px;--background-modifier-border:#555;--text-normal:#eee;--text-muted:#aaa;--text-faint:#777;--interactive-accent:#40a0ff;--text-accent:#40a0ff;--background-primary:#222;--background-secondary:#333;--layer-menu:65;font:13px sans-serif}button{font:inherit;padding:4px 10px;min-height:28px}#panel{width:${width}px;height:${height}px}#outside{position:absolute;left:600px;top:20px}</style><style>${css}</style><div id="panel" class="view-content"></div><button id="outside">Outside</button>`);
  await installHost(page); await page.addScriptTag({ content: bundle.outputFiles[0].text });
  const activityDates = {monday:'2027-01-11',today:'2027-01-13',friday:'2027-01-15'};
  await page.evaluate(installTaskActivity,activityDates);
  await page.evaluate(async () => {
   window.settings = { ...Subject.DEFAULT_SETTINGS, language: 'en', dateDisplayFormat: 'YYYY-MM-DD', calendarWeekStart: 'monday', calendarSidebarShowWeekNumbers: true, weeklyNoteFormat: 'GGGG-[W]WW' };
   const root = document.getElementById('panel'); window.app = { locale: 'en-US' }; window.opened = []; window.now = new Date(2027, 0, 13, 12);
   });
  await page.evaluate(compactControls);
  await page.evaluate(async () => {
   const root = document.getElementById("panel");
   window.view = new Subject.MiniCalendarView({ app, contentEl: root, containerEl: root }, () => settings, () => now, async request => { opened.push(request); }, undefined, undefined, window.taskSource, window.controls);
   await view.onOpen();
  });
  await checkInfoBarAndOpenCompact(page);
  if (!touch && width === 320 && height === 480) {
   // Advance the injected clock while the real sidebar timer is pending. No edit,
   // pointer move or focus event should be needed to repaint the same day.
   await page.locator('[data-date-key="'+activityDates.today+'"]').hover();
   await page.evaluate(date => {
    now = new Date(date+'T11:59:59.950');
    taskSource.move('timed', {dateScheduled:date, datetimeStart:date+'T12:00', datetimeEnd:date+'T13:00'});
    now = new Date(date+'T12:00:00.001');
   },activityDates.today);
   const foot = page.locator('.operon-mini-task-footer');
   await foot.locator('b.is-late').waitFor();
   assert.equal(await foot.locator('b.is-today').innerText(),'2');
   assert.equal(await foot.locator('b.is-late').innerText(),'1');
   assert.equal(await foot.locator('b.is-overdue').count(),0);
   assert.equal(await page.locator('[data-date-key="'+activityDates.today+'"] .operon-mini-task-dots .is-overdue').count(),1);
   assert.equal(await page.locator('.operon-mini-compact-list [data-title="timed"]').count(),1);
   await page.locator('[data-week-date]').first().hover();
   assert.deepEqual(await foot.locator('.operon-mini-task-label').allTextContents(), ['Finished','Overdue','Late','Today','Planned']);
   assert.equal(await foot.locator('.operon-mini-task-metric[title]').getAttribute('title'),'Open tasks whose scheduled start time has passed today.');
   const colors = await foot.locator('b.is-overdue, b.is-late, .operon-mini-task-bar > :is(.is-overdue, .is-late)').evaluateAll(nodes => nodes.map(node => getComputedStyle(node).color));
   assert.equal(colors.length,4);
   assert.equal(new Set(colors).size,1);
   assert.equal(await page.locator('[data-week-date] .operon-mini-task-dots > span').count(),3);
   await page.evaluate(()=>taskSource.move('timed',null));
   await page.locator('[data-week-date]').first().hover();
  }
  await assertCompactWeek(page,activityDates,touch);
  await settle(page);
  await assertMiniCalendarGeometry(page, true);
  if (!touch && width === 320 && height === 480) {
   await assertTaskActivity(page,activityDates);
   const toggle = page.locator('.operon-mini-compact-toggle');
   await toggle.click();
   await page.evaluate(() => view.navigate('2026-12-30'));
   await page.locator('[data-date-key="2027-01-01"]').hover();
   const year = page.locator('.operon-calendar-year-button');
   await year.click();
   assert.equal(await year.evaluate(el => el.firstChild.textContent), '2027');
   const picker = page.locator('.operon-calendar-month-picker');
   assert.equal(await picker.locator('.operon-calendar-month-picker-years [aria-pressed="true"]').innerText(), '2027');
   assert.equal(await picker.locator('.operon-calendar-month-picker-months [aria-pressed="true"]').getAttribute('data-month-label'), 'January');
   await picker.locator('[data-month-label="February"]').click();
   assert.equal(await page.evaluate(() => view.navigationDate), '2027-02-01');
   await toggle.click();
   await page.evaluate(date => view.navigate(date), activityDates.today);
   await settle(page);
  }
  if (!touch && width === 320 && height === 480) {
   const theme = await page.addStyleTag({ content: 'button:not(.clickable-icon){box-shadow:0 2px 3px #aaa,0 1px 2px #bbb}' });
   for (const selector of ['.operon-calendar-sidebar-month-day', '.operon-calendar-sidebar-month-weeknum']) {
    assert.equal(await page.locator('.operon-mini-calendar-week ' + selector).first().evaluate(el => getComputedStyle(el).boxShadow), 'none');
   }
   await theme.evaluate(el => el.remove());
  }

  if (width === 320 && height === 480) {
   // Only today's actual week, or the hovered week, uses normal day colors.
   const assertTone = (date, expectedColor) => page.locator(`[data-date-key="${date}"]`).evaluate((button, expected) => {
    const actual = getComputedStyle(button.firstElementChild).color;
    const week = getComputedStyle(document.querySelector('[data-week-date]')).color;
    const probe = document.createElement('span');
    probe.style.color = expected;
    button.append(probe);
    const expectedTone = getComputedStyle(probe).color;
    probe.remove();
    return { actual, expectedTone, week };
   }, expectedColor).then(({ actual, expectedTone, week }) => {
    assert.equal(actual, expectedTone, date);
    assert.equal(week, 'rgb(119, 119, 119)', `week color near ${date}`);
   });
   const faint = '#777', normal = '#eee', accent = '#40a0ff';
   const muted = color => `color-mix(in srgb, ${faint} 75%, ${color})`;
   const weekend = `color-mix(in srgb, ${normal} 82%, ${accent})`;
   await assertTone('2026-12-30', muted(normal));
   await page.locator('#outside').hover();
   await assertTone('2027-01-04', muted(normal));
   await assertTone('2027-01-09', muted(weekend));
   await assertTone('2027-01-12', normal);
   await assertTone('2027-01-16', weekend);
   if (!touch) {
    const today = page.locator('[data-date-key="2027-01-13"]');
    const colors = el => {
     const style = getComputedStyle(el);
     return { border: style.borderTopColor, background: style.backgroundColor };
    };
    const todayAtRest = await today.evaluate(colors);
    const hoveredWeekNumber = page.locator('[data-week-date="2026-12-28"]');
    await hoveredWeekNumber.hover();
    const idleCell = { border: 'rgba(0, 0, 0, 0)', background: 'rgba(0, 0, 0, 0)' };
    assert.deepEqual(await today.evaluate(colors), idleCell, 'week hover clears the today accent');
    await assertTone('2026-12-30', normal);
    await assertTone('2027-01-02', weekend);
    await assertTone('2027-01-12', muted(normal));
    assert.equal((await hoveredWeekNumber.evaluate(colors)).border, 'rgb(64, 160, 255)');
    const hoveredDayBorders = await hoveredWeekNumber.evaluate(button =>
     Array.from(button.parentElement.querySelectorAll('[data-date-key]'), day => getComputedStyle(day).borderTopColor));
    assert.deepEqual(hoveredDayBorders, Array(7).fill(idleCell.border));
    const hoveredDay = page.locator('[data-date-key="2027-01-04"]');
    await hoveredDay.hover();
    assert.equal((await hoveredDay.evaluate(colors)).border, 'rgb(64, 160, 255)');
    assert.deepEqual(await today.evaluate(colors), idleCell, 'day hover clears the today accent');
    await assertTone('2026-12-30', muted(normal));
    await assertTone('2027-01-09', weekend);
    await page.locator('#outside').hover();
    assert.deepEqual(await today.evaluate(colors), todayAtRest, 'leaving the grid restores the today accent');
    await page.keyboard.press('Tab');
    const focused = page.locator('[data-date-key="2027-01-12"]');
    await focused.focus();
    assert.ok(await focused.evaluate(el => el.matches(':focus-visible')));
    assert.equal((await focused.evaluate(colors)).border, 'rgb(64, 160, 255)');
    await focused.blur();
    await today.focus();
    assert.ok(await today.evaluate(el => el.matches(':focus-visible')));
    assert.equal(await today.evaluate(el => getComputedStyle(el).outlineStyle), 'solid');
    await page.locator('[data-week-date="2026-12-28"]').hover();
    assert.deepEqual(await today.evaluate(colors), idleCell);
    assert.equal(await today.evaluate(el => getComputedStyle(el).outlineStyle), 'solid');
    await page.locator('#outside').hover();
    await today.blur();
    assert.equal(await today.evaluate(el => getComputedStyle(el).outlineStyle), 'none');
    await assertTone('2027-01-12', normal);
    await assertTone('2027-01-09', muted(weekend));
   }
   await assertTone('2027-02-01', accent);

   if (!touch) {
    await page.evaluate(() => view.navigate('2026-01-02')); await settle(page);
    const header = page.locator('.operon-calendar-date-button');
    const year = page.locator('.operon-calendar-year-button');
    await page.locator('[data-week-date="2025-12-29"]').hover();
    assert.equal(await header.evaluate(el => el.firstChild.textContent), 'Week 1');
    assert.equal(await year.evaluate(el => el.firstChild.textContent), '2026');
    const yearName = await year.evaluate(el => document.getElementById(el.getAttribute('aria-labelledby')).textContent);
    assert.match(yearName, /Week 1, 2026$/);
    await page.locator('#outside').hover();
    assert.equal(await header.evaluate(el => el.firstChild.textContent), 'January 2');
   }

   await page.evaluate(() => view.navigate('2027-07-13')); await settle(page);
   await assertTone('2027-07-13', muted(normal));
   await assertTone('2027-07-17', muted(weekend));
   await assertTone('2027-07-20', muted(normal));
   await assertTone('2027-07-24', muted(weekend));
   await assertTone('2027-07-01', accent);
   const assertDisplayedDay = async (date, hovered = false) => {
    const displayed = page.locator('.operon-mini-calendar-week .is-displayed-day');
    assert.equal(await displayed.count(), 1);
    assert.equal(await displayed.getAttribute('data-date-key'), date);
    const sizesMatch = await page.locator('.operon-mini-day-number').evaluateAll(labels => labels.every(label => {
     const cell = label.parentElement;
     const scale = cell.classList.contains('is-displayed-day') ? 1.15 : 1;
     return Math.abs(parseFloat(getComputedStyle(label).fontSize) - parseFloat(getComputedStyle(cell).fontSize) * scale) < 0.01;
    }));
    assert.ok(sizesMatch, date);
    const expectedBorder = hovered ? 'rgb(64, 160, 255)' : 'rgba(0, 0, 0, 0)';
    assert.equal(await displayed.evaluate(el => getComputedStyle(el).borderTopColor), expectedBorder);
   };
   await assertDisplayedDay('2027-07-13');
   if (!touch) {
    const header = page.locator('.operon-calendar-date-button');
    const original = await header.textContent();
    await page.locator('[data-date-key="2027-07-20"]').hover();
    assert.match(await header.textContent(), /20/);
    await assertDisplayedDay('2027-07-20', true);
    assert.equal(await page.locator('[data-date-key="2027-07-13"]').evaluate(el => getComputedStyle(el).borderTopColor), 'rgba(0, 0, 0, 0)');
    await assertTone('2027-07-20', normal);
    await assertTone('2027-07-13', muted(normal));
    await page.locator('[data-date-key="2027-07-21"]').hover();
    assert.match(await header.textContent(), /21/);
    await assertDisplayedDay('2027-07-21', true);
    assert.equal((await state(page)).selected, '2027-07-13');
    const earlierWeek = page.locator('[data-week-date="2027-07-19"]');
    const hoveredWeek = page.locator('[data-week-date="2027-07-26"]');
    await earlierWeek.hover();
    assert.equal(await header.evaluate(el => el.firstChild.textContent), 'Week 29');
    await moveThroughMiniCalendarGap(page, earlierWeek, hoveredWeek, true);
    assert.equal(await header.evaluate(el => el.firstChild.textContent), 'Week 29');
    assert.equal(await page.locator('.operon-mini-task-scope').innerText(), 'Week 29');
    assert.equal(await earlierWeek.evaluate(el => getComputedStyle(el).borderTopColor), 'rgb(64, 160, 255)');
    await assertTone('2027-07-20', normal);
    await assertTone('2027-07-27', muted(normal));
    await hoveredWeek.hover();
    assert.equal(await hoveredWeek.evaluate(el => getComputedStyle(el).borderTopColor), 'rgb(64, 160, 255)');
    assert.equal(await page.locator('.operon-mini-calendar-week .is-displayed-day').count(), 0);
    assert.equal(await header.evaluate(el => el.firstChild.textContent), 'Week 30');
    assert.equal(await page.getByRole('button', {name: 'Week 30', exact: true}).count(), 1);
    await assertTone('2027-07-27', normal);
    await assertTone('2027-07-20', muted(normal));
    assert.equal((await state(page)).selected, '2027-07-13');
    await page.locator('[data-date-key="2027-07-27"]').hover();
    await assertDisplayedDay('2027-07-27', true);
    assert.match(await header.innerText(), /27/);
    await hoveredWeek.hover();
    assert.equal(await header.evaluate(el => el.firstChild.textContent), 'Week 30');
    await header.hover();
    assert.equal(await header.textContent(), original);
    await assertDisplayedDay('2027-07-13');
    await assertTone('2027-07-13', muted(normal));
    await assertTone('2027-07-20', muted(normal));
   }
   const weekHeight = (await state(page)).pitch;
   await page.locator('.operon-mini-calendar-scroll').evaluate((el, delta) => { el.scrollTop += delta; }, weekHeight);
   await settle(page);
   const scrolled = await state(page);
   assert.equal(scrolled.center, '2027-07-19');
   assert.equal(scrolled.reference, '2027-07-20');
   await assertDisplayedDay(scrolled.reference);
   assert.equal(scrolled.selected, '2027-07-13');
   await assertTone('2027-07-13', muted(normal));
   await assertTone('2027-07-17', muted(weekend));
   await assertTone('2027-07-20', muted(normal));
   await assertTone('2027-07-24', muted(weekend));

   await page.evaluate(() => view.navigate('2027-08-01')); await settle(page);
   await assertTone('2027-07-27', muted(normal));
   await assertTone('2027-08-01', accent);
   await assertTone('2027-08-02', muted(normal));

   await page.evaluate(() => view.navigate('2028-01-12')); await settle(page);
   await assertTone('2028-01-04', muted(normal));
   await assertTone('2028-01-12', muted(normal));

   await page.evaluate(() => { view.navigate('2027-02-02'); view.selectDate('2027-01-13'); }); await settle(page);
   await assertTone('2027-02-09', muted(normal));
   const before = await state(page);
   await page.evaluate(() => { window.toneCell = document.querySelector('[data-date-key="2027-02-09"]'); now = new Date(2027, 1, 1, 12); view.render(); }); await settle(page);
   await assertTone('2027-02-09', muted(normal));
   await assertTone('2027-02-02', normal);
   assert.equal(await page.evaluate(() => toneCell === document.querySelector('[data-date-key="2027-02-09"]')), true);
   assert.equal((await state(page)).top, before.top);
   assert.equal((await state(page)).selected, '2027-01-13');
   await page.evaluate(() => { now = new Date(2027, 0, 13, 12); view.navigate('2027-01-13'); }); await settle(page);
   assert.equal((await state(page)).opened, 0);
  }
  let current = await state(page);
  assert.equal(current.center, '2027-01-11'); assert.ok(Math.abs(current.todayOffset) < 1, JSON.stringify(current));
  assert.equal(current.selected, '2027-01-13'); assert.equal(current.reference, '2027-01-13');
  assert.ok(current.overflow <= 1); assert.equal(current.tabOutside, false);
  if (touch) assert.ok(await page.locator('[data-date-key="2027-01-13"]').evaluate(el => el.getBoundingClientRect().height >= 44));
  if (!touch && width === 320 && height === 480) {
   await page.addStyleTag({ content: '.workspace-tab-header-container { height: 40px; }' });
   const header = await page.evaluateHandle(() => {
    document.body.classList.add('operon-tweak-compact-sidebar-tab-icons');
    const dock = document.body.createDiv('mod-sidedock');
    const tabs = dock.createDiv('workspace-tabs');
    Object.assign(tabs.style, { display: 'flex', flexDirection: 'column', height: '530px' });
    const bar = tabs.createDiv('workspace-tab-header-container');
    Object.assign(bar.style, { flexShrink: '0', width: '320px' });
    bar.createDiv('workspace-tab-header-container-inner').createDiv('workspace-tab-header').textContent = 'Mini Calendar';
    const panel = document.getElementById('panel');
    tabs.append(panel); panel.style.flex = '1 1 0';
    return bar;
   });
   await settle(page);
   const writes = await page.evaluateHandle(() => {
    const result = { count: 0 };
    const observer = new MutationObserver(records => { result.count += records.length; });
    observer.observe(document.querySelector('.operon-calendar-sidebar-month-nav'), { subtree: true, childList: true });
    result.stop = () => observer.disconnect();
    return result;
   });
   const collapsedHeight = await header.evaluate(el => el.clientHeight);
   await header.asElement().hover(); await page.waitForTimeout(180);
   assert.ok(await header.evaluate(el => el.clientHeight) > collapsedHeight, 'compact tab header expands');
   await page.mouse.move(750, 600); await page.waitForTimeout(180);
   assert.equal(await header.evaluate(el => el.clientHeight), collapsedHeight);
   await page.evaluate(async () => {
    const tabs = document.querySelector('.workspace-tabs');
    for (let h = 530; h <= 570; h += 2) {
     tabs.style.height = h + 'px';
     await new Promise(resolve => requestAnimationFrame(resolve));
    }
   });
   await settle(page);
   assert.equal(await writes.evaluate(result => { result.stop(); return result.count; }), 0, 'resizing must not rebuild the date header');
   const resized = await state(page);
   assert.equal(resized.center, current.center);
   assert.equal(resized.tabOutside, false);
   await page.evaluate(() => {
    const panel = document.getElementById('panel');
    document.body.prepend(panel); panel.style.removeProperty('flex');
    document.querySelector('.mod-sidedock').remove();
    document.body.classList.remove('operon-tweak-compact-sidebar-tab-icons');
   });
   await settle(page);
  }
  const scroll = page.locator('.operon-mini-calendar-scroll');
  await scroll.hover(); await page.mouse.wheel(0, current.pitch * 4 + 9); await page.waitForTimeout(250);
  current = await state(page);
  assert.notEqual(current.center, '2027-01-11'); assert.equal(current.selected, '2027-01-13'); assert.equal(current.opened, 0);
  const reference = current.reference, position = {center:current.center,fraction:current.fraction};
  assert.equal(new Date(reference+'T12:00:00').getDay(), 3);
  await page.evaluate(h => { document.getElementById('panel').style.height = `${h}px`; }, height + 83); await settle(page);
  current = await state(page); assert.equal(current.center, position.center); assert.ok(Math.abs(current.fraction-position.fraction)<0.03);
  await page.evaluate(() => { document.getElementById('panel').style.display = 'none'; }); await settle(page);
  await page.evaluate(() => { document.getElementById('panel').style.display = ''; }); await settle(page);
  assert.equal((await state(page)).center, position.center);
  // Navigate far enough to cross the bounded native runway in both directions.
  for (const direction of [1, -1]) for (let step=0;step<3;step++) {
   await scroll.evaluate((el, delta) => { el.scrollTop += delta; }, direction * 16000); await page.waitForTimeout(190);
   const next = await state(page);
   assert.equal(new Set(next.days).size, next.days.length);
   for (let i=1;i<next.days.length;i++) assert.equal((Date.parse(next.days[i])-Date.parse(next.days[i-1]))/86400000,1);
   assert.ok(next.count <= Math.ceil(next.height/next.pitch)*3+4, JSON.stringify(next));
   assert.equal(next.selected, '2027-01-13'); assert.equal(next.opened,0);
  }
  await page.locator('.operon-calendar-date-button').click(); await settle(page);
  current = await state(page); assert.ok(Math.abs(current.todayOffset)<1); assert.equal(current.opened,0);
  const y = current.top;
  await page.locator('[data-date-key="2027-01-14"]').focus(); await page.keyboard.press('Enter'); await settle(page);
  current = await state(page); assert.equal(current.selected,'2027-01-14'); assert.equal(current.opened,1); assert.equal(current.top,y);
  for (const key of ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown']) await page.keyboard.press(key);
  assert.equal((await state(page)).top,y);
  await page.keyboard.press('Space'); assert.equal(await page.evaluate(()=>opened.length),2);
  await page.evaluate(() => { now = new Date(2027,0,15,12); view.render(); }); await settle(page);
  assert.equal((await state(page)).top,y); assert.equal((await state(page)).selected,'2027-01-14');
  assert.ok(await page.locator('[data-date-key="2027-01-15"]').evaluate(el=>el.classList.contains('is-today')));
  // A year picker uses the current header; scrolling closes it and invalidates pending openings.
  await page.locator('.operon-calendar-year-button').click(); await page.locator('.operon-calendar-month-picker').waitFor();
  await scroll.evaluate(el => { el.scrollTop += 90; }); await settle(page);
  assert.equal(await page.locator('.operon-calendar-month-picker').count(),0);
  assert.equal(await page.evaluate(()=>opened.at(-1).isCurrent()),false);
  const modeReference=(await state(page)).reference;
  await page.evaluate(()=>{settings.miniCalendarViewMode='month';view.render();});
  assert.equal(await page.locator('[data-date-key]').count(),42);
  await page.evaluate(()=>{settings.miniCalendarViewMode='continuous';view.render();}); await settle(page);
  assert.equal((await state(page)).reference,modeReference);
  // Labeling and week-start preference do not change note identity.
  await page.evaluate(()=>{view.navigate('2027-02-01');}); await settle(page);
  assert.equal(await page.locator('[data-date-key="2027-02-01"] .operon-mini-month-label').textContent(),'Feb');
  assert.equal(await page.locator('[data-date-key="2027-02-01"] .operon-mini-day-number').count(),0);
  await page.locator('[data-date-key="2027-02-01"] .operon-mini-month-label').click();
  assert.equal(await page.evaluate(()=>opened.at(-1).dateKey),'2027-02-01');
  assert.equal(await page.evaluate(()=>opened.at(-1).kind),'daily');
  assert.equal(await page.locator('.is-outside-month').count(),0);
  await page.evaluate(()=>{settings.calendarWeekStart='sunday';view.render();}); await settle(page);
  const febWeek = page.locator('[data-week-date="2027-02-01"]'); await febWeek.focus(); await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(()=>opened.at(-1).dateKey),'2027-02-01');
  assert.equal(await page.evaluate(()=>opened.at(-1).kind),'weekly');
  if (!touch && width === 320 && height === 480) {
   await page.evaluate(() => {
    settings.calendarWeekStart = 'saturday';
    view.render();
    view.navigate('2027-01-03');
    for (const date of ['2027-01-01', '2027-01-02', '2027-01-08', '2027-01-09']) taskSource.move('sat-fixture-' + date, { dateDue: date });
   });
   await settle(page);
   const row = page.locator('.operon-mini-calendar-week[data-week-start="2027-01-02"]');
   const week = row.locator('[data-week-date="2027-01-04"]');
   const weekdays = page.locator('.operon-calendar-sidebar-month-weekday');
   const footer = page.locator('.operon-mini-task-footer');
   const expected = ['2027-01-02','2027-01-03','2027-01-04','2027-01-05','2027-01-06','2027-01-07','2027-01-08'];
   assert.deepEqual(await weekdays.allTextContents(), ['Sat','Sun','Mon','Tue','Wed','Thu','Fri']);
   assert.deepEqual(await row.locator('[data-date-key]').evaluateAll(nodes => nodes.map(node => node.dataset.dateKey)), expected);
   await week.hover();
   assert.equal(await row.evaluate(el => el.classList.contains('is-highlighted-week')), true);
   assert.equal(await page.locator('.operon-calendar-date-button').evaluate(el => el.firstChild.textContent), 'Week 1');
   assert.equal(await footer.locator('.operon-mini-task-scope').innerText(), 'Week 1');
   assert.equal(await footer.locator('b.is-overdue').innerText(), '2');
   await week.click();
   assert.deepEqual(await page.evaluate(() => [opened.at(-1).kind, opened.at(-1).dateKey]), ['weekly', '2027-01-04']);
   await page.evaluate(() => { settings.miniCalendarCompact = true; view.render(); });
   assert.deepEqual(await page.locator('#panel [data-date-key]').evaluateAll(nodes => nodes.map(node => node.dataset.dateKey)), expected);
   await page.locator('.operon-calendar-sidebar-month-nav-button').last().click();
   assert.equal(await page.locator('#panel [data-date-key]').first().getAttribute('data-date-key'), '2027-01-09');
   await page.evaluate(() => {
    settings.miniCalendarCompact = false;
    settings.miniCalendarViewMode = 'month';
    view.render();
    view.navigate('2027-01-03');
   });
   assert.equal(await page.locator('#panel [data-date-key]').first().getAttribute('data-date-key'), '2026-12-26');
   assert.equal(await page.locator('[data-week-date="2026-12-28"]').evaluate(el => el.firstChild.textContent), '53');
   await page.evaluate(() => {
    for (const date of ['2027-01-01', '2027-01-02', '2027-01-08', '2027-01-09']) taskSource.move('sat-fixture-' + date, null);
    settings.miniCalendarViewMode = 'continuous';
    settings.calendarWeekStart = 'sunday';
    view.render();
    const host = document.body.createDiv();
    window.saturdayPicker = host;
    Subject.renderOperonDayPicker(host, {
     value: '2027-01-04', weekStart: 'saturday', showWeekNumbers: true, locale: 'en', weeklyNoteFormat: 'gggg-[W]ww',
     clearLabel: 'Clear', todayLabel: 'Today', previousYearLabel: 'Previous year', nextYearLabel: 'Next year',
     previousMonthLabel: 'Previous month', nextMonthLabel: 'Next month', onSelect() {},
    });
   });
   assert.deepEqual(await page.evaluate(() => [...saturdayPicker.querySelectorAll('.operon-day-picker-weekday')].map(el => el.textContent)), ['Sat','Sun','Mon','Tue','Wed','Thu','Fri']);
   assert.deepEqual(await page.evaluate(() => [...saturdayPicker.querySelectorAll('.operon-day-picker-weeknum')].slice(0, 2).map(el => el.textContent)), ['1', '2']);
   await page.evaluate(() => saturdayPicker.remove());
  }
  await page.evaluate(()=>{settings.calendarSidebarShowWeekNumbers=false;view.render();}); await settle(page);
  assert.equal(await page.locator('[data-week-date]').count(),0);
  // Full supported year range, leap years and DST dates remain valid and centered.
  for(const date of ['0001-01-01','0099-12-31','2024-02-29','2027-03-28','2027-10-31','9999-12-31']) {
   await page.evaluate(date=>view.navigate(date),date);await settle(page);
   assert.equal((await state(page)).selected,date);assert.equal((await state(page)).reference,date);
   assert.equal(await page.locator(`[data-date-key="${date}"]`).count(),1);
  }
  if (!touch && width === 320 && height === 480) {
   const header = page.locator('.operon-calendar-date-button');
   await page.locator('#outside').hover();
   const idle = await header.evaluate(el => el.firstChild.textContent);
   const lastDay = page.locator('[data-date-key="9999-12-31"]');
   const beforeLastDay = page.locator('[data-date-key="9999-12-30"]');
   const disabled = lastDay.locator('..').locator('button:disabled').first();
   await beforeLastDay.hover();
   assert.notEqual(await header.evaluate(el => el.firstChild.textContent), idle);
   await disabled.hover();
   assert.equal(await header.evaluate(el => el.firstChild.textContent), idle);
   assert.equal(await disabled.evaluate(el => getComputedStyle(el).borderTopColor), 'rgba(0, 0, 0, 0)');
   assert.equal(await beforeLastDay.evaluate(el => getComputedStyle(el).borderTopColor), 'rgba(0, 0, 0, 0)');
  }
  await page.evaluate(()=>view.navigate('2027-01-13')); await settle(page);
  // Gesture cancellation is exercised independently of browser synthesis of compatibility clicks.
  await page.evaluate(()=>{
   const button=document.querySelector('[data-date-key="2027-01-13"]');window.beforeGesture=opened.length;
   const send=(type,x,id=1)=>button.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerId:id,pointerType:'touch',clientX:x,clientY:150}));
   send('pointerdown',10);send('pointermove',30);send('pointerup',30);
   button.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,detail:1}));
   send('pointerdown',10);send('pointercancel',10);button.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,detail:1}));
   send('pointerdown',10);send('pointerdown',10,2);send('pointerup',10);send('pointerup',10,2);button.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,detail:1}));
  });
  assert.equal(await page.evaluate(()=>opened.length),await page.evaluate(()=>beforeGesture));
  if(touch) {
   await page.waitForTimeout(200); await page.locator('[data-date-key="2027-01-13"]').tap();
   assert.equal(await page.evaluate(()=>opened.length),await page.evaluate(()=>beforeGesture+1));
  }
  if (engine === 'chromium' && touch && width === 320 && height === 480) {
   await page.evaluate(()=>view.navigate('2027-01-13')); await settle(page); await page.waitForTimeout(200);
   const before = await page.evaluate(()=>opened.length);
   const box = await scroll.boundingBox(); const x=box.x+box.width/2, y=box.y+box.height*0.7;
   const cdp = await context.newCDPSession(page);
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
   for(let step=1;step<=8;step++) {
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y-step*15}]});
    await page.waitForTimeout(16);
   }
   await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   await page.waitForTimeout(25);
   // A touch that arrests momentum must not activate the cell underneath it.
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y:y-60}]});
   await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   await page.waitForTimeout(200);
   assert.notEqual((await state(page)).center,'2027-01-11');
   assert.equal(await page.evaluate(()=>opened.length),before);
   await cdp.detach();
  }
  if (!touch && width === 320 && height === 480) {
   await page.evaluate(()=>view.navigate('2027-01-13')); await settle(page);
   // Native Tab advances into visible rows; retained controls survive week-window reconciliation.
   await page.locator('[data-date-key="2027-01-13"]').focus();
   await page.keyboard.press('Tab'); assert.equal(await page.evaluate(()=>document.activeElement.dataset.dateKey),'2027-01-14');
   await page.keyboard.press('Shift+Tab'); assert.equal(await page.evaluate(()=>document.activeElement.dataset.dateKey),'2027-01-13');
   await scroll.evaluate(el=>{el.scrollTop+=5;}); await settle(page);
   assert.equal(await page.evaluate(()=>document.activeElement.dataset.dateKey),'2027-01-13');
   await scroll.evaluate(el=>{el.scrollTop+=4000;}); await settle(page);
   assert.ok(await page.evaluate(()=>document.activeElement.classList.contains('operon-mini-calendar-scroll')));
   // Adoption models a pop-out window: the same view binds to its new owner window.
   const before = await state(page);
   await page.evaluate(()=>{
    window.previousScroller=view.scroller;
    const frame=document.createElement('iframe');frame.id='migration';frame.style.cssText='width:500px;height:850px';document.body.appendChild(frame);
    for(const style of document.querySelectorAll('style')) frame.contentDocument.head.appendChild(style.cloneNode(true));
   });
   const frame=page.frames().find(candidate=>candidate!==page.mainFrame());await installHost(frame);
   await page.evaluate(()=>{
    const child=document.getElementById('migration').contentWindow, root=document.getElementById('panel');
    Object.assign(child,{view,opened,settings,app});child.document.body.appendChild(child.document.adoptNode(root));root.migrate();
   });await settle(frame);
   const after=await state(frame);assert.equal(after.center,before.center);assert.ok(Math.abs(after.fraction-before.fraction)<0.03);
   assert.ok(await page.evaluate(()=>previousScroller.disposed));
   assert.ok(await frame.evaluate(()=>view.timerWindow===window));
   await frame.evaluate(()=>view.onClose());assert.ok(await frame.evaluate(()=>view.scroller===null && view.input===null));
  }
  assert.deepEqual(errors,[]);
  await page.evaluate(()=>view.onClose());
  assert.equal(await page.locator('.operon-calendar-month-picker').count(),0);
  await context.close(); scenarios++;
 }
 console.log(JSON.stringify({status:'passed',engine,scenarios}));
} finally { await browser.close(); }
