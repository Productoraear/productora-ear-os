const fs = require('fs');
const path = require('path');
const { statSync, readdirSync, readFileSync } = require('fs');

// Réplica EXACTA de la cadena de enmascarado de scripts/audit_no_magic_money.ts
function stripComments(source) {
  let result = '';
  let i = 0;
  let inBlock = false;
  let inLine = false;
  let quote = null;
  while (i < source.length) {
    const char = source[i];
    const next = source[i + 1];
    if (inBlock) {
      if (char === '*' && next === '/') { inBlock = false; result += '  '; i += 2; continue; }
      result += char === '\n' ? '\n' : ' ';
      i += 1; continue;
    }
    if (inLine) {
      if (char === '\n') { inLine = false; result += '\n'; } else { result += ' '; }
      i += 1; continue;
    }
    if (quote !== null) {
      result += char;
      if (char === '\\') { result += next ?? ''; i += 2; continue; }
      if (char === quote) quote = null;
      i += 1; continue;
    }
    if (char === '/' && next === '*') { inBlock = true; result += '  '; i += 2; continue; }
    if (char === '/' && next === '/') { inLine = true; result += '  '; i += 2; continue; }
    if (char === '"' || char === "'" || char === '`') { quote = char; result += char; i += 1; continue; }
    result += char;
    i += 1;
  }
  return result;
}

function maskJsxText(code) {
  let masked = code.replace(/(>)([^<>{}]+)(<)/g, (_m, open, text, close) => `${open}${text.replace(/[^\n]/g, ' ')}${close}`);
  masked = masked.replace(/\{[^}{]*\}/g, (block) => {
    const inner = block.slice(1, -1).trim();
    if (/^['"`].{0,3}['"`]$/.test(inner)) return `{${' '.repeat(block.length - 2)}}`;
    return block;
  });
  return masked;
}

const target = process.argv[2];
const lineNo = Number(process.argv[3]);
const source = readFileSync(target, 'utf8');
const lines = source.split('\n');
const idx = lineNo - 1;
console.log('--- ORIGINAL:', JSON.stringify(lines[idx]));
const code = maskJsxText(stripComments(source));
const ml = code.split('\n');
console.log('--- MASKED  :', JSON.stringify(ml[idx]));
if (ml[idx - 1] !== undefined) console.log('--- PREV    :', JSON.stringify(ml[idx - 1]));
