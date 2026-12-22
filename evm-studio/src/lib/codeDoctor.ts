import type { DoctorDiagnostic } from '../types/studio';

const TYPO_MAP: Record<string, string> = {
  fuction: 'function',
  funtion: 'function',
  funciton: 'function',
  functoin: 'function',
  pubilc: 'public',
  publc: 'public',
  extrenal: 'external',
  extrnal: 'external',
  interanl: 'internal',
  inernal: 'internal',
  privte: 'private',
  pirvate: 'private',
  requier: 'require',
  requrie: 'require',
  retuns: 'returns',
  retrun: 'return',
  reutrn: 'return',
  mappping: 'mapping',
  maping: 'mapping',
  contrcat: 'contract',
  conract: 'contract',
  payble: 'payable',
  payalbe: 'payable',
  emitt: 'emit',
  constuctor: 'constructor',
  constructer: 'constructor',
  storge: 'storage',
  memmory: 'memory',
  calldtaa: 'calldata',
  boolen: 'bool',
  adress: 'address',
  addres: 'address',
  unint256: 'uint256',
  uint265: 'uint256',
  immutbale: 'immutable',
  constnat: 'constant',
  modifer: 'modifier',
  overide: 'override',
  virtul: 'virtual',
  evnet: 'event',
  indxed: 'indexed',
  unchekced: 'unchecked',
  revertt: 'revert',
  timstamp: 'timestamp',
  timestmap: 'timestamp',
  'msg.sneder': 'msg.sender',
  'msg.vlaue': 'msg.value',
  'tx.orgin': 'tx.origin',
  'block.timestmap': 'block.timestamp',
};

const MARKER_PATTERNS: Array<{ regex: RegExp; msg: string; msgHi: string; severity: 'warning' | 'info' }> = [
  {
    regex: /\b(TODO|FIXME|HACK|XXX|BUG)\b/,
    msg: 'Suspicious developer marker left in contract source.',
    msgHi: 'कोड में संदिग्ध TODO/FIXME/HACK मार्कर मिला है।',
    severity: 'warning',
  },
  {
    regex: /\bconsole\d?\.log\b/,
    msg: 'Hardhat console.log call left in source; remove before production deploy.',
    msgHi: 'प्रोडक्शन डिप्लॉय से पहले console.log हटाएं।',
    severity: 'warning',
  },
  {
    regex: /\b0x[a-fA-F0-9]{64}\b/,
    msg: 'Possible hardcoded 32-byte private key or secret detected.',
    msgHi: 'हार्डकोड की गई प्राइवेट की जैसा 32-बाइट हेक्स मिला!',
    severity: 'warning',
  },
];

export function runCodeDoctor(source: string): DoctorDiagnostic[] {
  const diagnostics: DoctorDiagnostic[] = [];
  const lines = source.split('\n');
  let idCounter = 1;

  const push = (d: Omit<DoctorDiagnostic, 'id'>) => {
    diagnostics.push({ id: `doc-${idCounter++}`, ...d });
  };

  // Header checks: SPDX & pragma
  if (!/SPDX-License-Identifier\s*:/i.test(source.slice(0, 400))) {
    push({
      line: 1,
      column: 1,
      endColumn: 20,
      severity: 'warning',
      category: 'convention',
      message: 'Missing SPDX-License-Identifier license comment at top of file.',
      messageHi: 'फाइल की शुरुआत में SPDX-License-Identifier कमेंट नहीं है।',
      suggestion: 'Add `// SPDX-License-Identifier: MIT` on line 1.',
      replacement: '// SPDX-License-Identifier: MIT\n',
    });
  }

  if (!/\bpragma\s+solidity\b/.test(source)) {
    push({
      line: 1,
      column: 1,
      endColumn: 20,
      severity: 'error',
      category: 'syntax',
      message: 'Missing pragma solidity compiler directive.',
      messageHi: 'फाइल में pragma solidity वर्ज़न निर्देश नहीं है।',
      suggestion: 'Add `pragma solidity 0.8.24;` near the top.',
    });
  }

  // Brace/Paren balance tracking
  let braceBalance = 0;
  let parenBalance = 0;
  let lastOpenBraceLine = 1;
  let lastOpenParenLine = 1;

  lines.forEach((rawLine, idx) => {
    const lineNo = idx + 1;
    const trimmed = rawLine.trim();

    // Check suspicious markers even in comments
    for (const marker of MARKER_PATTERNS) {
      const m = rawLine.match(marker.regex);
      if (m && m.index !== undefined) {
        push({
          line: lineNo,
          column: m.index + 1,
          endColumn: m.index + 1 + m[0].length,
          severity: marker.severity,
          category: marker.regex.source.includes('0x') ? 'security' : 'marker',
          message: marker.msg,
          messageHi: marker.msgHi,
          badToken: m[0],
        });
      }
    }

    // Strip line comment for code-only checks
    const codePart = rawLine.replace(/\/\/.*$/, '');
    const isCommentLine = trimmed.startsWith('//') || trimmed.startsWith('/*') || trimmed.startsWith('*');
    if (isCommentLine) return;

    // Typo detection (dot tokens first, then single words)
    for (const [typo, fixed] of Object.entries(TYPO_MAP)) {
      const escaped = typo.replace(/\./g, '\\.');
      const re = new RegExp(`\\b${escaped}\\b`, 'g');
      let match: RegExpExecArray | null;
      while ((match = re.exec(codePart)) !== null) {
        push({
          line: lineNo,
          column: match.index + 1,
          endColumn: match.index + 1 + match[0].length,
          severity: 'error',
          category: 'spelling',
          message: `Unknown Solidity token "${match[0]}". Did you mean "${fixed}"?`,
          messageHi: `गलत स्पेलिंग "${match[0]}"। क्या आपका मतलब "${fixed}" था?`,
          suggestion: `Replace "${match[0]}" with "${fixed}".`,
          badToken: match[0],
          replacement: fixed,
        });
      }
    }

    // Syntax balance
    for (let c = 0; c < codePart.length; c++) {
      const ch = codePart[c];
      if (ch === '{') {
        braceBalance++;
        lastOpenBraceLine = lineNo;
      } else if (ch === '}') {
        braceBalance--;
        if (braceBalance < 0) {
          push({
            line: lineNo,
            column: c + 1,
            endColumn: c + 2,
            severity: 'error',
            category: 'syntax',
            message: 'Unexpected closing brace "}" with no matching opening brace.',
            messageHi: 'बिना खुले ब्लॉक के अतिरिक्त "}" मिला।',
            suggestion: 'Remove extra "}" or check block nesting.',
          });
          braceBalance = 0;
        }
      } else if (ch === '(') {
        parenBalance++;
        lastOpenParenLine = lineNo;
      } else if (ch === ')') {
        parenBalance--;
        if (parenBalance < 0) {
          push({
            line: lineNo,
            column: c + 1,
            endColumn: c + 2,
            severity: 'error',
            category: 'syntax',
            message: 'Unexpected closing parenthesis ")".',
            messageHi: 'अतिरिक्त बंद कोष्ठक ")" मिला।',
          });
          parenBalance = 0;
        }
      }
    }

    // Likely missing semicolon heuristic on simple statements
    const ct = codePart.trim();
    if (
      ct.length > 0 &&
      !ct.endsWith(';') &&
      !ct.endsWith('{') &&
      !ct.endsWith('}') &&
      !ct.endsWith(',') &&
      !ct.endsWith('(') &&
      !ct.endsWith(')') &&
      !ct.startsWith('contract') &&
      !ct.startsWith('abstract') &&
      !ct.startsWith('interface') &&
      !ct.startsWith('library') &&
      !ct.startsWith('function') &&
      !ct.startsWith('constructor') &&
      !ct.startsWith('modifier') &&
      !ct.startsWith('struct') &&
      !ct.startsWith('enum') &&
      !ct.startsWith('if') &&
      !ct.startsWith('else') &&
      !ct.startsWith('for') &&
      !ct.startsWith('while') &&
      !ct.startsWith('returns') &&
      !ct.startsWith('external') &&
      !ct.startsWith('public') &&
      !ct.startsWith('internal') &&
      !ct.startsWith('private') &&
      /^(emit\s+|return\s+|revert\s+|require\s*\(.+\)$|uint\d*\s+\w+\s*=|address\s+\w+\s*=|bool\s+\w+\s*=)/.test(ct)
    ) {
      push({
        line: lineNo,
        column: Math.max(1, rawLine.length),
        endColumn: rawLine.length + 1,
        severity: 'error',
        category: 'syntax',
        message: 'Statement appears to be missing a trailing semicolon ";".',
        messageHi: 'इस लाइन के अंत में ";" (semicolon) छूट गया है।',
        suggestion: 'Add ";" at the end of the statement.',
        badToken: ct,
        replacement: `${ct};`,
      });
    }
  });

  if (braceBalance > 0) {
    push({
      line: lastOpenBraceLine,
      column: 1,
      endColumn: 2,
      severity: 'error',
      category: 'syntax',
      message: `${braceBalance} unclosed "{" brace(s) detected in contract.`,
      messageHi: `कॉन्ट्रैक्ट में ${braceBalance} खुला हुआ "{" बंद नहीं हुआ है।`,
      suggestion: 'Add missing closing "}" brace(s).',
    });
  }

  if (parenBalance > 0) {
    push({
      line: lastOpenParenLine,
      column: 1,
      endColumn: 2,
      severity: 'error',
      category: 'syntax',
      message: `${parenBalance} unclosed "(" parenthesis detected.`,
      messageHi: `कॉन्ट्रैक्ट में ${parenBalance} खुला हुआ "(" बंद नहीं हुआ है।`,
      suggestion: 'Add missing closing ")" parenthesis.',
    });
  }

  return diagnostics;
}

export function applyDoctorFix(source: string, diagnostic: DoctorDiagnostic): string {
  if (!diagnostic.badToken || !diagnostic.replacement) {
    if (diagnostic.category === 'convention' && diagnostic.replacement) {
      return diagnostic.replacement + source;
    }
    return source;
  }
  const lines = source.split('\n');
  const idx = diagnostic.line - 1;
  if (idx < 0 || idx >= lines.length) return source;
  lines[idx] = lines[idx].replace(diagnostic.badToken, diagnostic.replacement);
  return lines.join('\n');
}

export function applyAllSpellingFixes(source: string): { code: string; fixedCount: number } {
  let code = source;
  let fixedCount = 0;
  for (const [typo, fixed] of Object.entries(TYPO_MAP)) {
    const escaped = typo.replace(/\./g, '\\.');
    const re = new RegExp(`\\b${escaped}\\b`, 'g');
    const matches = code.match(re);
    if (matches) {
      fixedCount += matches.length;
      code = code.replace(re, fixed);
    }
  }
  return { code, fixedCount };
}
