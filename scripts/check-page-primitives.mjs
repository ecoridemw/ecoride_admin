import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import ts from 'typescript';

const forbiddenNativeElements = new Set(['input', 'select', 'textarea', 'table']);
const forbiddenDateTypes = new Set(['date', 'time', 'datetime-local']);
const nativeLeafPrimitiveFiles = new Set([
  'src/components/data-page-primitives.tsx',
  'src/components/form-controls.tsx',
  'src/components/otp-code-input.tsx',
]);
const pageFiles = execFileSync('rg', ['--files', 'src/pages', '-g', '*.tsx'], { encoding: 'utf8' })
  .trim()
  .split('\n')
  .filter(Boolean)
  .sort();
const componentFiles = execFileSync('rg', ['--files', 'src/components', '-g', '*.tsx'], { encoding: 'utf8' })
  .trim()
  .split('\n')
  .filter(Boolean)
  .sort();
const sourceFiles = [...pageFiles, ...componentFiles];
const violations = [];

for (const file of sourceFiles) {
  const isPageFile = file.startsWith('src/pages/');
  const mayRenderNativeElements = nativeLeafPrimitiveFiles.has(file);
  const sourceText = readFileSync(file, 'utf8');
  const sourceFile = ts.createSourceFile(file, sourceText, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);

  const report = (node, message) => {
    const { line, character } = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile));
    violations.push(`${file}:${line + 1}:${character + 1} ${message}`);
  };

  const inspect = (node) => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      if (node.moduleSpecifier.text === '@mui/material' || /^@mui\/material\/(?:Select|TextField|MenuItem|Checkbox|Table|Button)/.test(node.moduleSpecifier.text)) {
        report(node, `${isPageFile ? 'page' : 'shared component'} imports Material UI controls directly; use the Ecoride primitives`);
      }
    }

    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const tagName = node.tagName.getText(sourceFile);
      if (!mayRenderNativeElements && forbiddenNativeElements.has(tagName)) {
        report(node, `native <${tagName}> is not allowed outside leaf primitives`);
      }

      if (file !== 'src/components/date-controls.tsx' && tagName === 'InputControl') {
        const typeAttribute = node.attributes.properties.find(
          (attribute) => ts.isJsxAttribute(attribute) && attribute.name.getText(sourceFile) === 'type',
        );
        if (typeAttribute && ts.isJsxAttribute(typeAttribute) && typeAttribute.initializer && ts.isStringLiteral(typeAttribute.initializer)) {
          if (forbiddenDateTypes.has(typeAttribute.initializer.text)) {
            report(node, `InputControl type="${typeAttribute.initializer.text}" must use DateInputField or SplitDateTimeField`);
          }
        }
      }
    }

    ts.forEachChild(node, inspect);
  };

  inspect(sourceFile);
}

if (violations.length > 0) {
  process.stderr.write(`Page primitive audit failed (${violations.length} violation${violations.length === 1 ? '' : 's'}):\n${violations.join('\n')}\n`);
  process.exitCode = 1;
} else {
  process.stdout.write(`Page primitive audit passed for ${pageFiles.length} TSX pages and ${componentFiles.length} shared components.\n`);
}
