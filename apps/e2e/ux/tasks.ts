import type { Browser, Page, Locator } from '@playwright/test';
import { expect } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { connectMcp, seed, setClock } from '../seed';
import { configureContext } from './isolation';
import { SEED_NOW } from './matrix';

/** Counts only completed input actions, retaining attempted costs on blocked steps. */
export class TaskCounter {
  steps: { action: string; surface: string; clicks: number; keystrokes: number; status: string; error?: string }[] = [];
  async step(action: string, surface: string, cost: { clicks?: number; keystrokes?: number }, run: () => Promise<unknown>): Promise<void> {
    const row = { action, surface, clicks: cost.clicks ?? 0, keystrokes: cost.keystrokes ?? 0, status: 'passed' };
    try { await run(); this.steps.push(row); }
    catch (error) { this.steps.push({ ...row, status: 'blocked', error: error instanceof Error ? error.message : String(error) }); throw error; }
  }
  summary() { const passed = this.steps.filter(s => s.status === 'passed'); return { clicks: passed.reduce((n,s)=>n+s.clicks,0), keystrokes: passed.reduce((n,s)=>n+s.keystrokes,0), surfaces: [...new Set(passed.map(s=>s.surface))], deadEnds: this.steps.filter(s=>s.status==='blocked').length }; }
}
const legacyBefore = Boolean(process.env['UX_BEFORE']) && !process.env['UX_OBJECTS'];
/**
 * Slice 81's before/after names for the navigation controls the tasks and states use. Keyed on
 * `UX_BEFORE` directly: `legacyBefore` is always false under `UX_OBJECTS=1`. The "after" names
 * are the plan's (Acceptance J5, J6); step 3 makes them exact at the pick.
 */
export const navLocators = (before: boolean) => ({
  pageSettings: before ? 'Project page settings for Home renovation' : 'Choose pages…',
  addWorkstream: 'Add workstream',
});
/** `UX_BEFORE_TREE` marks a baseline that already has Slice 81's tree (Slice 82.1's `f162eba`). */
const preTree = () => Boolean(process.env['UX_BEFORE']) && !process.env['UX_BEFORE_TREE'];
const nav81 = navLocators(preTree());
// Slice 81 to 85.1's tree pencil, "Edit project" before Slice 82.2 (R6.6), "Pages and workstreams"
// after, and its menu's items: kept for a baseline build that has them.
const PENCIL = /^(Edit project|Pages and workstreams)$/;
const PENCIL_ITEMS = { pageSettings: 'Pages of Home renovation…', addWorkstream: 'Add workstream' } as const;
export type TreeAction = keyof typeof PENCIL_ITEMS;
/**
 * The tree's page settings and Add workstream, in a build with Slice 81's tree. Slice 85.2 R16 puts
 * them in the tree itself, Choose pages… and + Workstream; a baseline with the pencil opens its
 * menu first. Chosen from the page, by whether the pencil exists (the sidebar may be in a closed
 * drawer, so attached, not visible).
 */
export async function treeActions(page: Page): Promise<{ pencil: Locator | null; item: (action: TreeAction) => Locator }> {
  const sidebar = page.locator('app-sidebar');
  await sidebar.locator('[data-edit-project], [data-nav-add-workstream]').first().waitFor({ state: 'attached' });
  if (await sidebar.locator('[data-edit-project]').count() > 0) {
    return { pencil: sidebar.getByRole('button', { name: PENCIL }), item: (action) => page.getByRole('menuitem', { name: PENCIL_ITEMS[action], exact: true }) };
  }
  const names = navLocators(false);
  return { pencil: null, item: (action) => sidebar.getByRole('button', { name: names[action], exact: true }) };
}
/** T10's named steps and postcondition (Slice 83 R7), so the script and its test say the same thing. */
export const T10_SCRIPT = {
  steps: ['Inspect permission labels', 'Find Connect agent control', 'Open Connect agent', 'Type Zed', 'Connect', 'Read the token', 'Done'],
  postcondition: 'A "Zed" card is on the page and its token answers initialize on /mcp',
} as const;
export const TASKS = [
  { id:'T01', title:'Create a root project', seed:'empty', route:'/app', spec:'§23, §26' },
  { id:'T02', title:'Create a workstream under Kitchen', seed:'nested-projects', route:'/projects/project-kitchen', spec:'§26' },
  { id:'T03', title:'Add a Task List and complete two tasks', seed:'nested-projects', route:'/projects/project-kitchen', spec:'§31' },
  { id:'T04', title:'Find an overdue task and reschedule it', seed:'overdue-chaos', route:'/projects/project-client-migration', spec:'§31' },
  { id:'T05', title:'Remove a section and undo removal', seed:'nested-projects', route:'/projects/project-kitchen', spec:'§26' },
  { id:'T06', title:'Edit and save Markdown', seed:'nested-projects', route:'/projects/project-kitchen', spec:'§30' },
  { id:'T07', title:'Place a shortcut on Work', seed:'nested-projects', route:'/projects/project-kitchen', spec:'§26' },
  { id:'T08', title:'Hide and re-enable Reflections', seed:'nested-projects', route:'/projects/project-renovation', spec:'§26' },
  { id:'T09', title:'Restore an archived item', seed:'nested-projects', route:'/projects/project-renovation/pages/archive', spec:'§26' },
  { id:'T11', title:'Open an overdue task from the dashboard', seed:'overdue-chaos', route:'/app', spec:'§24, §34' },
  { id:'T10', title:'Inspect permissions and connect an agent', seed:'agent-heavy', route:'/settings/agents', spec:'§53' },
  { id:'T12', title:'Recover a section after a failed read', seed:'busy-week', route:'/projects/project-launch', spec:'§19, §77' },
] as const;

/**
 * Browser-side probe for "a failure has rendered", generic across builds: a visible non-empty
 * `[role=alert]`, a visible element carrying a `data-*error*` attribute, a visible
 * `[data-failure-sentence]`, or the injected reason in the rendered text of `root` (the whole body
 * when null) or under one of its Details, open or closed.
 */
export function failureProbe({ root, reason }: { root: string | null; reason: string | null }): boolean {
  const roots = root ? [...document.querySelectorAll(root)] : [document.body];
  const shown = (e: Element) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && e.checkVisibility({ visibilityProperty: true }); };
  for (const scope of roots) {
    for (const e of scope.querySelectorAll('[role=alert]')) if (e.textContent?.trim() && shown(e)) return true;
    for (const e of [scope, ...scope.querySelectorAll('*')]) if ([...e.attributes].some(a => /^data-.*error/.test(a.name)) && shown(e)) return true;
    // Slice 78's shared sentence hook; its reason may sit, rendered, under a closed Details.
    for (const e of scope.querySelectorAll('[data-failure-sentence]')) if (e.textContent?.trim() && shown(e)) return true;
    if (reason && ((scope as HTMLElement).innerText?.includes(reason) || (scope.querySelector('details') && scope.textContent?.includes(reason)))) return true;
  }
  return false;
}
/** Waits for `failureProbe`; never asserts any build's copy. */
export async function waitForFailure(page: Page, root: string | null, reason?: string, timeout = 8000): Promise<void> {
  await page.waitForFunction(failureProbe, { root, reason: reason ?? null }, { timeout });
}
async function execute(page: Page, id: string, c: TaskCounter) {
  const button=(name: string|RegExp)=>page.getByRole('button',{name,exact:typeof name==='string'});
  const click=(l: Locator, name: string, surface: string)=>c.step(name,surface,{clicks:1},()=>l.click());
  const type=async(l: Locator, text: string, surface: string)=>{
    if(!await l.evaluate(e=>document.activeElement===e)) await click(l,'Focus text field',surface);
    await c.step(`Type ${text}`,surface,{keystrokes:text.length},()=>l.pressSequentially(text));
  };
  // Slice 81: before, the project column (expanded at narrow widths) held page settings and Add
  // workstream as buttons; from Slice 81 to 85.1, menu items under the tree's pencil, which opens
  // first; after Slice 85.2 R16, Choose pages… and + Workstream in the tree, one click each.
  const before81 = preTree();
  const navTo=async(action: TreeAction, name: string)=>{
    if (before81) {
      if(await button('Show project navigation').isVisible())await click(button('Show project navigation'),'Expand project navigation','Project navigation');
      await click(button(nav81[action]),name,'Project navigation'); return;
    }
    const actions = await treeActions(page);
    if (actions.pencil) await click(actions.pencil,'Pages and workstreams','Navigation tree');
    await click(actions.item(action),name,actions.pencil ? 'Pages and workstreams menu' : 'Navigation tree');
  };
  switch(id){
    case 'T01': {
      // Slice 79: the first-run block's New project in the main column where the build has one,
      // else the sidebar's. Each is scoped, so two "New project" buttons never trip strict mode.
      const main = page.locator('app-dashboard-page [data-first-run-create]');
      const fromMain = await main.count() > 0;
      await click(fromMain ? main.first() : page.locator('app-sidebar').getByRole('button',{name:'New project',exact:true}),'New project',fromMain ? 'Home' : 'Sidebar'); await type(page.getByRole('textbox',{name:'Project name'}),'Baseline project','Create project');
      await click(button('Create'),'Create','Create project'); await expect(page.getByRole('heading',{name:'Baseline project',exact:true})).toBeVisible(); break; }
    case 'T02':
      await navTo('addWorkstream','Add workstream');
      await type(page.getByRole('dialog').getByRole('textbox',{name:'Name',exact:true}),'Baseline workstream','Workstream dialog');
      // Slice 81: choosing a parent the dialog already shows costs nothing (Acceptance item 6).
      if (await page.getByRole('combobox',{name:'Parent',exact:true}).inputValue() !== 'project-kitchen')
        await c.step('Choose Kitchen as parent','Workstream dialog',{clicks:1},()=>page.getByRole('combobox',{name:'Parent',exact:true}).selectOption('project-kitchen'));
      await expect(page.getByRole('combobox',{name:'Parent',exact:true})).toHaveValue('project-kitchen');
      await click(page.getByRole('dialog').getByRole('button',{name:'Create',exact:true}),'Create','Workstream dialog'); await expect(page.getByRole('dialog')).toHaveCount(0); break;
    case 'T03': {
      await click(button(legacyBefore ? 'Insert at the end' : /^Add (a )?section$/),'Insert at end','Work canvas');
      await c.step('Choose Task List','Section dialog',{clicks:1},()=>page.getByRole('combobox',{name:'Section type'}).selectOption('task-list'));
      await type(page.getByRole('dialog').getByRole('textbox'),'Baseline tasks','Section dialog');
      await click(page.getByRole('dialog').getByRole('button',{name:'Create',exact:true}),'Create','Section dialog');
      const section=page.getByRole('region',{name:legacyBefore ? 'Rename Baseline tasks' : 'Baseline tasks',exact:true});
      for(const title of ['Baseline one','Baseline two']){
        await type(section.getByRole('textbox',{name:'Task title'}),title,'Task List'); await click(section.getByRole('button',{name:'Add task',exact:true}),'Add task','Task List');
        if (!legacyBefore) await expect(page.locator('[data-task-drawer]')).toHaveCount(0);
        await click(section.getByRole('checkbox',{name:`Complete ${title}`,exact:true}),'Complete task','Task List'); await expect(section.getByRole('checkbox',{name:`Reopen task ${title}`})).toBeChecked();
      } break;
    }
    case 'T04': {
      const overdue = page.getByRole('article').filter({hasText:'Overdue'}).first();
      await expect(overdue).toBeVisible();
      const taskName = await overdue.getByRole('button',{name:/, open details$/}).getAttribute('aria-label');
      await click(overdue.getByRole('button',{name:/, open details$/}),'Open overdue task details','Task List');
      const due = page.getByLabel('Due date',{exact:true});
      // Slice 85.2 R22: the day-first text field is typed into and Enter saves: 10 characters and
      // Enter, no focusing click (the field is filled, as the native step counted none). The baseline's
      // native date input keeps its uncounted fill, so the before run still measures.
      const native = await due.getAttribute('type') === 'date';
      if (native) await c.step('Set due date using native date input (physical key count unavailable)','Task drawer',{},()=>due.fill('2026-09-01'));
      else await c.step('Type the due date','Task drawer',{keystrokes:11},async()=>{ await due.fill('1 Sep 2026'); await due.press('Enter'); });
      await page.waitForLoadState('networkidle'); await page.reload();
      await button(taskName!).click();
      await c.step('Verify saved due date after reload (verification actions excluded from task cost)','Task drawer',{},()=>expect(page.getByLabel('Due date',{exact:true})).toHaveValue(native ? '2026-09-01' : '1 Sep 2026')); break; }
    case 'T05': {
      const removedName = await button(/^Remove section /).first().getAttribute('aria-label');
      await click(button(/^Remove section /).first(),'Remove first section','Work canvas');
      await page.waitForLoadState('networkidle');
      await c.step('Verify exact section left the canvas','Work canvas',{},()=>expect(button(removedName!)).toHaveCount(0));
      if (legacyBefore) await click(button(/^Undo:/),'Undo removal through header','Project history');
      else await click(page.locator('[data-toast]:popover-open').getByRole('button', { name: 'Undo', exact: true }), 'Undo removal through toast', 'Toast');
      await c.step('Verify removed section returns','Work canvas',{},()=>expect(button(removedName!)).toBeVisible()); break; }
    case 'T06':
      await click(button(/^Edit Markdown for/).first(),'Edit Markdown','Markdown');
      await c.step('Select source','Markdown editor',{keystrokes:1},()=>page.getByRole('textbox',{name:/Markdown source/}).press('Control+A'));
      await type(page.getByRole('textbox',{name:/Markdown source/}),'# Baseline edit','Markdown editor');
      await click(button('Save'),'Save Markdown','Markdown editor'); await expect(page.getByRole('heading',{name:'Baseline edit'})).toBeVisible(); break;
    case 'T07':
      await click(button(legacyBefore ? 'Insert at the end' : /^Add (a )?section$/),'Insert at end','Work canvas'); await click(button(/^(Add shortcut|Shortcut)$/),'Add shortcut','Section dialog');
      await click(page.locator('[data-shortcut-add]:not([disabled])').first(),'Add source shortcut','Shortcut picker'); await expect(page.getByRole('dialog')).toHaveCount(0); break;
    case 'T08':
      await navTo('pageSettings','Page settings');
      await click(page.getByRole('checkbox',{name:'Show Reflections page'}),'Hide Reflections','Page settings');
      await expect(page.getByRole('checkbox',{name:'Show Reflections page'})).not.toBeChecked();
      await expect(page.getByRole('checkbox',{name:'Show Reflections page'})).not.toHaveAttribute('aria-disabled', 'true');
      await click(page.getByRole('checkbox',{name:'Show Reflections page'}),'Enable Reflections','Page settings');
      await expect(page.getByRole('checkbox',{name:'Show Reflections page'})).toBeChecked(); break;
    case 'T09': {
      const restore = button(/^Restore /).first(); const label = await restore.getAttribute('aria-label');
      await click(restore,'Restore first ready item','Archive');
      await c.step('Verify exact restored entry leaves Archive','Archive',{},()=>expect(button(label!)).toHaveCount(0)); break; }
    case 'T11': {
      const overdue=page.locator('app-dashboard-widget-frame').filter({hasText:'Overdue'}).first();
      await expect(overdue).toBeVisible();
      await c.step('Open first overdue task','Dashboard',{clicks:1},async()=>{
        const title=overdue.locator('a.object-row__title, a.widget-row__title').first();
        if (!await title.count()) throw new Error('Dead end: dashboard overdue tasks have no owner link.');
        await title.click();
        await expect(page).toHaveURL(/#section-/);
        const fragment=new URL(page.url()).hash;
        const section=page.locator(fragment);
        await expect(section).toBeVisible();
        await expect(section.locator('[data-section-content]')).toBeVisible();
        // Slice 82.1 (intent change): a link naming the task lands on its row, in view with its title
        // focused. A build before 82.1 (no `?task=`) still lands on the heading.
        if (new URL(page.url()).searchParams.get('task') === null) await expect(section.locator('h2')).toBeFocused();
        else {
          const arrived=section.locator('[data-task-arrived]');
          await expect(arrived).toBeInViewport();
          await expect(arrived.locator('[data-task-title]')).toBeFocused();
        }
      });break;
    }
    case 'T12': {
      // Every Task List read fails until the failure renders; then the route is lifted (L4-027).
      let failing = true;
      await page.route(url => url.pathname === '/api/tasks', route => failing && route.request().method() === 'GET'
        ? route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'internal_error', message: 'Audit: tasks read failed' }) })
        : route.fallback());
      await page.reload();
      const frameSelector = '[data-section-frame][data-section-type="task-list"]';
      const frame = page.locator(frameSelector).first();
      await waitForFailure(page, frameSelector, 'Audit: tasks read failed');
      failing = false;
      let navigations = 0;
      page.on('framenavigated', f => { if (f === page.mainFrame()) navigations += 1; });
      await c.step('Press Try again','Task List',{clicks:1},async()=>{
        const retry = frame.getByRole('button',{name:/^(Try again|Retry)$/});
        if (!await retry.count()) throw new Error('Dead end: the failed section offers no Try again.');
        await retry.first().click();
      });
      await c.step('Verify tasks render without a page reload (verification excluded from task cost)','Task List',{},async()=>{
        await expect(frame.locator('[data-task-row]').first()).toBeVisible();
        expect(navigations, 'no page reload').toBe(0);
      }); break;
    }
    case 'T10': {
      // Slice 83 (R7): the dead end ends in a working connection. The reads are preset, so the path
      // is Connect agent, the name, Connect, Done; the token answering on /mcp is the postcondition.
      // The fourth step, "Type Zed", is named by `type` itself.
      const [inspect, find, open, , connect, read, done] = T10_SCRIPT.steps;
      await expect(page.getByRole('heading',{name:'AI & Agents'})).toBeVisible();
      await c.step(inspect,'Agent settings',{},()=>expect(page.getByRole('checkbox').first()).toBeVisible());
      await c.step(find,'Agent settings',{},async()=>{ if(!await button(/Connect agent/i).count())throw new Error('No Connect agent control exists; this page manages seeded connections.'); });
      await click(button('Connect agent'),open,'Agent settings');
      const dialog=page.getByRole('dialog',{name:'Connect an agent'});
      await type(dialog.getByLabel('Name',{exact:true}),'Zed','Connect dialog');
      await click(dialog.getByRole('button',{name:'Connect',exact:true}),connect,'Connect dialog');
      let token='';
      await c.step(read,'Setup',{},async()=>{ token=await page.getByRole('dialog',{name:'Set up Zed'}).getByLabel('Token',{exact:true}).inputValue(); expect(token).toMatch(/^prototype-agent-/); });
      await click(page.getByRole('dialog',{name:'Set up Zed'}).getByRole('button',{name:'Done',exact:true}),done,'Setup');
      await c.step(T10_SCRIPT.postcondition,'Agent settings',{},async()=>{
        await expect(page.locator('[data-agent-connection] h2',{hasText:/^Zed$/})).toBeVisible();
        // Outside the click count: the token a person just copied answers initialize on the host's /mcp.
        const client=await connectMcp(token,'cwm-t10'); await client.close();
      }); break;
    }
  }
}
/** Runs reproducible expert paths, not a novice discoverability study. */
export async function runCoreTasks(browser: Browser, outputDir: string, ids?: readonly string[]): Promise<void> {
  await mkdir(outputDir,{recursive:true}); const results: unknown[]=[];
  for(const task of TASKS.filter(task=>!ids || ids.includes(task.id))){
    await seed(task.seed); await setClock(SEED_NOW);
    const context=await browser.newContext({viewport:{width:1440,height:900},timezoneId:'UTC'}); await configureContext(context);
    const page=await context.newPage(); await page.clock.install({time:new Date(SEED_NOW)}); await page.clock.setFixedTime(new Date(SEED_NOW)); page.setDefaultTimeout(8000); const counter=new TaskCounter(); let status='completed'; let error: string|undefined;
    try{await page.goto(`${process.env['CWM_E2E_WEB']??'http://localhost:4200'}${task.route}`);await expect(page.locator('[data-identity-name]')).toHaveText('Demo User');await page.waitForLoadState('networkidle');await execute(page,task.id,counter);await page.waitForLoadState('networkidle');}
    catch(e){status='blocked';error=String(e); if(counter.steps.at(-1)?.status !== 'blocked') { try { await counter.step('Verify task postcondition',task.title,{},async()=>{throw e;}); } catch { /* The failure is now recorded. */ } }}
    await page.screenshot({path:resolve(outputDir,`${task.id}.png`),fullPage:true}); await writeFile(resolve(outputDir,`${task.id}.aria.yml`),await page.locator('body').ariaSnapshot());
    results.push({...task,status,error,...counter.summary(),steps:counter.steps,discoverability:'pending independent walkthrough',counting:'Completed pointer actions and typed characters/chords. Native selects count as one selection; the native date input’s physical keystrokes unmeasured (the baseline’s; since Slice 85.2 the typed date counts its characters and Enter). Setup navigation excluded.',persona:'user-demo',viewport:'1440x900'});
    await writeFile(resolve(outputDir,'tasks.json'),JSON.stringify(results,null,2));await context.close();
  }
}


