import assert from 'node:assert/strict';
import { assertDotPositions, assertMiniCalendarIdleCells, moveThroughMiniCalendarGap } from './mini-calendar-geometry.mjs';

// Runs inside the isolated browser page. One task belongs to both Dock categories.
export function installTaskActivity({ monday, today, friday }) {
 const tasks = new Map();
 const put = (id, dates, checkbox = 'open') => tasks.set(id, {operonId:id, checkbox, description:id, primary:{format:'inline'}, fieldValues:dates});
 put('both', {dateScheduled:monday, dateDue:today});
 put('today', {dateDue:today, dateStarted:today});
 put('planned', {dateScheduled:friday});
 put('done', {dateScheduled:monday,dateCompleted:today}, 'done');
 put('future-due-only', {dateDue:friday});
 const listeners = new Set();
 window.taskSource = {
  scans: 0,
  getAllTasks() { this.scans++; return [...tasks.values()]; },
  getTask: id => tasks.get(id),
  subscribeIndexReconciliation(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  move(id, dates) {
   if (dates) put(id, dates); else tasks.delete(id);
   for (const fn of listeners) fn({kind:'incremental', affectedOperonIds:[id]});
  },
 };
}

export async function assertTaskActivity(page, {monday, today, friday}) {
 const root = page.locator('#panel');
 const foot = root.locator('.operon-mini-task-footer');
 const week = root.locator('[data-week-date="' + monday + '"]');
 const day = date => root.locator('[data-date-key="' + date + '"]');
 const numbers = () => foot.locator('b').allTextContents();
 const initialWeek = 'Week ' + await week.evaluate(el=>el.firstChild.textContent.trim());
 const originalScans = await page.evaluate(() => taskSource.scans);
 await page.locator('#outside').hover();
 assert.equal(await foot.locator('.operon-mini-task-summary').count(),1);
 assert.equal(await foot.locator('.operon-mini-task-bar > .is-today').count(),1);
 assert.equal(await foot.locator('.operon-mini-task-scope').innerText(),initialWeek);
 assert.deepEqual(await numbers(),['1','1','2','1']);
 assert.equal(await foot.locator('.operon-mini-task-metric').first().innerText().then(s=>s.replace(/\s+/g,'')),'Finished1');
 assert.equal(await foot.locator('.operon-mini-task-metric').filter({has:page.locator('b.is-today')}).locator('.operon-mini-task-label').innerText(),'Today');
 const finishedColors = () => foot.locator('.is-finished').evaluateAll(nodes => nodes.map(node => getComputedStyle(node).color));
 await page.evaluate(() => {
  settings.pipelines = [
   {name:'First', statuses:[{isFinished:true, color:'#901223'}]},
   {name:'Second', statuses:[{isFinished:false, color:'#009900'},{isFinished:true, color:'#123456'}]},
  ];
  settings.defaultPipelineName = 'Second';
  view.render();
 });
 assert.deepEqual(await finishedColors(), ['rgb(18, 52, 86)', 'rgb(18, 52, 86)']);
 await page.evaluate(() => { settings.defaultPipelineName = 'First'; view.render(); });
 assert.deepEqual(await finishedColors(), ['rgb(144, 18, 35)', 'rgb(144, 18, 35)']);
 assert.equal(await day(today).locator('.operon-mini-task-dots > span').count(),1);
 assert.equal(await week.locator('.operon-mini-task-dots > span').count(),3);
 const header = root.locator('.operon-calendar-date-button');
 const headerLabel = () => header.evaluate(el => el.firstChild.textContent);
 const idleHeader = await headerLabel();
 const largeText = await page.addStyleTag({content:'#panel { --font-ui-smaller: 20px; }'});
 const idleHeight = (await foot.boundingBox()).height;
 await week.hover();
 assert.equal((await foot.boundingBox()).height,idleHeight);
 assert.equal(await headerLabel(), initialWeek);
 assert.deepEqual(await numbers(),['1','1','2','1']);
 await largeText.evaluate(el=>el.remove());
 assert.match(await foot.locator('.operon-mini-task-scope').innerText(),/^Week \d+$/);
 await week.dispatchEvent('pointerover', {pointerType:'touch'});
 assert.equal(await headerLabel(), idleHeader);
 await week.dispatchEvent('pointermove', {pointerType:'mouse'});
 assert.equal(await headerLabel(), initialWeek);
 await moveThroughMiniCalendarGap(page, week, day(monday));
 assert.equal(await headerLabel(), initialWeek);
 assert.equal(await foot.locator('.operon-mini-task-scope').innerText(), initialWeek);
 assert.deepEqual(await numbers(), ['1','1','2','1']);
 assert.equal(await week.evaluate(el => getComputedStyle(el).borderTopColor), 'rgb(64, 160, 255)');
 await page.locator('#outside').hover();
 assert.equal(await headerLabel(), idleHeader);
 const todayCell = day(today);
 await todayCell.hover();
 assert.deepEqual(await numbers(),['1','2']);
 const dayHeader = await headerLabel();
 const dayScope = await foot.locator('.operon-mini-task-scope').innerText();
 const nextDate = await todayCell.evaluate(el => el.nextElementSibling.dataset.dateKey);
 const nextDay = day(nextDate);
 await moveThroughMiniCalendarGap(page, todayCell, nextDay);
 assert.equal(await headerLabel(), dayHeader);
 assert.equal(await foot.locator('.operon-mini-task-scope').innerText(), dayScope);
 assert.deepEqual(await numbers(), ['1','2']);
 assert.equal(await todayCell.evaluate(el => getComputedStyle(el).borderTopColor), 'rgb(64, 160, 255)');
 await nextDay.hover();
 assert.notEqual(await foot.locator('.operon-mini-task-scope').innerText(), dayScope);
 await day(friday).hover();
 assert.deepEqual(await numbers(),['1']);
 await page.evaluate((date)=>taskSource.move('planned',{dateScheduled:date}),today);
 assert.deepEqual(await numbers(),[]);
 assert.equal(await day(friday).locator('.operon-mini-task-dots > span').count(),0);
 await week.hover(); assert.deepEqual(await numbers(),['1','1','3']);
 await page.evaluate(()=>taskSource.move('planned',null));
 assert.deepEqual(await numbers(),['1','1','2']);
 await page.evaluate(date=>taskSource.move('planned',{dateScheduled:date}),friday);
 await week.hover();
 await page.keyboard.press('Tab');
 await day(today).focus();
 assert.deepEqual(await numbers(),['1','2']);
 const box = await week.boundingBox();
 await page.mouse.move(box.x + box.width / 2 + 1, box.y + box.height / 2);
 assert.deepEqual(await numbers(),['1','1','2','1']);
 await page.locator('#outside').hover();
 assert.equal(await foot.locator('.operon-mini-task-summary').count(),1);
 await page.keyboard.press('Tab');
 await week.focus();
 assert.equal(await foot.getAttribute('aria-live'),'polite');
 assert.deepEqual(await numbers(),['1','1','2','1']);
 await page.locator('#outside').focus();
 assert.equal(await foot.getAttribute('aria-live'),'off');
 // Keyboard navigation may scroll the focused week. Idle counts follow the new center.
 const reference = await page.evaluate(()=>view.navigationDate);
 const referenceMonday = await day(reference).evaluate(el => {
  let button=el;
  while(button && !button.dataset.weekDate) button=button.previousElementSibling;
  return button.dataset.weekDate;
 });
 const idleNumbers = await numbers();
 const referenceWeek = root.locator('[data-week-date="'+referenceMonday+'"]');
 assert.equal(await foot.locator('.operon-mini-task-scope').innerText(),'Week '+await referenceWeek.evaluate(el=>el.firstChild.textContent.trim()));
 await referenceWeek.hover();
 assert.deepEqual(await numbers(),idleNumbers);
 await root.locator('.operon-calendar-date-button').click();
 await page.locator('#outside').hover();
 assert.equal(await foot.locator('.operon-mini-task-bar > .is-today').count(),1);
 assert.equal(await page.evaluate(() => taskSource.scans),originalScans);
 if (!(await root.evaluate(el=>el.classList.contains('is-continuous')))) {
  const shortPanel = await page.addStyleTag({content:'#panel {height:220px}'});
  await root.locator('[data-date-key]').first().hover();
  const panelBox = await root.boundingBox(), footerBox = await foot.boundingBox();
  assert.ok(footerBox.y >= panelBox.y && footerBox.y + footerBox.height <= panelBox.y + panelBox.height + 1);
  await page.locator('#outside').hover();
  await shortPanel.evaluate(el=>el.remove());
 }

}

// Runs inside the browser with the same row renderer as the plugin.
export function compactControls() {
 window.taskActions = [];
 window.createDiv = options => document.body.createDiv(options);
 settings.contextualMenuOpenDelayMs = 0;
 settings.contextualMenuSurfaceActionMatrix = {...settings.contextualMenuSurfaceActionMatrix, sidebarMiniCalendar:['openEditor']};
 let active = null;
 const rows = new Subject.SidebarTaskRows(settings, 'sidebarMiniCalendar', {
  openTaskEditor: id => taskActions.push(['edit',id]), openTaskSource: id => taskActions.push(['source',id]),
  cycleStatus: id => taskActions.push(['status',id]),
  onContextualAction: (id,action,context) => taskActions.push([context.surface,action,id]),
  toggleTimer: async id => { active = active === id ? null : id; view.render(); return true; },
 }, id => taskSource.getTask(id), () => false, id => id === active);
 window.controls = { rows, activeTracker: () => active, cleanupMenus: Subject.cleanupTaskContextualHoverMenus,
  saveMode: async value => { settings.miniCalendarCompact = value; view.render(); },
 };
}

async function calendarFrame(page) {
 return page.locator('#panel').evaluate(root => {
  const bounds = el => {
   const {x, y, width, height} = el.getBoundingClientRect();
   return {x, y, width, height};
  };
  const nav = root.querySelector('.operon-calendar-sidebar-month-nav');
  const weekdays = root.querySelector('.operon-calendar-sidebar-month-weekdays');
  const middle = root.querySelector('.operon-mini-calendar-scroll, .operon-calendar-sidebar-month-grid');
  const footer = root.querySelector('.operon-mini-task-footer');
  return {
   buttons: [...nav.querySelectorAll('button')].map(bounds),
   weekdays: [...weekdays.children].map(bounds),
   contentTop: bounds(middle).y,
   footer: bounds(footer),
   bar: bounds(footer.querySelector('.operon-mini-task-bar')),
   summary: bounds(footer.querySelector('.operon-mini-task-summary')),
  };
 });
}

export async function checkInfoBarAndOpenCompact(page) {
 const toggle = page.locator('.operon-mini-compact-toggle');
 const footer = page.locator('.operon-mini-task-footer');
 const dots = page.locator('.operon-mini-task-dots');
 assert.equal(await toggle.getAttribute('aria-pressed'), 'false');
 for (const compact of [false, true]) {
  if (compact) await toggle.click();
  assert.ok(await footer.isVisible());
  const before = await dots.count();
  await page.evaluate(() => { settings.miniCalendarInfoBar = false; view.render(); });
  assert.equal(await footer.isVisible(), false);
  assert.ok(before > 0);
  assert.equal(await dots.count(), before);
  if (compact) assert.ok(await page.locator('.operon-mini-compact-list').isVisible());
  await page.evaluate(() => { settings.miniCalendarInfoBar = true; view.render(); });
  assert.ok(await footer.isVisible());
 }
}

export async function assertCompactWeek(page, dates, touch) {
 await assertDotPositions(page);
 await assertMiniCalendarIdleCells(page);
 const toggle = page.locator('.operon-mini-compact-toggle');
 const day = date => page.locator('[data-date-key="'+date+'"]');
 const row = page.locator('.operon-mini-compact-list .operon-pinned-sidebar-row');
 const names = () => row.evaluateAll(rows => rows.map(el => el.dataset.title));
 const scope = page.locator('.operon-mini-task-scope');
 assert.equal(await toggle.getAttribute('aria-pressed'),'true');
 assert.equal(await page.locator('[data-date-key]').count(),7);
 assert.deepEqual(await names(),['both','today','future-due-only','planned']);
 const scans = await page.evaluate(()=>taskSource.scans);
 const week = page.locator('[data-week-date]').first();
 const weekLabel = await scope.innerText();
 const header = page.locator('.operon-calendar-date-button');
 const headerLabel = () => header.evaluate(el => el.firstChild.textContent);
 assert.equal(await headerLabel(), weekLabel);
 if (!touch) {
  await week.hover();
  assert.equal(await headerLabel(), weekLabel);
  await moveThroughMiniCalendarGap(page, week, day(dates.monday));
  assert.equal(await headerLabel(), weekLabel);
  assert.equal(await scope.innerText(), weekLabel);
  assert.equal(await week.evaluate(el => getComputedStyle(el).borderTopColor), 'rgb(64, 160, 255)');
  await row.first().hover();
  assert.equal(await headerLabel(), weekLabel);
  assert.equal(await scope.innerText(), weekLabel);
  assert.deepEqual(await names(), ['both','today','future-due-only','planned']);
  await assertMiniCalendarIdleCells(page);
  assert.equal(await headerLabel(), weekLabel);
  await day(dates.friday).hover();
  const fridayLabel = await scope.innerText();
  assert.notEqual(fridayLabel, weekLabel);
  await row.first().hover();
  assert.deepEqual(await names(), ['future-due-only','planned']);
  assert.equal(await headerLabel(), fridayLabel);
  await assertMiniCalendarIdleCells(page);
  assert.equal(await headerLabel(), fridayLabel);
 }
 if (touch) {
  await day(dates.today).tap(); assert.equal(await page.evaluate(()=>opened.length),0);
  await day(dates.today).tap(); assert.equal(await page.evaluate(()=>opened.length),1);
 } else {
  await day(dates.today).hover(); await row.first().hover();
  await day(dates.today).focus(); await page.keyboard.press('ArrowDown');
  assert.ok(await row.first().locator('.operon-pinned-sidebar-desc').evaluate(el=>el===document.activeElement));
  await page.keyboard.press('ArrowUp');
  assert.ok(await day(dates.today).evaluate(el=>el===document.activeElement));
 }
 assert.deepEqual(await names(), ['both','today']);
 assert.equal(await page.locator('.operon-mini-task-metric b.is-today').innerText(),'2');
 assert.notEqual(await scope.innerText(),weekLabel);
 assert.equal(await headerLabel(), await scope.innerText());
 await row.first().locator('.operon-pinned-sidebar-desc').click();
 await row.first().locator('.operon-pinned-sidebar-desc').dispatchEvent('click',{ctrlKey:true});
 await row.first().locator('.operon-pinned-sidebar-status').click();
 assert.deepEqual(await page.evaluate(()=>taskActions),[['edit','both'],['source','both'],['status','both']]);
 if (!touch) {
  await page.locator('#outside').hover();
  await row.first().locator('.operon-pinned-sidebar-status').hover();
  const action = page.locator('.operon-calendar-hover-menu-item');
  await action.first().waitFor();
  assert.deepEqual(await action.evaluateAll(buttons=>buttons.map(button=>button.dataset.actionId)),['openEditor']);
  await action.click();
  assert.deepEqual(await page.evaluate(()=>taskActions.at(-1)),['sidebarMiniCalendar','openEditor','both']);
 }
 assert.equal(await row.first().locator('.operon-pinned-sidebar-unpin').count(),0);
 await row.first().locator('.operon-pinned-sidebar-timer').click();
 assert.equal(await row.first().getAttribute('data-tracking'),'true');
 await page.locator('.operon-calendar-sidebar-month-nav-button').last().click();
 assert.deepEqual(await names(),[]);
 const selected = page.locator('[data-date-key][aria-pressed=true]');
 const next = await selected.getAttribute('data-date-key');
 assert.equal((Date.parse(next)-Date.parse(dates.today))/86400000,7);
 assert.equal(await headerLabel(), await scope.innerText());
 await page.locator('.operon-calendar-sidebar-month-nav-button').first().click();
 assert.deepEqual(await names(),['both','today']);
 if (touch) await week.tap(); else { await page.keyboard.press('Tab'); await week.focus(); }
 assert.deepEqual(await names(),['both','today','future-due-only','planned']);
 assert.equal(await headerLabel(), weekLabel);
 await page.locator('.operon-calendar-sidebar-month-nav-button').last().click();
 assert.equal(await day(dates.today).count(), 0);
 const openedBeforeToday = await page.evaluate(() => opened.length);
 if (touch) await header.tap(); else await header.click();
 assert.equal(await day(dates.today).getAttribute('aria-pressed'), 'true');
 assert.ok(await day(dates.today).evaluate(el => el === document.activeElement));
 assert.equal(await week.getAttribute('aria-pressed'), 'false');
 assert.deepEqual(await names(), ['both','today']);
 assert.equal(await headerLabel(), await scope.innerText());
 assert.notEqual(await headerLabel(), weekLabel);
 assert.equal(await page.evaluate(() => opened.length), openedBeforeToday);
 await assertMiniCalendarIdleCells(page);
 if (touch) await week.tap(); else await week.focus();
 await page.evaluate(() => taskSource.move('both', null));
 assert.deepEqual(await names(),['today','future-due-only','planned']);
 await page.evaluate(date => taskSource.move('both', {dateScheduled:date.monday,dateDue:date.today}),dates);
 assert.equal(await page.evaluate(()=>taskSource.scans),scans);
 const compactFrame = await calendarFrame(page);
 await toggle.click();
 assert.equal(await toggle.getAttribute('aria-pressed'),'false');
 const fullFrame = await calendarFrame(page);
 assert.deepEqual(compactFrame, fullFrame, 'compact mode must preserve the full sidebar frame');
 await toggle.click();
 assert.deepEqual(await calendarFrame(page), fullFrame, 'returning to compact mode must preserve the frame');
 await toggle.click();
 await page.evaluate(()=>{opened.length=0;});
}
