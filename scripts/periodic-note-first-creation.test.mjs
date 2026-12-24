import assert from 'node:assert/strict';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { build } from 'esbuild';
import ts from 'typescript';

// Exercise the actual Plugin bridge and service with in-memory vault/index boundaries.
const source = ts.createSourceFile('main.ts', await readFile('main.ts', 'utf8'), ts.ScriptTarget.Latest, true);
const plugin = source.statements.find(node => ts.isClassDeclaration(node) && node.name?.text === 'OperonPlugin');
const names = ['uiPeriodicNoteRequest', 'resolveEffectivePeriodicNoteConfig', 'resolveEffectiveDailyNoteConfig', 'getPeriodicNoteService',
 'ensurePeriodicNoteContainerRegistered', 'buildPeriodicNoteTemplateRevision', 'resolvePeriodicNoteDeterministicContent', 'resolveOrCreatePeriodicNoteResult',
 'resolveTaskCreatorInlineTargetFile', 'resolvePeriodicNoteFileTaskContainer', 'resolveWeeklyNoteDailyDateHeading', 'insertTaskCreatorInlineTaskUsingDefaultTarget',
 'resolveSpecificFilePlacement', 'resolveInlineTaskSpecificFileHeading', 'resolveInlineTaskTargetFilePath',
 'resolveAgentRuntimeFileCreationPath', 'sanitizeTaskFileName', 'resolveEffectiveInlineTaskSaveMode', 'isEffectiveDailyNotesAvailable',
 'resolveOrCreateInlineTaskTargetFile', 'createAgentRuntimeInlineTargetResolver', 'resolveAgentRuntimePeriodicPlacement',
 'insertTaskCreatorInlineTaskIntoFile', 'handleCreatePeriodicNoteCommand'];
const methods = names.map(name => {
 const method = plugin.members.find(node => node.name?.getText(source) === name);
 assert.ok(method, name);
 return method.getText(source);
}).join('\n');
const input = `
import assert from 'node:assert/strict';
import test from 'node:test';
import moment from 'moment';
import 'moment/locale/de';
import { resolveEffectiveInlineTaskSaveMode } from './src/core/inline-task-save-mode';
import { isPeriodicNoteKindAvailable } from './src/core/periodic-note-settings';
import { resolveFileTaskPipelineLocation } from './src/core/file-task-pipeline-location';
import { deriveTaskFilename, sanitizeTaskFilename } from './src/core/filename-rule';
import { resolveAutomationWorkflowStatus } from './src/types/pipeline';
import { normalizeInlineTaskParentFileHeadingKeyword } from './src/types/settings';
import { toLocalDatetime } from './src/core/local-time';
import { resolvePeriodicNoteCreateRouteV1 } from './src/agent-runtime/runtime/periodic-note-create-route';
import { prepareRuntimeTaskCreationV1 } from './src/agent-runtime/runtime/task-creation-adapter';
import { buildLivePropertyCatalogV1 } from './src/agent-runtime/runtime/catalog-builder';
import { isValidOperonId } from './src/core/id-generator';
import { PeriodicNoteService } from './src/core/periodic-note-service';
import { resolvePeriodicNoteContainerTask } from './src/core/periodic-note-container';
import { createPeriodicNoteCreatedFileSnapshot, resolvePeriodicNoteContainerRegistrationDisposition, rollbackPeriodicNoteCreatedFileSnapshot } from './src/core/periodic-note-container-registration';
import { resolvePeriodicNoteConfigFromSettings, buildOperonPeriodicNoteConfig } from './src/core/periodic-note-settings';
import { weeklyRowMonday, resolvePeriodicNotePathFromDateKey, formatPeriodicNoteTitleFromDateKey } from './src/core/periodic-note-path';
import { resolveCoreTemplateVariables } from './src/core/core-template-variables';
import { insertInlineTaskUnderHeading, insertInlineTaskUnderFirstHeadingKeyword, UnsafeMarkdownHeadingInsertionError } from './src/core/markdown-heading-insertion';
import { formatDailyNoteTitleFromDateKey } from './src/core/daily-note-path';
import { DEFAULT_SETTINGS, DEFAULT_INLINE_TASK_TARGET_FILE, normalizeSpecificFileHeading, normalizeInlineTaskHeadingKeyword } from './src/types/settings';
const t=(_group,key)=>key, localToday=()=> '2026-10-13', localNow=()=> '2026-10-13T12:00:00';
const isDailyNotesCoreAvailable=app=>app.coreEnabled!==false, loadDailyNotesCoreConfig=app=>{app.coreReads++;return app.core;};
const loadTemplatesCoreConfig=async()=>({dateFormat:'YYYY-MM-DD',timeFormat:'HH:mm'});
const resolveFileTaskAutoParentOperonId=()=>null, resolveSubtaskInitialFieldsFromParentValues=parentTask=>({parentTask});
const isTaskCreatorFieldExplicitlyCleared=()=>false;
class Notice {constructor(message){}}
class TFile {extension='md';stat={mtime:1,size:0};constructor(public path:string){}}
class Harness {
 workflowNormalizationInProgress=new Set();workflowNormalizationPending=new Set();templatedFileTaskCreationCandidates=new Set();
 ${methods}
}
const seed='---\\nexample: |\\n  ## Tasks\\n---\\n# {{title}}\\n{{date}}\\n\\n~~~md\\n## Tasks\\n~~~\\n\\n## Tasks\\n';
function setup(kind,template,core=false,asTask=false){
 const h:any=new Harness(),files=new Map(),contents=new Map(),events=[];
 const add=(p,content)=>{files.set(p,new TFile(p));contents.set(p,content);};
 add('Templates/Note.md',seed);
 h.settings={...structuredClone(DEFAULT_SETTINGS),manageDailyNotesWithOperon:!core,manageWeeklyNotesWithOperon:true,
  dailyNoteFolder:'Daily',weeklyNoteFolder:'Weekly',dailyNoteFormat:'YYYY/MM-MMMM/YYYY-MM-DD ddd',weeklyNoteFormat:'GGGG-[W]WW',
  dailyNoteTemplate:template,weeklyNoteTemplate:template,createDailyNotesAsOperonTask:asTask,createWeeklyNotesAsOperonTask:asTask,
  inlineTaskHeading:'Tasks',autoParentFileTask:false};
 h.app={coreReads:0,core:{folder:'Daily',format:h.settings.dailyNoteFormat,template},metadataCache:{getFileCache:()=>({}),
  getFirstLinkpathDest:(ref)=>[...files.values()].find(f=>f.path.endsWith('/'+ref))},vault:{
  getAbstractFileByPath:p=>files.get(p),cachedRead:async f=>{events.push(['read',f.path]);return contents.get(f.path);},
  create:async(p,content)=>{assert.equal(files.has(p),false);add(p,content);events.push(['create',p]);}},
  workspace:{getLeaf:()=>({openFile:async f=>events.push(['open',f.path])})}};
 h.ensurePeriodicNoteParentDirectories=async()=>{};h.isPeriodicNoteTemplaterAvailable=()=>false;
 h.hasTemplatedFileTaskIdentity=()=>false;h.buildOperonTemplatePlaceholderContext=()=>({});h.resolveOperonTemplatePlaceholdersInContent=c=>c;
 h.resolveTemplatedFileTaskContent=content=>content.replace('---\\n','---\\noperonId: par0001\\n');
 h.loadParsedFrontmatterDocument=async file=>({managedFieldValues:{operonId:contents.get(file.path)?.match(/operonId: (\\w+)/)?.[1]||''},tags:[]});
 h.storage={periodicNoteContainers:{register:async entry=>{events.push(['register',entry]);return {status:'committed'};}}};
 h.indexer={scheduleReindex:p=>events.push(['index',p]),getAllTasks:()=>[]};
 h.indexer.getFileTaskByPath=p=>contents.get(p)?.includes('operonId: par0001')?{operonId:'par0001',primary:{filePath:p},fieldValues:{operonId:'par0001'},tags:[]}:null;
 h.indexer.hasDuplicateOperonIdConflict=()=>false;h.indexer.reindexFilePath=async()=>{};
 h.settings.inlineTaskSaveMode=kind+'-notes';
 h.resolveTaskCreatorScheduledPeriodicParent=async()=>({attempted:false});h.isExcalidrawTaskSource=()=>false;
 h.showPeriodicNoteCreationError=(_kind,error)=>events.push(['error',error.code]);
 h.validateDependencyDraftOrShow=()=>true;h.suppressRawTaskCreationNotice=()=>{};
 // Serialization has separate domain tests; the bridge must pass through the selected inline fields.
 h.buildTaskCreatorInlineTaskLine=(draft,_file,_line,inherited)=>{h.inherited=inherited;return {operonId:'new0001',fieldValues:draft.fieldValues,
  taskLine:'- [ ] '+draft.description+' {{priority:: '+draft.fieldValues.priority+'}}'};};
 h.writePreparedCreatorInline=async(_draft,f,before,after,guard)=>{if(!guard())return false;assert.equal(contents.get(f.path),before);contents.set(f.path,after);events.push(['inline',f.path]);return true;};
 return {h,files,contents,events,add};
}
const capturedAt = '2026-12-23T12:00:00.000Z';
const scheduled = value => ({kind:'date',field:'dateScheduled',value});
const starts = value => ({kind:'datetime',field:'datetimeStart',value});
async function preview(f, items, parent = null) {
 const {h,contents,events}=f;
 const catalog=buildLivePropertyCatalogV1(h.settings);
 assert.ok(catalog.ok);
 let next=0;
 const spec={operation:'create',items:items.map((item,i)=>({
  itemRef:'item'+i,description:'Capture '+i,target:{mode:'configured-default'},fields:[],...item,
 }))};
 const before=structuredClone(spec);
 const result=await prepareRuntimeTaskCreationV1('test',spec,{
  settings:()=>h.settings, listOperonIds:()=>new Set(parent?[parent.operonId]:[]),listDependencyGraphTasks:()=>[],
  getExistingTask:id=>parent?.operonId===id ? parent : null,
  readSource:async filePath=>{events.push(['snapshot',filePath]);return {filePath,content:contents.get(filePath)??null};},
  resolveConfiguredInlineTarget:h.createAgentRuntimeInlineTargetResolver(capturedAt),
  resolveConfiguredFilePath:(...args)=>h.resolveAgentRuntimeFileCreationPath(...args),
  readTemplate:async()=>null, creationFieldCatalog:()=>catalog.value.fields,resolveCoreTemplateVariables:content=>content,
  generateOperonId:()=> 'new000'+(++next),now:()=>toLocalDatetime(new Date(capturedAt)),
 });
 assert.deepEqual(spec,before);
 return result;
}
test('Plain create uses the configured weekly note and day without inferring a parent or reading twice',async()=>{
 const f=setup('weekly','Missing',false,true);
 f.h.settings.dailyNoteFormat='YYYY-MM-DD';
 const path='Weekly/2026-W52.md', before='---\\noperonId: par0001\\n---\\n## [[2026-12-23]]\\n\\n## Next\\n';
 f.add(path,before);
 const result=await preview(f,[{fields:[scheduled('2026-12-23'),starts('2026-12-23T19:00:00')]},{fields:[scheduled('2026-12-24')]}]);
 assert.ok(result.ok,result.reason);
 const [group]=result.plan.sourceGroups;
 assert.equal(group.filePath,path);
 assert.ok(group.resultingContent.indexOf('Capture 0')>before.indexOf('## [['));
 assert.ok(group.resultingContent.indexOf('Capture 0')<group.resultingContent.indexOf('## Next'));
 assert.ok(group.resultingContent.includes('## [[2026-12-24]]'));
 assert.doesNotMatch(group.resultingContent,/parentTask/);
 assert.equal(f.contents.get(path),before);
 assert.deepEqual(f.events,[['snapshot',path]]);
});
test('Configured periodic dates prefer scheduled, then local start, then preview day',async()=>{
 const f=setup('weekly','');
 Object.assign(f.h.settings,{calendarWeekStart:'sunday',dailyNoteFormat:'YYYY-MM-DD'});
 const resolve=f.h.createAgentRuntimeInlineTargetResolver(capturedAt);
 const target=fields=>resolve(null,fields);
 const start=starts('2027-01-03T23:30:00');
 assert.equal((await target([start,scheduled('2026-12-31')])).filePath,'Weekly/2026-W53.md');
 const nextWeek=await target([start]);
 assert.equal(nextWeek.filePath,'Weekly/2027-W01.md');
 assert.equal(nextWeek.placement.heading,'## [[2027-01-03]]');
 assert.equal((await target([])).placement.heading,'## [['+toLocalDatetime(new Date(capturedAt)).slice(0,10)+']]');
});
for(const core of [false,true]) test('Configured Daily uses the routed day for path and defaults, Core='+core,async()=>{
 const f=setup('daily','',core);
 Object.assign(f.h.settings,{dailyNoteFormat:'YYYY-MM-DD',inlineTaskDailyNoteAddStartDate:true,inlineTaskDailyNoteAddScheduledDate:true});
 f.h.app.core={folder:'Core',format:'YYYY/MM/DD',template:''};
 const target=await f.h.createAgentRuntimeInlineTargetResolver(capturedAt)(null,[scheduled('2027-02-01')]);
 assert.equal(target.filePath,core?'Core/2027/02/01.md':'Daily/2027-02-01.md');
 assert.equal(target.defaultFields.dateStarted,'2027-02-01');
 assert.equal(target.defaultFields.dateScheduled,'2027-02-01');
 assert.equal(target.placement.headingKeyword,'Tasks');
});
test('Missing File Task notes use the explicit periodic path, while ordinary notes can be planned directly',async()=>{
 for(const kind of ['daily','weekly']){
  const f=setup(kind,'',false,true);
  const blocked=await preview(f,[{}]);
  assert.equal(blocked.ok,false);
  assert.ok(blocked.reason.includes('--periodic-note '+kind),blocked.reason);
  f.h.settings[kind==='daily'?'createDailyNotesAsOperonTask':'createWeeklyNotesAsOperonTask']=false;
  const ordinary=await preview(f,[{}]);
  assert.ok(ordinary.ok,ordinary.reason);
  assert.equal(ordinary.plan.sourceGroups[0].expectedContent,null);
  assert.ok(f.events.every(([event])=>event==='snapshot'));
 }
});
test('Inline children in a new File Task follow its final folder and share its only source read',async()=>{
 const f=setup('weekly','');
 Object.assign(f.h.settings,{fileTasksFolder:'Parents',inlineTaskParentFileTargetMode:'inside-parent-file',inlineTaskParentInlineTargetMode:'below-parent'});
 const result=await preview(f,[
  {description:'Parent',target:{mode:'configured-default',representation:'file'}},
  {description:'Child',parent:{kind:'created',itemRef:'item0'}},
  {description:'Grandchild',parent:{kind:'created',itemRef:'item1'}},
 ]);
 assert.ok(result.ok,result.reason);
 assert.deepEqual(result.plan.tasks.map(task=>task.filePath),Array(3).fill('Parents/Parent.md'));
 assert.deepEqual(f.events,[['snapshot','Parents/Parent.md']]);
 assert.equal(result.plan.sourceGroups.length,1);
 assert.ok(result.plan.sourceGroups[0].resultingContent.includes('Grandchild'));
});
test('Unsafe File Task names remain correctable input errors',async()=>{
 const f=setup('weekly','');
 const result=await preview(f,[{description:'?',target:{mode:'configured-default',representation:'file'}}]);
 assert.equal(result.ok,false);
 assert.equal(result.code,'invalid-request');
 assert.deepEqual(f.events,[]);
});
test('Core Daily settings are read once per preparation and refreshed between previews',async()=>{
 for(const kind of ['daily','weekly','specific-file']){
  const f=setup('daily','',true);
  Object.assign(f.h.settings,{inlineTaskSaveMode:kind==='specific-file'?kind:kind+'-notes',inlineTaskSpecificFileHeading:'',inlineTaskTargetFile:'Inbox.md'});
  f.h.app.coreReads=0;
  const items=['2026-12-22','2026-12-23'].map(day=>({fields:[scheduled(day)]}));
  for(const format of ['YYYY-MM-DD','YYYY/MM/DD']){
   f.h.app.core.format=format;
   const result=await preview(f,items);
   assert.ok(result.ok,result.reason);
   const group=result.plan.sourceGroups[0];
   assert.ok((kind==='daily'?group.filePath:group.resultingContent).includes(format==='YYYY-MM-DD'?'2026-12':'2026/12'));
  }
  assert.equal(f.h.app.coreReads,2,kind);
 }
});
test('Active file and Ask require a target, explicit file and line bypass all configured modes',async()=>{
 for(const mode of ['active-file','ask-every-time','weekly-notes']){
  const f=setup('weekly','');
  Object.assign(f.h.settings,{inlineTaskSaveMode:mode,manageWeeklyNotesWithOperon:false});
  const blocked=await preview(f,[{}]);
  assert.equal(blocked.ok,false);
  assert.match(blocked.reason,mode==='weekly-notes'?/unavailable/:/explicit path/);
  assert.deepEqual(f.events,[]);
  f.add('Chosen.md','# Heading\\n\\nAfter\\n');
  const exact=await preview(f,[{target:{representation:'inline',mode:'exact-path',filePath:'Chosen.md',lineNumber:1}}]);
  assert.ok(exact.ok,exact.reason);
  const [group]=exact.plan.sourceGroups;
  assert.equal(group.filePath,'Chosen.md');
  assert.ok(group.resultingContent.indexOf('Capture 0')<group.resultingContent.indexOf('After'));
 }
});
test('Only unavailable Daily providers use the configured specific file fallback',async()=>{
 const f=setup('daily','',true);
 f.h.app.coreEnabled=false;
 f.h.settings.inlineTaskTargetFile='Fallback.md';
 const result=await preview(f,[{}]);
 assert.ok(result.ok,result.reason);
 assert.equal(result.plan.tasks[0].filePath,'Fallback.md');
 Object.assign(f.h.settings,{manageDailyNotesWithOperon:true,dailyNoteFolder:'../Unsafe'});
 assert.equal((await preview(f,[{}])).ok,false);
 assert.deepEqual(f.events,[['snapshot','Fallback.md']]);
});
test('Explicit parents select their own location or stay linked at the default destination',async()=>{
 for(const representation of ['file','inline']){
  const f=setup('weekly','',false,true);
  const parent={representation,operonId:'dad0001',filePath:'Parent.md',duplicate:false,fieldValues:{},lineNumber:0,tags:[]};
  const item={parent:{kind:'existing',operonId:parent.operonId}};
  f.add('Parent.md',representation==='file'?'---\\noperonId: dad0001\\n---\\nParent\\n':'- [ ] Parent {{operonId:: dad0001}}\\nAfter\\n');
  Object.assign(f.h.settings,{inlineTaskParentFileTargetMode:'inside-parent-file',inlineTaskParentInlineTargetMode:'below-parent',inlineTaskParentFileHeadingKeyword:'Children'});
  const inside=await preview(f,[item],parent);
  assert.ok(inside.ok,inside.reason);
  const [group]=inside.plan.sourceGroups;
  assert.equal(group.filePath,parent.filePath);
  if(representation==='inline')assert.ok(group.resultingContent.indexOf('Capture 0')<group.resultingContent.indexOf('After'));
  else assert.ok(group.resultingContent.includes('## Children'));
  Object.assign(f.h.settings,{inlineTaskParentFileTargetMode:'default',inlineTaskParentInlineTargetMode:'default'});
  const missing=await preview(f,[item],parent);
  assert.equal(missing.ok,false);
  assert.match(missing.reason,/keep the specified parent/);
  assert.doesNotMatch(missing.reason,/--periodic-note/);
  f.add('Weekly/2026-W52.md','---\\noperonId: par0001\\n---\\n');
  const linked=await preview(f,[item],parent);
  assert.ok(linked.ok,linked.reason);
  assert.equal(linked.plan.tasks[0].filePath,'Weekly/2026-W52.md');
  assert.equal(linked.createEffects[0].resolvedParentOperonId,parent.operonId);
 }
});
test('File Task defaults use final pipeline, parent, configured folder, then root. Exact paths win',async()=>{
 const f=setup('weekly','');
 const settings=f.h.settings;
 Object.assign(settings,{taskCreatorDefaultToFileTask:true,fileTasksFolder:'All',fileTaskPipelineLocations:[{pipelineId:'pl_project',folder:'Project'}]});
 let resolutions=0;
 const resolve=f.h.resolveAgentRuntimeFileCreationPath.bind(f.h);
 f.h.resolveAgentRuntimeFileCreationPath=(...args)=>{resolutions++;return resolve(...args);};
 const result=await preview(f,[{statusId:'st_project_planned'}]);
 assert.ok(result.ok,result.reason);
 assert.equal(result.plan.tasks[0].filePath,'Project/Capture 0.md');
 assert.equal(resolutions,1);
 const exact=await preview(f,[{statusId:'st_project_planned',target:{mode:'exact-path',representation:'file',filePath:'Other/Capture 0.md'}}]);
 assert.ok(exact.ok,exact.reason);
 assert.equal(exact.plan.tasks[0].filePath,'Other/Capture 0.md');
 for(const representation of ['file','inline']){
  const field=representation==='file'?'fileTaskParentFileTargetMode':'fileTaskParentInlineTargetMode';
  const parent={filePath:'Parents/P.md',representation};
  settings[field]='same-folder';
  assert.equal(await resolve('Test',parent,{status:'Project.Planned'}),'Project/Test.md');
  assert.equal(await resolve('Test',parent,{}),'Parents/Test.md');
  settings[field]='default';
  assert.equal(await resolve('Test',parent,{}),'All/Test.md');
 }
 settings.fileTasksFolder='';
 assert.equal(await resolve('Test',null),'Test.md');
});
test('Weekly creation honors non-Monday formats and can reuse a legacy row without changing its day heading',async()=>{
 const f=setup('weekly','');
 Object.assign(f.h.settings,{calendarWeekStart:'saturday',dailyNoteFormat:'YYYY-MM-DD',weeklyNoteFormat:'YYYY-MM-DD'});
 const items=[{fields:[scheduled('2027-01-03')]}];
 const current=await preview(f,items);
 assert.ok(current.ok,current.reason);
 assert.equal(current.plan.tasks[0].filePath,'Weekly/2027-01-02.md');
 f.add('Weekly/2027-01-04.md','# Existing\\n');
 const legacy=await preview(f,items);
 assert.ok(legacy.ok,legacy.reason);
 assert.equal(legacy.plan.tasks[0].filePath,'Weekly/2027-01-04.md');
 assert.ok(legacy.plan.sourceGroups[0].resultingContent.includes('## [[2027-01-03]]'));
});
test('Absent templated and custom-week targets name the intended path before suggesting a periodic preview',async()=>{
 const f=setup('weekly','Templates/Note.md');
 f.h.settings.calendarWeekStart='sunday';
 const result=await preview(f,[{fields:[scheduled('2027-01-03')]}]);
 assert.equal(result.ok,false);
 assert.match(result.reason,/2027-W01.md.*preview --periodic-note weekly.*verify/);
 assert.deepEqual(f.events,[['snapshot','Weekly/2027-W01.md']]);
});
const draft=()=>({description:'Captured',fieldValues:{priority:'A'},tags:[]});
for (const [keyword,coreEnabled,headings,expected] of [
 ['Minor Tasks',true,['~~~','## Minor Tasks','~~~','### My Minor Tasks','## More Minor Tasks'],'### My Minor Tasks'],
 ['New items',true,['# Inbox'],'## New items'],
 ['',true,['# Inbox'],'## [[2026/10/2026-10-13]]'],
 ['',false,['# Inbox'],'## [[2026-10-13]]'],
]) {
 test('Specific File placement in Creator and Runtime: '+expected,async()=>{
  const f=setup('weekly','');
  Object.assign(f.h.settings,{inlineTaskSaveMode:'specific-file',inlineTaskTargetFile:'Inbox.md',inlineTaskHeading:'New Todo',
   inlineTaskSpecificFileHeading:keyword,inlineTaskDailyNoteAddScheduledDate:false});
  f.h.resolveEffectiveInlineTaskSaveMode=()=>f.h.settings.inlineTaskSaveMode;
  f.h.app.coreEnabled=coreEnabled;
  f.h.app.core.format='YYYY/MM/YYYY-MM-DD';
  f.add('Inbox.md',headings.join('\\n')+'\\n');
  const target=await f.h.createAgentRuntimeInlineTargetResolver()(null,[]);
  assert.deepEqual(target,{filePath:'Inbox.md',placement:keyword?{kind:'under-heading',headingKeyword:keyword}:{kind:'under-exact-heading',heading:expected}});
  for(let i=0;i<2;i++) assert.equal((await f.h.insertTaskCreatorInlineTaskUsingDefaultTarget(draft())).kind,'created');
  const content=f.contents.get('Inbox.md');
  assert.ok(content.includes(expected+'\\n- [ ] Captured'));
  assert.equal(content.split('\\n').filter(line=>line===expected).length,1);
  assert.equal(content.includes('## New Todo'),false);
 });
}
test('Sunday UI routing shares a week across Sunday, Monday and Thursday and across ISO year boundaries',async()=>{
 const f=setup('weekly','Templates/Note');
 f.h.settings.calendarWeekStart='sunday';
 for(const [date,path,anchor] of [
  ['2026-11-22','2026-W48','2026-11-22'],['2026-11-23','2026-W48','2026-11-22'],
  ['2026-11-26','2026-W48','2026-11-22'],['2027-01-02','2026-W53','2026-12-27'],
  ['2027-01-03','2027-W01','2027-01-03']]){
  const result=await f.h.resolveOrCreatePeriodicNoteResult('weekly',date);
  assert.equal(result.file.path,'Weekly/'+path+'.md');
  assert.equal(result.dateKey,anchor);assert.ok(f.contents.get(result.file.path).includes(anchor));
 }
 assert.equal(f.events.filter(e=>e[0]==='create').length,3);
 for(const format of ['GGGGG-[W]WW-W-Wo-GG','ggggg-[w]ww-w-wo-gg']){
  assert.equal(formatPeriodicNoteTitleFromDateKey('weekly','2026-11-22',format,'sunday'),moment('2026-11-23').format(format));
 }
 assert.equal(formatPeriodicNoteTitleFromDateKey('weekly','2027-01-03','YYYY-MM-DD [W]WW GGGG','sunday'),'2027-01-03 W01 2027');
 f.h.settings.weeklyNoteFormat='gggg-[W]ww';
 const local=await f.h.resolveOrCreatePeriodicNoteResult('weekly','2026-12-27');
 assert.equal(local.file.path,'Weekly/'+moment('2026-12-28').format('gggg-[W]ww')+'.md');
});
test('Saturday UI opens one weekly note across Saturday–Friday and preserves typed Monday routing', async () => {
 const f = setup('weekly', 'Templates/Note');
 f.h.settings.calendarWeekStart = 'saturday';
 for (const [date, anchor, title] of [
  ['2026-12-26','2026-12-26','2026-W53'], ['2027-01-01','2026-12-26','2026-W53'],
  ['2027-01-02','2027-01-02','2027-W01'], ['2027-01-03','2027-01-02','2027-W01'],
  ['2027-01-04','2027-01-02','2027-W01'], ['2027-01-05','2027-01-02','2027-W01'],
  ['2027-01-06','2027-01-02','2027-W01'], ['2027-01-07','2027-01-02','2027-W01'],
  ['2027-01-08','2027-01-02','2027-W01'],
 ]) {
  const result = await f.h.resolveOrCreatePeriodicNoteResult('weekly', date);
  assert.equal(result.file.path, 'Weekly/' + title + '.md');
  assert.equal(result.dateKey, anchor);
 }
 assert.equal(f.events.filter(e => e[0] === 'create').length, 2);
 const effective = await f.h.resolveEffectivePeriodicNoteConfig('weekly');
 const runtime = await f.h.getPeriodicNoteService().getOrCreate({ kind: 'weekly', dateKey: '2027-01-02', config: effective.config });
 assert.equal(runtime.path, 'Weekly/2026-W53.md');
 assert.equal(runtime.dateKey, '2026-12-28');
});

test('Saturday date-named weeks reuse Monday files and register Saturday File Tasks by their row Monday', async () => {
 const f = setup('weekly', 'Templates/Note');
 Object.assign(f.h.settings, { calendarWeekStart: 'saturday', weeklyNoteFormat: 'YYYY-MM-DD' });
 f.h.hasTemplatedFileTaskIdentity = () => true;
 f.add('Weekly/2027-01-04.md', 'old Monday');
 assert.equal((await f.h.resolveOrCreatePeriodicNoteResult('weekly', '2027-01-02')).file.path, 'Weekly/2027-01-04.md');
 assert.equal(f.events.filter(e => e[0] === 'create').length, 0);
 const next = await f.h.resolveOrCreatePeriodicNoteResult('weekly', '2027-01-15');
 assert.equal(next.file.path, 'Weekly/2027-01-09.md');
 const [, entry] = f.events.find(e => e[0] === 'register');
 assert.equal(entry.anchorDateKey, '2027-01-11');
 assert.equal(entry.lastKnownPath, next.file.path);
});

test('Thursday capture retains its own linked heading and Sunday file-task parent; service callers default to ISO Monday',async()=>{
 const f=setup('weekly','Templates/Note',false,true);
 f.h.settings.calendarWeekStart='sunday';
 f.h.settings.dailyNoteFormat='YYYY-MM-DD';
 const result=await f.h.insertTaskCreatorInlineTaskUsingDefaultTarget(draft(),{targetDateKey:'2026-11-26'});
 assert.equal(result.kind,'created');
 assert.equal(result.result.filePath,'Weekly/2026-W48.md');
 assert.ok(f.contents.get(result.result.filePath).includes('## [[2026-11-26]]\\n- [ ] Captured'));
 assert.equal(f.h.inherited.parentTask,'par0001');
 const resolution=await f.h.resolveEffectivePeriodicNoteConfig('weekly');
 const runtime=await f.h.getPeriodicNoteService().getOrCreate({kind:'weekly',dateKey:'2026-11-22',config:resolution.config});
 assert.equal(runtime.path,'Weekly/2026-W47.md');
 assert.equal(runtime.dateKey,'2026-11-16');
});
test('Sunday File Tasks created by a template retain a stable registry identity with automatic parenting off',async()=>{
 const f=setup('weekly','Templates/Note');
 f.h.settings.weeklyNoteFormat='YYYY-MM-DD';
 f.h.settings.calendarWeekStart='sunday';
 f.h.hasTemplatedFileTaskIdentity=()=>true;
 const result=await f.h.resolveOrCreatePeriodicNoteResult('weekly','2026-11-22');
 assert.equal(result.file.path,'Weekly/2026-11-22.md');
 const [,entry]=f.events.find(event=>event[0]==='register');
 assert.equal(entry.anchorDateKey,'2026-11-23');
 assert.equal(entry.lastKnownPath,result.file.path);
 assert.equal(await f.h.resolvePeriodicNoteFileTaskContainer(result),null);
});
test('date-named UI weeks prefer Sunday and reuse an existing Monday note without rewriting it',async()=>{
 const f=setup('weekly','');f.h.settings.calendarWeekStart='sunday';f.h.settings.weeklyNoteFormat='YYYY-MM-DD';
 const open=date=>f.h.resolveOrCreatePeriodicNoteResult('weekly',date);
 f.add('Weekly/2026-11-23.md','old');
 assert.equal((await open('2026-11-22')).file.path,'Weekly/2026-11-23.md');
 const vanished=await f.h.resolveOrCreatePeriodicNoteResult('weekly','2026-11-22',undefined,()=>{
  f.files.delete('Weekly/2026-11-23.md');return true;
 });
 assert.equal(vanished.file,null);
 assert.equal(f.events.filter(e=>e[0]==='create').length,0);
 f.add('Weekly/2026-11-23.md','old');
 f.add('Weekly/2026-11-22.md','new');
 assert.equal((await open('2026-11-26')).file.path,'Weekly/2026-11-22.md');
 assert.equal(f.contents.get('Weekly/2026-11-23.md'),'old');
 const [sun,mon]=await Promise.all([open('2026-11-29'),open('2026-11-30')]);
 assert.equal(sun.file.path,'Weekly/2026-11-29.md');assert.equal(mon.file.path,sun.file.path);
 assert.equal(f.events.filter(e=>e[0]==='create').length,1);
});
for(const kind of ['daily','weekly'])for(const template of ['','Templates/Note','Templates/Note.md','Note'])for(const core of kind==='daily'?[false,true]:[false]){
 test(kind+' first and next inline creation: '+(template||'no template')+(core?' Core':''),async()=>{
  moment.locale('de');const f=setup(kind,template,core);
  const first=await f.h.insertTaskCreatorInlineTaskUsingDefaultTarget(draft());assert.equal(first.kind,'created');
  const p=first.result.filePath,c=f.contents.get(p);assert.equal(f.events.filter(e=>e[0]==='create').length,1);
  if(template){assert.ok(c.startsWith('---\\nexample: |\\n  ## Tasks\\n---\\n'));assert.ok(c.includes('~~~md\\n## Tasks\\n~~~'));assert.ok(!c.includes('{{title}}'));}
  assert.ok(c.includes('- [ ] Captured {{priority:: A}}'));assert.equal(c.split('\\n')[first.result.lineNumber],'- [ ] Captured {{priority:: A}}');
  if(kind==='weekly')assert.ok(c.includes('## [[2026/10-Oktober/2026-10-13 Di.]]\\n- [ ]'));
  else assert.equal(p,'Daily/2026/10-Oktober/2026-10-13 Di..md');
  f.files.delete('Templates/Note.md');const reads=f.events.filter(e=>e[0]==='read'&&e[1]==='Templates/Note.md').length;
  assert.equal((await f.h.insertTaskCreatorInlineTaskUsingDefaultTarget(draft())).kind,'created');
  assert.equal(f.events.filter(e=>e[0]==='create').length,1);assert.equal(f.events.filter(e=>e[0]==='inline').length,2);
  assert.equal(f.events.filter(e=>e[0]==='read'&&e[1]==='Templates/Note.md').length,reads);
 });
}
for(const kind of ['daily','weekly']){
 test(kind+' first inline creation retains the opt-in periodic File Task parent',async()=>{
  const f=setup(kind,'Note',false,true);const result=await f.h.insertTaskCreatorInlineTaskUsingDefaultTarget(draft());
  assert.equal(result.kind,'created');assert.equal(f.h.inherited.parentTask,'par0001');
  assert.ok(f.contents.get(result.result.filePath).startsWith('---\\noperonId: par0001\\n'));
  assert.equal(f.events.filter(e=>e[0]==='create').length,1);assert.equal(f.events.filter(e=>e[0]==='inline').length,1);
 });
 test(kind+' missing/unsafe template fails without note or inline writes',async()=>{
  for(const ref of ['Missing','../Templates/Note']){const f=setup(kind,ref);assert.equal((await f.h.insertTaskCreatorInlineTaskUsingDefaultTarget(draft())).kind,'failed');
   assert.equal(f.events.filter(e=>e[0]==='create'||e[0]==='inline').length,0);}
 });
 test(kind+' direct command creates only its note; management gate stays intact',async()=>{
  const f=setup(kind,'Note');await f.h.handleCreatePeriodicNoteCommand(kind);
  assert.equal(f.events.filter(e=>e[0]==='create').length,1);assert.equal(f.events.filter(e=>e[0]==='open').length,1);assert.equal(f.events.filter(e=>e[0]==='inline').length,0);
  const disabled=setup(kind,'Note',true);disabled.h.settings.manageWeeklyNotesWithOperon=false;await disabled.h.handleCreatePeriodicNoteCommand(kind);assert.equal(disabled.events.length,0);
 });
 test(kind+' guard denial does not insert; a successfully created note is preserved',async()=>{
  const f=setup(kind,'Note');const result=await f.h.insertTaskCreatorInlineTaskUsingDefaultTarget(draft(),{canCommit:()=>!f.events.some(e=>e[0]==='create')});
  assert.equal(result.kind,'failed');assert.equal(f.events.filter(e=>e[0]==='create').length,1);assert.equal(f.events.filter(e=>e[0]==='inline').length,0);
  const denied=setup(kind,'Note');assert.equal((await denied.h.insertTaskCreatorInlineTaskUsingDefaultTarget(draft(),{canCommit:()=>false})).kind,'failed');assert.equal(denied.events.length,0);
 });
 test(kind+' Mini Calendar cancellation suppresses clean errors but retains recovery notices',async()=>{
  for(const recoveryRequired of [false,true]){
   const f=setup(kind,'');let current=true;
   f.h.getPeriodicNoteService=()=>({prepare:async()=>({status:'prepared',plan:{}}),commit:async()=>{
    current=false;return {ok:false,error:{code:'invalid-target',message:'cancelled',recoveryRequired}};
   }});
   await f.h.resolveOrCreatePeriodicNoteResult(kind,localToday(),undefined,()=>current,undefined,()=>current);
   assert.equal(f.events.filter(e=>e[0]==='error').length,recoveryRequired?1:0);
   assert.equal(f.events.filter(e=>e[0]==='create').length,0);
  }
 });
 test(kind+' unsafe existing heading target stays byte-for-byte unchanged',async()=>{
  const f=setup(kind,'Missing');const resolved=await f.h.resolveEffectivePeriodicNoteConfig(kind);const p=resolvePeriodicNotePathFromDateKey(kind,localToday(),resolved.config);
  for(const original of ['---\\nexample: value','~~~md\\n## Tasks']){f.add(p,original);
   await assert.rejects(f.h.insertTaskCreatorInlineTaskUsingDefaultTarget(draft()),UnsafeMarkdownHeadingInsertionError);assert.equal(f.contents.get(p),original);}
  assert.equal(f.events.filter(e=>e[0]==='create'||e[0]==='inline').length,0);
 });
}
`;
const dir = await mkdtemp(path.join(tmpdir(), 'operon-periodic-first-'));
try {
 const outfile = path.join(dir, 'test.cjs');
 await build({stdin:{contents:input,loader:'ts',resolveDir:process.cwd()},outfile,bundle:true,platform:'node',format:'cjs',logLevel:'silent',plugins:[{
  name:'obsidian',setup(ctx){ctx.onResolve({filter:/^obsidian$/},()=>({path:'obsidian',namespace:'test'}));ctx.onLoad({filter:/.*/,namespace:'test'},()=>({contents:"export { default as moment } from 'moment'; export { parse as parseYaml } from 'yaml';",resolveDir:process.cwd()}));}
 }]});
 const result=spawnSync(process.execPath,['--test',outfile],{stdio:'inherit'});
 if(result.status!==0)process.exitCode=1;
}finally{await rm(dir,{recursive:true,force:true});}
