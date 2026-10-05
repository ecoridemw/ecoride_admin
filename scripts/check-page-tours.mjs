import { readFileSync } from 'node:fs';
import ts from 'typescript';

const appPath = 'src/app.tsx';
const registryPath = 'src/tours/page-tour-registry.ts';
const appSourceText = readFileSync(appPath, 'utf8');
const registrySourceText = readFileSync(registryPath, 'utf8');
const appSource = ts.createSourceFile(appPath, appSourceText, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const registrySource = ts.createSourceFile(
  registryPath,
  registrySourceText,
  ts.ScriptTarget.Latest,
  true,
  ts.ScriptKind.TS,
);

const publicRoutes = new Set(['/login', '/forgot-password']);
const applicationRoutes = new Set(['/']);
const manifestRoutes = new Set();
const manifestPageIds = new Set();
const definitionPageIds = new Map();
const violations = [];

function propertyName(node) {
  if (ts.isIdentifier(node) || ts.isStringLiteral(node)) return node.text;
  return null;
}

function stringLiteralValue(node) {
  return node && (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) ? node.text : null;
}

function findVariable(sourceFile, variableName) {
  let found = null;
  const visit = (node) => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.name.text === variableName) found = node;
    if (!found) ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return found;
}

function unwrapExpression(node) {
  let current = node;
  while (
    current &&
    (ts.isAsExpression(current) || ts.isSatisfiesExpression(current) || ts.isParenthesizedExpression(current))
  ) {
    current = current.expression;
  }
  return current;
}

const manifestDeclaration = findVariable(registrySource, 'PAGE_TOUR_ROUTE_MANIFEST');
const manifestInitializer = unwrapExpression(manifestDeclaration?.initializer);
if (!manifestInitializer || !ts.isArrayLiteralExpression(manifestInitializer)) {
  violations.push(`${registryPath}: PAGE_TOUR_ROUTE_MANIFEST must remain a literal array so coverage can be audited.`);
} else {
  for (const entry of manifestInitializer.elements) {
    if (!ts.isObjectLiteralExpression(entry)) continue;
    let pageId = null;
    let canonicalPath = null;
    const aliases = [];
    for (const property of entry.properties) {
      if (!ts.isPropertyAssignment(property)) continue;
      const name = propertyName(property.name);
      if (name === 'pageId') pageId = stringLiteralValue(property.initializer);
      if (name === 'canonicalPath') canonicalPath = stringLiteralValue(property.initializer);
      if (name === 'aliases' && ts.isArrayLiteralExpression(property.initializer)) {
        for (const alias of property.initializer.elements) {
          const value = stringLiteralValue(alias);
          if (value) aliases.push(value);
        }
      }
    }
    if (!pageId || !canonicalPath) {
      violations.push(`${registryPath}: every manifest entry needs literal pageId and canonicalPath values.`);
      continue;
    }
    if (manifestPageIds.has(pageId)) violations.push(`${registryPath}: duplicate pageId '${pageId}'.`);
    manifestPageIds.add(pageId);
    manifestRoutes.add(canonicalPath);
    aliases.forEach((alias) => manifestRoutes.add(alias));
  }
}

const definitionsDeclaration = findVariable(registrySource, 'DEFINITIONS');
const definitionsInitializer = unwrapExpression(definitionsDeclaration?.initializer);
if (!definitionsInitializer || !ts.isObjectLiteralExpression(definitionsInitializer)) {
  violations.push(`${registryPath}: DEFINITIONS must remain a literal object so coverage can be audited.`);
} else {
  for (const property of definitionsInitializer.properties) {
    if (!ts.isPropertyAssignment(property)) continue;
    const key = propertyName(property.name);
    const call = unwrapExpression(property.initializer);
    if (!key || !call || !ts.isCallExpression(call) || call.expression.getText(registrySource) !== 'definition')
      continue;
    const pageId = stringLiteralValue(call.arguments[0]);
    const steps = unwrapExpression(call.arguments[1]);
    const stepCount = steps && ts.isArrayLiteralExpression(steps) ? steps.elements.length : 0;
    if (pageId !== key)
      violations.push(`${registryPath}: definition key '${key}' declares pageId '${pageId ?? 'unknown'}'.`);
    if (stepCount < 3)
      violations.push(`${registryPath}: page '${key}' must have at least three guide steps; found ${stepCount}.`);
    definitionPageIds.set(key, stepCount);
  }
}

const visitApp = (node) => {
  if (
    (ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) &&
    node.tagName.getText(appSource) === 'Route'
  ) {
    const pathAttribute = node.attributes.properties.find(
      (attribute) => ts.isJsxAttribute(attribute) && attribute.name.getText(appSource) === 'path',
    );
    if (
      pathAttribute &&
      ts.isJsxAttribute(pathAttribute) &&
      pathAttribute.initializer &&
      ts.isStringLiteral(pathAttribute.initializer)
    ) {
      const rawPath = pathAttribute.initializer.text;
      if (rawPath !== '*') applicationRoutes.add(rawPath.startsWith('/') ? rawPath : `/${rawPath}`);
    }
  }
  ts.forEachChild(node, visitApp);
};
visitApp(appSource);

for (const route of applicationRoutes) {
  if (publicRoutes.has(route)) continue;
  if (!manifestRoutes.has(route))
    violations.push(`${appPath}: authenticated route '${route}' has no page-tour manifest entry.`);
}

for (const route of manifestRoutes) {
  if (!applicationRoutes.has(route))
    violations.push(`${registryPath}: tour route '${route}' is not an active route in ${appPath}.`);
}

for (const pageId of manifestPageIds) {
  if (pageId === 'dashboard') continue;
  if (!definitionPageIds.has(pageId))
    violations.push(`${registryPath}: manifest page '${pageId}' has no guide definition.`);
}

if (manifestPageIds.size !== 33) {
  violations.push(`${registryPath}: expected 33 canonical authenticated page keys; found ${manifestPageIds.size}.`);
}

if (violations.length > 0) {
  process.stderr.write(
    `Page tour audit failed (${violations.length} violation${violations.length === 1 ? '' : 's'}):\n${violations.join('\n')}\n`,
  );
  process.exitCode = 1;
} else {
  process.stdout.write(
    `Page tour audit passed: ${manifestPageIds.size} canonical page keys cover ${applicationRoutes.size - publicRoutes.size} authenticated route entries.\n`,
  );
}
