import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');
const compile = (source) => ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
}).outputText;
function moduleExports(source) {
  const exports = {};
  new Function('require', 'exports', compile(source))(require, exports);
  return exports;
}
const formatters = moduleExports(await read('../src/utils/formatters.ts'));
const { DetailItem } = moduleExports(await read('../src/components/detail-item.tsx'));
const source = await read('../src/pages/rides/rides-activity-page.tsx');
const syntax = ts.createSourceFile('page.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const names = ['statusPill', 'estimateTimingLabel', 'EstimateStatusBadges', 'DetailSection', 'EstimateDetailsPanel'];
const functions = names.map((name) => {
  const node = syntax.statements.find((node) => ts.isFunctionDeclaration(node) && node.name?.text === name);
  assert.ok(node, `${name} exists in the actual page`);
  return node.getText(syntax);
}).join('\n');
const components = new Function('require', 'exports', 'DetailItem', ...Object.keys(formatters),
  `${compile(functions)}; return { EstimateStatusBadges, EstimateDetailsPanel, estimateTimingLabel };`)(require, {}, DetailItem, ...Object.values(formatters));
const render = (component, estimate) => renderToStaticMarkup(React.createElement(component, { estimate }));
const estimate = { id: 'estimate', riderId: 'rider', createdAt: '2026-10-07T11:12:50Z', estimatedDistanceMeters: 1569, ecorideFastFare: 8923, nearbyDrivers: [] };
assert.equal(formatters.formatDistance(1569, 2), '1.57 km');
assert.equal(formatters.formatDistance(1569), '1.6 km');
assert.equal(formatters.formatDistance(null, 2), '—');
const legacy = render(components.EstimateDetailsPanel, estimate);
assert.match(legacy, /1\.57 km/);
assert.match(legacy, /Not recorded/);
assert.doesNotMatch(legacy, /For Now|For Later/);
for (const scheduled of [true, false, null]) {
  const audit = { isScheduled: scheduled, scheduledAtUtc: scheduled ? '2026-10-08T12:00:00Z' : null, stops: [], pricingDistanceMeters: 1569, durationSeconds: 300, surgeMultiplier: 1, extraChargesStops: 0, paymentType: 'cash', capturedAtUtc: '2026-10-07T11:12:48Z' };
  const current = { ...estimate, fareAudit: audit };
  const badges = render(components.EstimateStatusBadges, current);
  assert.match(badges, /Estimated/);
  assert.equal(badges.includes('>Schedule<'), scheduled === true);
  const panel = render(components.EstimateDetailsPanel, current);
  assert.match(panel, new RegExp(scheduled == null ? 'Not recorded' : scheduled ? 'For Later' : 'For Now'));
  assert.ok(panel.includes(formatters.formatMoney(0)), 'known zero stop fee remains visible');
  assert.equal(panel.includes('Scheduled Pickup'), scheduled === true);
}
const stopsPanel = render(components.EstimateDetailsPanel, { ...estimate, fareAudit: {
  isScheduled: false, stops: [{ name: 'First stop' }, { name: 'Second stop' }], surgeMultiplier: 1.2, pricingDistanceMeters: 1569,
} });
assert.ok(stopsPanel.indexOf('First stop') < stopsPanel.indexOf('Second stop'));
// The ride identity uses its existing persisted schedule, independent of current status.
assert.match(source, /label="Booking Timing" value=\{ride\.scheduledAt \? 'For Later' : 'For Now'\}/);
console.log('Estimate audit rendering passed: precision, legacy unknown, schedule badge/timing, zero charges and ordered stops.');
