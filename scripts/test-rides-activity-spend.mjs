import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

// Exercise the actual page query without moving page-local logic into shared code.
const pageSource = await readFile(
  new URL('../src/pages/rides/rides-activity-page.tsx', import.meta.url),
  'utf8',
);
const syntax = ts.createSourceFile(
  'rides-activity-page.tsx',
  pageSource,
  ts.ScriptTarget.Latest,
  true,
  ts.ScriptKind.TSX,
);
let queryFunction;
function visit(node) {
  if (
    ts.isVariableDeclaration(node) &&
    node.name.getText(syntax) === 'periodMetricsQuery'
  ) {
    queryFunction = node.initializer.arguments[0].properties.find(
      (property) => property.name?.getText(syntax) === 'queryFn',
    ).initializer;
  }
  ts.forEachChild(node, visit);
}
visit(syntax);
assert.ok(queryFunction, 'period metrics useQuery callback exists');
const queryCode = ts.transpileModule(
  `const query = ${queryFunction.getText(syntax)};`,
  { compilerOptions: { target: ts.ScriptTarget.ES2022 } },
).outputText;
const fareSource = await readFile(
  new URL('../src/utils/ride-fare.ts', import.meta.url),
  'utf8',
);
const fareCode = ts.transpileModule(fareSource, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText;
const exports = {};
new Function('exports', fareCode)(exports);
const signal = new AbortController().signal;
const ride = (status, fare, other = {}) => ({
  activityType: 'ride',
  ride: { status, fare, ...other },
});
async function calculate(pages, corporate = false) {
  const requests = [];
  const getRideActivity = async (parameters, receivedSignal) => {
    assert.equal(receivedSignal, signal);
    requests.push(parameters);
    return { items: pages[parameters.page - 1], totalPages: pages.length };
  };
  const query = new Function(
    'getRideActivity',
    'getRideFare',
    'fromUtc',
    'toUtc',
    'isCorporateScope',
    `${queryCode}; return query;`,
  )(
    getRideActivity,
    exports.getRideFare,
    'window-start',
    'window-end',
    corporate,
  );
  const result = await query({ signal });
  assert.equal(requests.length, pages.length);
  for (const request of requests) {
    assert.equal(request.status, 'all');
    assert.equal(request.fromUtc, 'window-start');
    assert.equal(request.toUtc, 'window-end');
    assert.equal(request.toExclusive, true);
    assert.equal(request.scope, corporate ? 'corporate' : 'normal');
  }
  return result;
}
// Reported incident: cancelled requests have quoted fares but no completed spend.
assert.deepEqual(
  await calculate([[ride('cancelled', 21229), ride('cancelled', 18460)]]),
  {
    totalSpend: 0,
    cancelledSpend: 39689,
    inProgressCount: 0,
    completedCount: 0,
  },
);
for (const corporate of [false, true]) {
  assert.deepEqual(
    await calculate(
      [
        [
          ride('completed', 0, { serviceFare: 5000 }),
          ride('cancelled', 2000),
          ride('in_progress', 9000),
          { activityType: 'estimate', estimate: { fare: 99000 } },
        ],
        [
          ride('COMPLETED', 1000, { originalFare: 4000 }),
          ride('CANCELLED', 3000),
          ride('requested', 8000),
          ride('accepted', 7000),
          ride('expired', 6000),
          ride(null, 10000),
          ride('completed', null),
        ],
      ],
      corporate,
    ),
    {
      totalSpend: 9000,
      cancelledSpend: 5000,
      inProgressCount: 1,
      completedCount: 3,
    },
  );
}
assert.deepEqual(await calculate([[]]), {
  totalSpend: 0,
  cancelledSpend: 0,
  inProgressCount: 0,
  completedCount: 0,
});
const reject = new Function(
  'getRideActivity',
  'getRideFare',
  'fromUtc',
  'toUtc',
  'isCorporateScope',
  `${queryCode}; return query;`,
)(
  async () => {
    throw new Error('request failed');
  },
  exports.getRideFare,
  undefined,
  undefined,
  false,
);
await assert.rejects(reject({ signal }), /request failed/);
console.log(
  'PASS: completed-only spend, cancelled fare subtotal, pagination, normal/corporate scopes, fare funding semantics, empty windows and request failures.',
);
