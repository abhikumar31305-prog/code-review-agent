import CodeMirror from '@uiw/react-codemirror';
import { EditorView } from '@codemirror/view';
import { cpp } from '@codemirror/lang-cpp';
import { java } from '@codemirror/lang-java';
import { javascript } from '@codemirror/lang-javascript';
import { python } from '@codemirror/lang-python';

const editorTheme = EditorView.theme({
  '&': {
    color: '#e8eee9',
    backgroundColor: '#0d110f',
    fontSize: '13px',
  },
  '.cm-content': {
    minHeight: '100%',
    color: '#d9e3dc',
    backgroundColor: '#0d110f',
    fontFamily: '"SFMono-Regular", Consolas, "Liberation Mono", monospace',
    lineHeight: '1.7',
    caretColor: '#a5e3c3',
  },
  '.cm-scroller': {
    backgroundColor: '#0d110f',
  },
  '.cm-gutters': {
    color: '#68756d',
    backgroundColor: '#0d110f',
    borderRight: '1px solid rgba(255,255,255,.07)',
  },
  '.cm-activeLine, .cm-activeLineGutter': {
    backgroundColor: 'rgba(255,255,255,.035)',
  },
  '&.cm-focused .cm-cursor': { borderLeftColor: '#a5e3c3' },
  '&.cm-focused .cm-selectionBackground, .cm-selectionBackground': {
    backgroundColor: 'rgba(165,227,195,.2)',
  },
}, { dark: true });

const LANGUAGE_EXTENSIONS = {
  python,
  javascript,
  typescript: () => javascript({ typescript: true }),
  java,
  cpp,
};

export default function CodeEditor({
  value,
  onChange,
  language = 'python',
  readOnly = false,
  height = '300px',
  label = 'Code editor',
}) {
  const languageFactory = language === 'auto' ? null : LANGUAGE_EXTENSIONS[language];

  return (
    <CodeMirror
      value={value}
      height={height}
      extensions={languageFactory ? [languageFactory(), editorTheme] : [editorTheme]}
      onChange={onChange}
      readOnly={readOnly}
      basicSetup={{
        lineNumbers: true,
        foldGutter: true,
        highlightActiveLine: !readOnly,
        highlightActiveLineGutter: !readOnly,
        bracketMatching: true,
        closeBrackets: true,
        autocompletion: false,
      }}
      aria-label={label}
      className="code-editor"
    />
  );
}
