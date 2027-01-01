// How a browser test drives the roster's five reports (since December 31, 2026), on a computer and on a phone. One place, so a control that moves is changed once.
const shown = (page, sel) => page.locator(sel).first().isVisible();
/** The report's table. */
export const table = (page) => page.locator('.rp-results');
/** Opens a report, or a view of the owner's own, from the menu. */
export const report = async (page, name) => { await page.locator('#fo-view').click(); await page.locator('.fo-view .pl-menu-list').getByRole('button', { name, exact: true }).click(); };
/** Chooses a position: buttons on a computer, a list on a phone. */
export const position = async (page, pos) => ((await shown(page, '#rp-pos')) ? page.locator('#rp-pos').selectOption(pos) : page.locator(`[data-fk="rp-pos-${pos}"]`).click());
export const positionOn = async (page) => ((await shown(page, '#rp-pos')) ? page.locator('#rp-pos').inputValue() : page.locator('.rp-pos-seg [aria-pressed="true"]').innerText());
/** Chooses one of the report's own views, by its words. */
export const lens = async (page, name) => ((await shown(page, '#rp-view')) ? page.locator('#rp-view').selectOption({ label: name }) : page.locator('.rp-view-seg').getByRole('button', { name, exact: true }).or(page.locator('.rp-view-seg').getByRole('radio', { name, exact: true })).click());
/** Opens Filter, Columns or My views. On a phone they are behind More controls. */
export const panel = async (page, key) => { const tab = page.locator(`[data-fk="rp-tab-${key}"]`); if (!(await tab.isVisible())) await page.locator('[data-fk="rp-more"]').click(); if (await tab.getAttribute('aria-expanded') !== 'true') await tab.click(); await page.locator('#rp-panel .rp-panel').waitFor(); };
export const closePanel = async (page, key) => { const tab = page.locator(`[data-fk="rp-tab-${key}"]`); if (await tab.getAttribute('aria-expanded') === 'true') await tab.click(); };
/** Adds a column the report has but isn't showing. */
export const addColumn = async (page, column) => { await panel(page, 'c'); await page.locator(`[data-fk="rp-in-${column}"]`).click(); await closePanel(page, 'c'); };
/** The columns on show, in order. */
export const columns = (page) => page.locator('.rp-results thead th[data-column]').evaluateAll((l) => l.map((x) => x.dataset.column));
/** How many players the sentence over the table says there are. */
export const players = async (page) => Number((await page.locator('.rp-said b').first().innerText()).match(/^(\d+)/)[1]);
export const sideways = (page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
