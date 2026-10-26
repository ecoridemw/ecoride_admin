// Production Promotions/Analytics pages, synthetic HTTP only. No shared draft or export is written outside this fixture.
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import puppeteer from 'puppeteer';

const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
);
const temporary = await mkdtemp(
  path.join(tmpdir(), 'ecoride-promotion-performance-'),
);
const evidence = path.join(
  tmpdir(),
  'ecoride-promotion-performance-qa',
);
await mkdir(evidence, { recursive: true });
const html = `<html><meta name="viewport" content="width=device-width, initial-scale=1"><body><div id="root"></div><script type="module">
import React from 'react';import {createRoot} from 'react-dom/client';import {QueryClient,QueryClientProvider} from '@tanstack/react-query';import {MemoryRouter,Routes,Route,useNavigate,useLocation} from 'react-router-dom';
import Promotions from '/src/pages/services/promotions-page.tsx';import Analytics from '/src/pages/analytics/analytics-page.tsx';import {AuthContext} from '/src/context/auth-context-state.ts';import {AdminDialogProvider} from '/src/context/admin-dialog-context.tsx';import api from '/src/api.ts';import '/src/index.css';
const h=React.createElement,mode=new URLSearchParams(location.search).get('case'),id='11111111-1111-4111-8111-111111111111';window.requests=[];window.drafts={};window.jobs=[];let failed=false;
const fields=[['id','ID','string','',true],['name','Campaign title','string','',false],['code','Code','string'],['activity_at','Activity date','date'],['completed_rides','Completed rides','number','ride'],['cancelled_rides','Cancelled rides','number','ride'],['earnings_mwk','Driver entitlement','number','MWK'],['payouts_mwk','Payouts','number','MWK'],['discount_mwk','Completed promotion discount','number','MWK'],['fare_mwk','Completed gross service fare','number','MWK'],['commission_mwk','Platform commission','number','MWK'],['recorded_subsidy_mwk','Recorded promotion subsidy','number','MWK'],['commission_less_subsidy_mwk','Commission less recorded subsidy, before unrecorded costs','number','MWK'],['financial_snapshot_rides','Snapshot rides','number','ride'],['financial_eligible_rides','Eligible rides','number','ride']].map(([key,label,dataType,unit='',identity=false])=>({key,label,dataType,unit,identity,source:'Synthetic fixture',temporalMeaning:'Frozen completion snapshot for this fixture',filterable:true,groupable:dataType!=='number',aggregations:['none','sum','avg','min','max','count','distinct_count'],grains:['entity','related','summary'],relatedSources:['rides']}));
const catalogue={schemaVersion:1,timeZone:'Africa/Blantyre',timeBuckets:['hour','day','week','month','year'],limits:{maxExportRows:1000000,concurrentExports:2,exportTimeoutMinutes:30,queryTimeoutSeconds:60,maxGraphs:12,maxGraphPoints:1000},datasets:['drivers','riders','rides','promotions','rewards'].map(key=>({key,label:key==='promotions'?'Promotions':key==='drivers'?'Drivers':key,description:'Synthetic',relatedSources:['rides'],fields}))};
const financialDefinition=(promotionId,params={})=>({schemaVersion:1,dataset:'promotions',grain:'entity',period:params.fromUtc||params.toUtc?{preset:'custom',from:params.fromUtc,to:params.toUtc}:{preset:'all'},rideDateBasis:'completion',includeZeroActivity:true,filter:{field:'id',operator:'eq',value:promotionId},columns:['name','code','completed_rides','discount_mwk','commission_mwk','recorded_subsidy_mwk','commission_less_subsidy_mwk','financial_snapshot_rides','financial_eligible_rides'].map(field=>({key:field,field,aggregation:'none'})),groupings:[],formulas:[{key:'coverage_percent',label:'Snapshot coverage (%)',expression:'financial_snapshot_rides / financial_eligible_rides * 100',level:'group'}],visibleColumns:['name','code','completed_rides','discount_mwk','commission_mwk','recorded_subsidy_mwk','commission_less_subsidy_mwk','financial_snapshot_rides','financial_eligible_rides','coverage_percent'],sort:[],graphs:[{key:'promotion_financial_trend',title:'Promotion performance · before unrecorded costs',type:'line',width:'full',groupings:[{key:'day',field:'activity_at',bucket:'day'}],columns:[{key:'commission',field:'commission_mwk',aggregation:'sum'},{key:'subsidy',field:'recorded_subsidy_mwk',aggregation:'sum'},{key:'contribution',field:'commission_less_subsidy_mwk',aggregation:'sum'}],formulas:[]}]});
const cohortFields=[['cohort_riders','Promotion cohort riders'],['cohort_missing_completion_dates','All-time completed promo rides missing completion dates']];
for(const days of [7,30])cohortFields.push(['cohort_mature_'+days+'d','Mature '+days+'-day cohort riders'],['cohort_immature_'+days+'d','Immature '+days+'-day cohort riders'],['cohort_repeat_'+days+'d',days+'-day repeat riders · any completed ride'],['cohort_repeat_with_promo_'+days+'d',days+'-day repeat riders · with a promotion'],['cohort_repeat_without_promo_'+days+'d',days+'-day repeat riders · without a recorded promotion'],['cohort_repeat_unknown_promo_'+days+'d',days+'-day repeat riders · missing promotion identity']);
fields.push(...cohortFields.map(([key,label])=>({key,label,dataType:'number',unit:key==='cohort_missing_completion_dates'?'ride':'rider',identity:false,source:'Synthetic cohort fixture',temporalMeaning:'First qualifying completion in cohort window; mature follow-up only',filterable:true,groupable:false,aggregations:['none','sum'],grains:['entity','related','summary'],relatedSources:['promotion_cohorts']})));
const definition=(promotionId,params={})=>{const value=financialDefinition(promotionId,params);value.columns.push(...cohortFields.map(([field])=>({key:field,field,aggregation:'none'})));value.visibleColumns.push(...cohortFields.map(([key])=>key));for(const days of [7,30]){const formula={key:'repeat_'+days+'d_percent',label:'Observed '+days+'-day repeat rate (%)',expression:'cohort_repeat_'+days+'d / cohort_mature_'+days+'d * 100',level:'group'};value.formulas.push(formula);value.visibleColumns.push(formula.key);}value.graphs.push({key:'promotion_repeat_cohorts',title:'Promotion cohorts · mature and repeat riders',type:'line',width:'full',groupings:[{key:'index_day',field:'activity_at',bucket:'day'}],columns:['mature_7d','repeat_7d','mature_30d','repeat_30d'].map(key=>({key,field:'cohort_'+key,aggregation:'sum'})),formulas:[]});return value;};
api.defaults.adapter=async config=>{window.requests.push({url:config.url,method:config.method,params:config.params,body:config.data?JSON.parse(config.data):null});let data;
 if(config.url.startsWith('/promotions/admin/all'))data=[{id,code:'PERF',title:'Performance offer',description:'Synthetic offer',usageCount:7,discountType:'percentage',discountValue:20,startsAt:'2026-01-01T00:00:00Z',isActive:true,isReferralPromo:false,createdAt:'2026-01-01T00:00:00Z',discountImpactMwk:400}];
 else if(config.url.startsWith('/promotions/admin/stats'))data={mode:mode==='legacy'?'legacy':'completed_impact',dateBasis:'completion',days:30,totalRedemptions:2,totalDiscountMwk:400,completedServiceFareMwk:6000,completedRiderPayableMwk:5600,missingRequiredDateRides:1,missingFareEvidenceRides:0,topPromos:[],dailyUsage:[]};
 else if(config.url==='/admin/analytics/catalogue')data=catalogue;
 else if(config.url==='/admin/analytics/presets/promotion-performance'){if(mode==='preset-error'&&!failed){failed=true;throw {response:{status:503,data:{error:'Synthetic preset unavailable. Please retry.'}}};}data={title:config.params.promotionId===id?'Promotion performance · PERF':'Promotion performance · NEXT',definition:definition(config.params.promotionId,config.params)};}
 else if(config.url==='/admin/analytics/query'){const body=JSON.parse(config.data),draft=window.drafts[body.draftId],row={name:'Performance offer',code:'PERF',completed_rides:2,discount_mwk:400,commission_mwk:200,recorded_subsidy_mwk:600,commission_less_subsidy_mwk:-400,financial_snapshot_rides:2,financial_eligible_rides:2,coverage_percent:100,cohort_riders:4,cohort_missing_completion_dates:1,cohort_mature_7d:3,cohort_immature_7d:1,cohort_repeat_7d:2,cohort_repeat_with_promo_7d:1,cohort_repeat_without_promo_7d:1,cohort_repeat_unknown_promo_7d:0,cohort_mature_30d:2,cohort_immature_30d:2,cohort_repeat_30d:1,cohort_repeat_with_promo_30d:1,cohort_repeat_without_promo_30d:1,cohort_repeat_unknown_promo_30d:1,repeat_7d_percent:66.67,repeat_30d_percent:50,_row_key:draft.payload.filter.value};data={columns:[...draft.payload.columns.map(c=>({...fields.find(f=>f.key===c.field),key:c.key})),...draft.payload.formulas.map(f=>({key:f.key,label:f.label,dataType:'number',unit:'',identity:false}))],rows:[row],total:1,page:1,pageSize:50,period:{from:draft.payload.period.from,to:draft.payload.period.to,timeZone:'Africa/Blantyre'},generatedAt:'2026-10-26T12:00:00Z',warnings:['Commission less recorded subsidy excludes unrecorded provider and operating costs.','Only mature 7/30-day follow-up cohorts enter repeat rates. Campaign cohorts overlap; observed repeat is not causal uplift or profitability.']};}
 else if(config.url==='/admin/analytics/graphs/query'&&JSON.parse(config.data).graphKey==='promotion_repeat_cohorts')data={columns:[{key:'index_day',label:'Cohort index day',dataType:'date',unit:'',identity:false},...['mature_7d','repeat_7d','mature_30d','repeat_30d'].map(key=>({key,label:key,dataType:'number',unit:'rider',identity:false}))],rows:[{index_day:'2026-10-05T00:00:00Z',mature_7d:3,repeat_7d:2,mature_30d:2,repeat_30d:1,_row_key:'2026-10-05'}],total:1,page:1,pageSize:1000,period:{from:'2026-09-30T22:00:00Z',to:'2026-10-31T22:00:00Z',timeZone:'Africa/Blantyre'},generatedAt:'2026-10-26T12:00:00Z',warnings:[]};
 else if(config.url==='/admin/analytics/graphs/query')data={columns:[{key:'day',label:'Day',dataType:'date',unit:'',identity:false},...['commission','subsidy','contribution'].map(key=>({key,label:key,dataType:'number',unit:'MWK',identity:false}))],rows:[{day:'2026-10-26T00:00:00Z',commission:200,subsidy:600,contribution:-400,_row_key:'2026-10-26'}],total:1,page:1,pageSize:1000,period:{from:'2026-09-30T22:00:00Z',to:'2026-10-31T22:00:00Z',timeZone:'Africa/Blantyre'},generatedAt:'2026-10-26T12:00:00Z',warnings:[]};
 else if(config.url==='/admin/analytics/exports'&&config.method==='get')data={items:window.jobs,total:window.jobs.length,page:1,pageSize:50};
 else if(config.url==='/admin/analytics/exports'&&config.method==='post'){const body=JSON.parse(config.data),draft=window.drafts[body.draftId];data={id:'job-'+(window.jobs.length+1),...body,title:draft.title,status:'queued',rowsWritten:0,totalRows:1,createdAt:'2026-10-26T12:00:00Z',persistenceMode:'permanent',effectiveExpiresAt:null,period:{from:draft.payload.period.from,to:draft.payload.period.to,timeZone:'Africa/Blantyre'}};window.jobs.unshift(data);}
 else if(config.url.startsWith('/admin/creation-drafts/')&&config.method==='get')data=[];
 else if(config.url.startsWith('/admin/creation-drafts/')&&config.method==='put'){const body=JSON.parse(config.data),draftId=config.url.split('/').at(-1);data={id:draftId,kind:'analytics',...body,revision:(body.revision??0)+1,createdById:'fixture-admin',updatedById:'fixture-admin',updatedAt:'2026-10-26T12:00:00Z'};window.drafts[draftId]=structuredClone(data);}
 else throw Error('Unexpected synthetic request '+config.method+' '+config.url);
 return {config,data:structuredClone(data),status:200,statusText:'OK',headers:{}};
};function Observer(){const navigate=useNavigate(),location=useLocation();window.navigate=navigate;window.observedRoute=location.pathname+location.search;return null;}
const initial=mode==='preset-error'?'/analytics?preset=promotion-performance&promotionId='+id:'/promotions';const client=new QueryClient({defaultOptions:{queries:{retry:false},mutations:{retry:false}}});createRoot(document.getElementById('root')).render(h(React.StrictMode,null,h(QueryClientProvider,{client},h(AuthContext.Provider,{value:{user:{id:'fixture-admin',role:'admin',adminRole:'super_admin',accountContext:'admin'}}},h(AdminDialogProvider,null,h(MemoryRouter,{initialEntries:[initial]},h(Observer),h(Routes,null,h(Route,{path:'/promotions',element:h(Promotions)}),h(Route,{path:'/analytics',element:h(Analytics)}))))))));
</script></body></html>`;
const server = await createServer({
  root,
  configFile: false,
  cacheDir: path.join(temporary, 'vite'),
  resolve: { alias: { '@': path.join(root, 'src') } },
  plugins: [
    react(),
    {
      name: 'promotion-performance-fixture',
      configureServer(server) {
        server.middlewares.use(
          '/__performance',
          async (req, res) => {
            res.setHeader('Content-Type', 'text/html');
            res.end(
              await server.transformIndexHtml(
                '/__performance',
                html,
              ),
            );
          },
        );
      },
    },
  ],
  server: { host: '127.0.0.1', port: 0 },
});
let browser;
const errors = [];
try {
  await server.listen();
  const base = server.resolvedUrls.local[0];
  browser = await puppeteer.launch({ headless: true });
  const page = await browser.newPage();
  page.on('pageerror', (e) => {
    errors.push(e.message);
    console.error('Browser fixture error:', e.message);
  });
  await page.setRequestInterception(true);
  page.on('request', (r) =>
    new URL(r.url()).origin === new URL(base).origin
      ? r.continue()
      : r.abort(),
  );
  const click = async (text) => {
    await page.waitForFunction(
      (text) =>
        [...document.querySelectorAll('button')].some(
          (b) =>
            (b.textContent.trim() === text ||
              b.getAttribute('aria-label') === text) &&
            !b.disabled &&
            b.getClientRects().length,
        ),
      {},
      text,
    );
    await page.evaluate(
      (text) =>
        [...document.querySelectorAll('button')]
          .filter(
            (b) =>
              (b.textContent.trim() === text ||
                b.getAttribute('aria-label') === text) &&
              !b.disabled &&
              b.getClientRects().length,
          )
          .at(-1)
          .click(),
      text,
    );
  };
  const metric = (label) =>
    page.evaluate(
      (label) =>
        [
          ...document.querySelectorAll(
            '[data-tour="page-metrics"] span',
          ),
        ].find((e) => e.textContent === label)
          ?.previousElementSibling?.textContent,
      label,
    );
  const title = () =>
    page.$$eval(
      'input',
      (fields) =>
        fields.find(
          (e) => e.placeholder === 'Name this report',
        )?.value,
    );
  const visit = async (mode) => {
    await page.goto(base + '__performance?case=' + mode);
    await page.waitForFunction(() =>
      Array.isArray(window.requests),
    );
  };
  await visit('flow');
  await page.waitForFunction(() =>
    /MWK\s*400/.test(document.body.innerText),
  );
  assert.equal(
    await metric('Lifetime allowance uses'),
    '7',
  );
  assert.equal(await metric('Completed promo rides'), '2');
  const stats = await page.evaluate(() =>
    window.requests.find((r) =>
      r.url.startsWith('/promotions/admin/stats'),
    ),
  );
  assert.equal(stats.params.mode, 'completed_impact');
  assert.equal(stats.params.dateBasis, 'completion');
  assert.ok(stats.params.fromUtc.endsWith('Z'));
  assert.ok(stats.params.toUtc.endsWith('Z'));
  await click('More actions');
  await click('Open performance report');
  await page.waitForFunction(() =>
    [...document.querySelectorAll('input')].some(
      (e) => e.value === 'Promotion performance · PERF',
    ),
  );
  assert.equal(
    (
      await page.evaluate(() =>
        window.requests.filter((r) => r.method !== 'get'),
      )
    ).length,
    0,
    'Opening the preset wrote a draft',
  );
  await click('Save draft');
  await page.waitForFunction(
    () => Object.keys(window.drafts).length === 1,
  );
  const first = await page.evaluate(
    () => Object.values(window.drafts)[0],
  );
  assert.equal(
    first.payload.filter.value,
    '11111111-1111-4111-8111-111111111111',
  );
  assert.equal(first.revision, 1);
  assert.equal(
    first.payload.period.from,
    stats.params.fromUtc,
  );
  assert.equal(first.payload.period.to, stats.params.toUtc);
  assert.ok(
    first.payload.columns.some(
      (column) => column.field === 'cohort_mature_30d',
    ),
  );
  assert.ok(
    first.payload.formulas.some(
      (formula) => formula.key === 'repeat_7d_percent',
    ),
  );
  await click('Generate preview');
  await page.waitForSelector('#table-analytics-preview');
  assert.match(
    await page.$eval(
      '#table-analytics-preview',
      (e) => e.innerText,
    ),
    /[-−].*400/,
  );
  await page.waitForSelector('.recharts-wrapper');
  assert.match(
    await page.$eval(
      '#table-analytics-preview',
      (e) => e.innerText,
    ),
    /Mature 7-day cohort riders/,
  );
  assert.match(
    await page.$eval(
      '#table-analytics-preview',
      (e) => e.innerText,
    ),
    /66\.67/,
  );
  await page.waitForFunction(() =>
    window.requests.some(
      (request) =>
        request.url === '/admin/analytics/graphs/query' &&
        request.body.graphKey ===
          'promotion_repeat_cohorts',
    ),
  );
  await page.screenshot({
    path: path.join(
      evidence,
      'promotion-repeat-preview-1024.png',
    ),
    fullPage: true,
  });
  for (const [label, format] of [
    ['Export CSV', 'csv'],
    ['Export XLSX', 'xlsx'],
  ]) {
    await click(label);
    await page.waitForSelector('#table-analytics-exports');
    const request = await page.evaluate(() =>
      window.requests
        .filter(
          (r) =>
            r.url === '/admin/analytics/exports' &&
            r.method === 'post',
        )
        .at(-1),
    );
    assert.equal(request.body.draftId, first.id);
    assert.equal(request.body.revision, 1);
    assert.equal(request.body.format, format);
    await click('Analytics');
    await page.waitForSelector(
      'input[placeholder="Name this report"]',
    );
  }
  assert.equal(
    await page.evaluate(
      () => Object.keys(window.drafts).length,
    ),
    1,
  );
  const name = await page.$(
    'input[placeholder="Name this report"]',
  );
  await name.focus();
  await name.evaluate((e) => e.select());
  await page.keyboard.type('Unsaved existing report');
  await page.evaluate(() =>
    window.navigate(
      '/analytics?preset=promotion-performance&promotionId=22222222-2222-4222-8222-222222222222',
    ),
  );
  await page.waitForFunction(() =>
    document.body.innerText.includes(
      'A promotion performance preset is ready.',
    ),
  );
  assert.equal(await title(), 'Unsaved existing report');
  await click('Open performance preset');
  await page.waitForSelector('[role="dialog"]');
  await click('Cancel');
  assert.equal(await title(), 'Unsaved existing report');
  await page.evaluate(() =>
    window.navigate(
      '/analytics?preset=promotion-performance&promotionId=33333333-3333-4333-8333-333333333333',
    ),
  );
  await page.waitForFunction(() =>
    [...document.querySelectorAll('button')].some(
      (b) =>
        b.textContent.trim() === 'Open performance preset',
    ),
  );
  await click('Open performance preset');
  await click('Open preset');
  await page.waitForFunction(() =>
    [...document.querySelectorAll('input')].some(
      (e) => e.value === 'Promotion performance · NEXT',
    ),
  );
  assert.equal(
    (await page.evaluate(() => Object.keys(window.drafts)))
      .length,
    1,
  );
  await click('Save draft');
  await page.waitForFunction(
    () => Object.keys(window.drafts).length === 2,
  );
  const saved = await page.evaluate(() =>
    Object.values(window.drafts),
  );
  assert.equal(
    saved.find((d) => d.id === first.id).title,
    first.title,
  );
  assert.equal(
    saved.find((d) => d.id !== first.id).revision,
    1,
  );
  await visit('preset-error');
  await page.waitForFunction(() =>
    document.body.innerText.includes(
      'Retry performance preset',
    ),
  );
  await click('Retry performance preset');
  await page.waitForFunction(() =>
    [...document.querySelectorAll('input')].some(
      (e) => e.value === 'Promotion performance · PERF',
    ),
  );
  assert.equal(
    (
      await page.evaluate(() =>
        window.requests.filter((r) => r.method !== 'get'),
      )
    ).length,
    0,
  );
  await visit('legacy');
  await page.waitForFunction(() =>
    document.body.innerText.includes(
      'Retry completed impact',
    ),
  );
  assert.equal(await metric('Completed promo rides'), '—');
  for (const width of [1440, 1024, 768, 375])
    for (const dark of [false, true]) {
      await page.setViewport({ width, height: 1000 });
      await visit('flow');
      await page.waitForFunction(() =>
        /MWK\s*400/.test(document.body.innerText),
      );
      await page.evaluate(
        (dark) =>
          document.documentElement.classList.toggle(
            'dark',
            dark,
          ),
        dark,
      );
      const box = await page.$eval(
        '[aria-label="Completed promotion impact"]',
        (e) =>
          e
            .closest('.admin-data-card')
            ?.getBoundingClientRect().width ??
          e.getBoundingClientRect().width,
      );
      assert.ok(box <= width + 1);
      if (width === 1440 || width === 375)
        await page.screenshot({
          path: path.join(
            evidence,
            'promotion-performance-' +
              width +
              '-' +
              (dark ? 'dark' : 'light') +
              '.png',
          ),
        });
    }
  assert.deepEqual(errors, []);
  console.log(
    'Promotion performance browser fixture passed: completed-period semantics, vetted unsaved preset, preserved shared drafts, dirty replacement, retry, legacy fallback, StrictMode and responsive themes.',
  );
} finally {
  if (browser) await browser.close();
  await server.close();
  await rm(temporary, { recursive: true, force: true });
}
