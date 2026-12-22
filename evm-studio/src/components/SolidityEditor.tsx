import { useEffect, useRef } from 'react';
import Editor, { loader, type OnMount } from '@monaco-editor/react';
import * as monaco from 'monaco-editor';
import type { AuditFinding, DoctorDiagnostic, ThemeMode } from '../types/studio';

// Bundle Monaco locally so EVM Studio works 100% offline and inside Electron EXE
loader.config({ monaco });

let solidityRegistered = false;

function registerSolidityLanguage(monacoInstance: typeof monaco) {
  if (solidityRegistered) return;
  solidityRegistered = true;

  monacoInstance.languages.register({ id: 'solidity' });

  monacoInstance.languages.setMonarchTokensProvider('solidity', {
    keywords: [
      'pragma', 'solidity', 'import', 'as', 'from', 'contract', 'abstract', 'interface',
      'library', 'is', 'struct', 'enum', 'event', 'error', 'modifier', 'function',
      'constructor', 'receive', 'fallback', 'public', 'private', 'internal', 'external',
      'view', 'pure', 'payable', 'virtual', 'override', 'constant', 'immutable',
      'memory', 'storage', 'calldata', 'mapping', 'returns', 'return', 'emit', 'revert',
      'require', 'assert', 'if', 'else', 'for', 'while', 'do', 'break', 'continue',
      'new', 'delete', 'unchecked', 'assembly', 'try', 'catch', 'using', 'indexed',
      'anonymous', 'true', 'false', 'ether', 'wei', 'gwei', 'days', 'hours', 'minutes', 'seconds',
    ],
    typeKeywords: [
      'address', 'bool', 'string', 'bytes', 'bytes1', 'bytes4', 'bytes20', 'bytes32',
      'uint', 'uint8', 'uint16', 'uint32', 'uint64', 'uint128', 'uint256',
      'int', 'int8', 'int16', 'int32', 'int64', 'int128', 'int256',
    ],
    tokenizer: {
      root: [
        [/\/\/\/.*$/, 'comment.doc'],
        [/\/\/.*$/, 'comment'],
        [/\/\*/, 'comment', '@comment'],
        [/0x[0-9a-fA-F]+/, 'number.hex'],
        [/\d+/, 'number'],
        [/"([^"\\]|\\.)*"/, 'string'],
        [/'([^'\\]|\\.)*'/, 'string'],
        [/\b(msg|tx|block|abi)\.[a-zA-Z_]\w*\b/, 'variable.predefined'],
        [/[a-zA-Z_]\w*/, {
          cases: {
            '@keywords': 'keyword',
            '@typeKeywords': 'type',
            '@default': 'identifier',
          },
        }],
        [/[{}()[\]]/, '@brackets'],
        [/[;,.]/, 'delimiter'],
        [/[=><!~?:&|+\-*/^%]+/, 'operator'],
      ],
      comment: [
        [/[^/*]+/, 'comment'],
        [/\*\//, 'comment', '@pop'],
        [/[/*]/, 'comment'],
      ],
    },
  });

  monacoInstance.languages.registerCompletionItemProvider('solidity', {
    provideCompletionItems: (model, position) => {
      const word = model.getWordUntilPosition(position);
      const range = {
        startLineNumber: position.lineNumber,
        endLineNumber: position.lineNumber,
        startColumn: word.startColumn,
        endColumn: word.endColumn,
      };
      const suggestions: monaco.languages.CompletionItem[] = [
        {
          label: 'function',
          kind: monacoInstance.languages.CompletionItemKind.Snippet,
          insertText: 'function ${1:name}(${2:uint256 amount}) external ${3:returns (bool)} {\n\t${4}\n}',
          insertTextRules: monacoInstance.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          documentation: 'Solidity external function declaration',
          range,
        },
        {
          label: 'require',
          kind: monacoInstance.languages.CompletionItemKind.Snippet,
          insertText: 'require(${1:condition}, "${2:Error message}");',
          insertTextRules: monacoInstance.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          documentation: 'Revert with message when condition is false',
          range,
        },
        {
          label: 'onlyOwner',
          kind: monacoInstance.languages.CompletionItemKind.Snippet,
          insertText: 'modifier onlyOwner() {\n\trequire(msg.sender == owner, "Unauthorized");\n\t_;\n}',
          insertTextRules: monacoInstance.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          documentation: 'Access control modifier enforcing owner caller',
          range,
        },
        {
          label: 'nonReentrant',
          kind: monacoInstance.languages.CompletionItemKind.Snippet,
          insertText: 'bool private _locked;\nmodifier nonReentrant() {\n\trequire(!_locked, "Reentrant call");\n\t_locked = true;\n\t_;\n\t_locked = false;\n}',
          insertTextRules: monacoInstance.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          documentation: 'Reentrancy guard modifier',
          range,
        },
        {
          label: 'mapping',
          kind: monacoInstance.languages.CompletionItemKind.Snippet,
          insertText: 'mapping(${1:address} => ${2:uint256}) public ${3:balances};',
          insertTextRules: monacoInstance.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          documentation: 'Solidity storage mapping',
          range,
        },
        {
          label: 'event',
          kind: monacoInstance.languages.CompletionItemKind.Snippet,
          insertText: 'event ${1:Action}(address indexed sender, uint256 value);',
          insertTextRules: monacoInstance.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          documentation: 'Indexed contract event',
          range,
        },
        {
          label: 'msg.sender',
          kind: monacoInstance.languages.CompletionItemKind.Variable,
          insertText: 'msg.sender',
          documentation: 'Immediate caller address',
          range,
        },
        {
          label: 'block.timestamp',
          kind: monacoInstance.languages.CompletionItemKind.Variable,
          insertText: 'block.timestamp',
          documentation: 'Current block timestamp in seconds',
          range,
        },
        {
          label: 'zeroCheck',
          kind: monacoInstance.languages.CompletionItemKind.Snippet,
          insertText: 'require(${1:addr} != address(0), "Zero address");',
          insertTextRules: monacoInstance.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          documentation: 'Validate address is not zero',
          range,
        },
      ];
      return { suggestions };
    },
  });

  monacoInstance.editor.defineTheme('evm-studio-dark', {
    base: 'vs-dark',
    inherit: true,
    rules: [
      { token: 'comment', foreground: '64748B', fontStyle: 'italic' },
      { token: 'comment.doc', foreground: '94A3B8', fontStyle: 'italic' },
      { token: 'keyword', foreground: '60A5FA', fontStyle: 'bold' },
      { token: 'type', foreground: '34D399' },
      { token: 'string', foreground: 'FBBF24' },
      { token: 'number', foreground: 'F472B6' },
      { token: 'variable.predefined', foreground: '38BDF8' },
    ],
    colors: {
      'editor.background': '#0B0E14',
      'editor.foreground': '#E2E8F0',
      'editorLineNumber.foreground': '#475569',
      'editorLineNumber.activeForeground': '#94A3B8',
      'editor.lineHighlightBackground': '#131926',
      'editor.selectionBackground': '#1D4ED844',
      'editorCursor.foreground': '#60A5FA',
      'editorWidget.background': '#11161F',
      'editorWidget.border': '#1F2937',
    },
  });

  monacoInstance.editor.defineTheme('evm-studio-light', {
    base: 'vs',
    inherit: true,
    rules: [
      { token: 'comment', foreground: '64748B', fontStyle: 'italic' },
      { token: 'comment.doc', foreground: '475569', fontStyle: 'italic' },
      { token: 'keyword', foreground: '1D4ED8', fontStyle: 'bold' },
      { token: 'type', foreground: '047857' },
      { token: 'string', foreground: 'B45309' },
      { token: 'number', foreground: 'BE185D' },
      { token: 'variable.predefined', foreground: '0369A1' },
    ],
    colors: {
      'editor.background': '#FFFFFF',
      'editor.foreground': '#0F172A',
      'editorLineNumber.foreground': '#94A3B8',
      'editorLineNumber.activeForeground': '#334155',
      'editor.lineHighlightBackground': '#F1F5F9',
      'editor.selectionBackground': '#BFDBFE66',
      'editorCursor.foreground': '#2563EB',
    },
  });
}

interface SolidityEditorProps {
  value: string;
  onChange?: (val: string) => void;
  theme: ThemeMode;
  readOnly?: boolean;
  filePath: string;
  diagnostics?: DoctorDiagnostic[];
  findings?: AuditFinding[];
  jumpToLine?: { line: number; nonce: number } | null;
  height?: string;
}

export function SolidityEditor({
  value,
  onChange,
  theme,
  readOnly = false,
  filePath,
  diagnostics = [],
  findings = [],
  jumpToLine,
  height = '100%',
}: SolidityEditorProps) {
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);
  const monacoRef = useRef<typeof monaco | null>(null);

  const handleMount: OnMount = (editor, monacoInstance) => {
    editorRef.current = editor;
    monacoRef.current = monacoInstance;
    registerSolidityLanguage(monacoInstance);
    monacoInstance.editor.setTheme(theme === 'dark' ? 'evm-studio-dark' : 'evm-studio-light');
  };

  useEffect(() => {
    if (monacoRef.current) {
      monacoRef.current.editor.setTheme(theme === 'dark' ? 'evm-studio-dark' : 'evm-studio-light');
    }
  }, [theme]);

  useEffect(() => {
    const editor = editorRef.current;
    const monacoInstance = monacoRef.current;
    if (!editor || !monacoInstance) return;
    const model = editor.getModel();
    if (!model) return;

    const markers: monaco.editor.IMarkerData[] = [];

    for (const d of diagnostics) {
      markers.push({
        startLineNumber: d.line,
        startColumn: d.column,
        endLineNumber: d.line,
        endColumn: Math.max(d.column + 1, d.endColumn),
        message: `[Code Doctor] ${d.message}`,
        severity:
          d.severity === 'error'
            ? monacoInstance.MarkerSeverity.Error
            : d.severity === 'warning'
              ? monacoInstance.MarkerSeverity.Warning
              : monacoInstance.MarkerSeverity.Info,
      });
    }

    for (const f of findings) {
      if (f.severity === 'Gas' || f.severity === 'Info') continue;
      markers.push({
        startLineNumber: f.line,
        startColumn: 1,
        endLineNumber: f.line,
        endColumn: 120,
        message: `[${f.swcId} · ${f.severity}] ${f.title}`,
        severity:
          f.severity === 'Critical' || f.severity === 'High'
            ? monacoInstance.MarkerSeverity.Error
            : monacoInstance.MarkerSeverity.Warning,
      });
    }

    monacoInstance.editor.setModelMarkers(model, 'evm-studio', markers);
  }, [diagnostics, findings, value, filePath]);

  useEffect(() => {
    if (jumpToLine && editorRef.current) {
      editorRef.current.revealLineInCenter(jumpToLine.line);
      editorRef.current.setPosition({ lineNumber: jumpToLine.line, column: 1 });
      editorRef.current.focus();
    }
  }, [jumpToLine]);

  return (
    <div className="w-full h-full min-h-[240px]" data-testid={`monaco-${filePath}`}>
      <Editor
        height={height}
        path={filePath}
        language="solidity"
        theme={theme === 'dark' ? 'evm-studio-dark' : 'evm-studio-light'}
        value={value}
        onChange={(v) => onChange?.(v ?? '')}
        onMount={handleMount}
        options={{
          readOnly,
          fontFamily: '"JetBrains Mono", ui-monospace, monospace',
          fontSize: 13,
          lineHeight: 22,
          minimap: { enabled: false },
          scrollBeyondLastLine: false,
          automaticLayout: true,
          smoothScrolling: true,
          cursorBlinking: 'smooth',
          tabSize: 4,
          wordWrap: 'off',
          renderLineHighlight: 'all',
          padding: { top: 12, bottom: 12 },
          quickSuggestions: { other: true, comments: false, strings: false },
          suggestOnTriggerCharacters: true,
          bracketPairColorization: { enabled: true },
          folding: true,
        }}
      />
    </div>
  );
}
