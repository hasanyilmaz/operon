import assert from 'node:assert/strict';

/** Regression coverage for centered dates, equal week columns, and accessible tooltip-free week buttons. */
export async function assertMiniCalendarGeometry(page, continuous = false) {
 await assertDotPositions(page);
 await assertMiniCalendarIdleCells(page);
 const geometry = await page.evaluate(continuous => {
  const root = document.getElementById('panel');
  const days = [...root.querySelectorAll('[data-date-key]')];
  const week = root.querySelector('[data-week-date]');
  const rect = el => el.getBoundingClientRect();
  const textRect = button => {
   const label = button.querySelector('.operon-mini-day-number, .operon-mini-month-label');
   if (label) return rect(label);
   const range = document.createRange(); range.selectNode(button.firstChild); return range.getBoundingClientRect();
  };
  const centers = days.map(button => {
   const cell = rect(button), text = textRect(button);
   return { date: button.dataset.dateKey, x: text.left + text.width / 2 - cell.left - cell.width / 2,
    y: text.top + text.height / 2 - cell.top - cell.height / 2 };
  });
  const dayStyle = getComputedStyle(days[0]), weekStyle = getComputedStyle(week);
  return { centers, dayWidth: rect(days[0]).width, weekWidth: rect(week).width,
   dayHeight: rect(days[0]).height, weekHeight: rect(week).height,
   dayRadius: dayStyle.borderRadius, weekRadius: weekStyle.borderRadius,
   dayBorder: dayStyle.borderWidth, weekBorder: weekStyle.borderWidth,
   dayFont: dayStyle.fontSize, weekFont: weekStyle.fontSize, weekDecoration: weekStyle.textDecorationLine,
   headerWidths: [...root.querySelector('.operon-calendar-sidebar-month-weekdays').children].map(el=>rect(el).width),
   tooltipBound: Boolean(week._operonHoverCleanup),
   weekName: document.getElementById(week.getAttribute('aria-labelledby'))?.textContent,
   monthOnly: !continuous || days.every(button => button.dataset.dateKey.endsWith('-01')
    ? Boolean(button.querySelector('.operon-mini-month-label')) && !button.querySelector('.operon-mini-day-number')
    : Boolean(button.querySelector('.operon-mini-day-number')) && !button.querySelector('.operon-mini-month-label')) };
 }, continuous);
 assert.ok(geometry.centers.every(p=>Math.abs(p.x)<=1 && Math.abs(p.y)<=1), JSON.stringify(geometry.centers));
 assert.ok(Math.abs(geometry.dayWidth-geometry.weekWidth)<1, JSON.stringify(geometry));
 assert.equal(geometry.weekDecoration, 'none');
 assert.equal(geometry.dayHeight,geometry.weekHeight); assert.equal(geometry.dayRadius,geometry.weekRadius);
 assert.equal(geometry.dayBorder,geometry.weekBorder);
 assert.ok(Math.abs(parseFloat(geometry.weekFont) - parseFloat(geometry.dayFont) * 0.85) < 0.01);
 assert.ok(geometry.headerWidths.every(width=>Math.abs(width-geometry.dayWidth)<1));
 assert.equal(geometry.tooltipBound,false); assert.ok(geometry.weekName?.includes('2027') || geometry.weekName?.includes('2026'));
 assert.equal(geometry.monthOnly,true);
 const week = continuous
  ? page.locator('.operon-mini-calendar-week').filter({has:page.locator('.is-anchor[data-date-key]')}).locator('[data-week-date]')
  : page.locator('[data-week-date]').first();
 await week.hover(); await page.waitForTimeout(80);
 assert.equal(await page.locator('.operon-hover-tooltip').count(),0);
 await page.locator('#outside').hover();
}

export async function moveThroughMiniCalendarGap(page, first, next, vertical = false) {
 const [a, b] = await Promise.all([first.boundingBox(), next.boundingBox()]);
 assert.ok(a && b);
 assert.ok(vertical ? a.y + a.height < b.y : a.x + a.width < b.x, 'cells have a visible gap');
 const point = {
  x: vertical ? a.x + a.width / 2 : (a.x + a.width + b.x) / 2,
  y: vertical ? (a.y + a.height + b.y) / 2 : a.y + a.height / 2,
 };
 await page.mouse.move(point.x, point.y);
 assert.ok(await page.evaluate(({ x, y }) => {
  const target = document.elementFromPoint(x, y);
  return target?.closest('.operon-calendar-sidebar-month-grid') && !target.closest('button');
 }, point), 'the pointer is in grid space between buttons');
}

export async function assertMiniCalendarIdleCells(page) {
 await page.locator('#outside').hover();
 const cells = await page.locator('#panel button:is([data-date-key], [data-week-date])').evaluateAll(buttons => buttons.map(button => {
  const style = getComputedStyle(button);
  return {
   selected: button.closest('.is-compact') ? button.getAttribute('aria-pressed') === 'true' : button.classList.contains('is-today'),
   date: button.dataset.dateKey ?? button.dataset.weekDate,
   today: button.classList.contains('is-today'),
   border: style.borderTopColor,
   fill: style.backgroundColor,
  };
 }));
 assert.equal(cells.filter(cell => cell.today).length, 1);
 for (const cell of cells) {
  assert.equal(cell.border, cell.selected ? 'rgb(64, 160, 255)' : 'rgba(0, 0, 0, 0)', cell.date);
  if (cell.selected) assert.notEqual(cell.fill, 'rgba(0, 0, 0, 0)', cell.date);
 }
}

export async function assertDotPositions(page) {
 const errors = await page.locator('#panel .operon-mini-task-dots').evaluateAll(dots => dots.map(dot=>{
  const button=dot.parentElement, box=button.getBoundingClientRect(), rect=dot.getBoundingClientRect();
  const style=getComputedStyle(button);
  const label=button.querySelector('.operon-mini-day-number,.operon-mini-month-label') ?? button;
  const font=getComputedStyle(label), ctx=document.createElement('canvas').getContext('2d');
  ctx.font=font.fontSize+' '+font.fontFamily;
  const digitHeight=ctx.measureText('8').actualBoundingBoxAscent;
  const digitBottom=box.top+(box.height+digitHeight)/2;
  const border=box.bottom-parseFloat(style.borderBottomWidth);
  return Math.abs((rect.top+rect.bottom)/2-(border+digitBottom)/2);
 }));
 assert.ok(errors.length>0 && errors.every(error=>error<=1.5),JSON.stringify(errors));
}
