import { useState, useImperativeHandle, forwardRef, useRef } from "react";
import { EditorView, basicSetup } from "codemirror";
import { EditorState, Prec } from "@codemirror/state";
import { python } from "@codemirror/lang-python";
import { autocompletion, CompletionContext } from "@codemirror/autocomplete";
import { linter, Diagnostic } from "@codemirror/lint";
import {keymap} from "@codemirror/view"
import {indentWithTab} from "@codemirror/commands"
import { lintPythonCode } from "../utils/pyodideRunner";
import fieldsTheme from './fieldstheme';
import { sdfCompletions } from "../utils/sdf_completions";

function sdfCompletionSource(context: CompletionContext) {
  const word = context.matchBefore(/\w*/);
  if (!word || word.from === word.to) return null;
  return {
    from: word.from,
    options: sdfCompletions,
    validFor: /^\w*$/,
  };
}

export interface CodeEditorHandle {
  getCode: () => string;
  /** Replace the whole document as one undoable edit. */
  setCode: (code: string) => void;
}

interface CodeEditorProps {
  initialCode: string;
  /** Called on Mod-Enter (Cmd+Enter / Ctrl+Enter). */
  onRun?: () => void;
}

const CodeEditor = forwardRef<CodeEditorHandle, CodeEditorProps>(
  ({ initialCode, onRun }, ref) => {
    const [editor, setEditor] = useState<EditorView | null>(null);
    // The editor is created once; read the latest callback through a ref.
    const onRunRef = useRef(onRun);
    onRunRef.current = onRun;

    useImperativeHandle(ref, () => ({
      getCode: () => (editor ? editor.state.doc.toString() : initialCode),
      setCode: (code: string) => {
        if (!editor) return;
        editor.dispatch({
          changes: { from: 0, to: editor.state.doc.length, insert: code },
          userEvent: "input.replace",
        });
      },
    }));

    const pythonLinter = linter(async (view) => {
      const code = view.state.doc.toString();
      const issues = await lintPythonCode(code);

      return issues.map((issue) => {
        const line = view.state.doc.line(issue.line);
        return {
          from: line.from + issue.column,
          to: line.from + issue.column + 1,
          severity: "error",
          message: issue.message,
        } as Diagnostic;
      });
    });

    const editorParentRef = (parent: HTMLDivElement | null) => {
      if (parent && !editor) {
        const state = EditorState.create({
          doc: initialCode,
          extensions: [
            basicSetup,
            python(),
            autocompletion({ override: [sdfCompletionSource] }),
            fieldsTheme,
            EditorView.lineWrapping,
            pythonLinter,
            keymap.of([indentWithTab]),
            Prec.highest(keymap.of([{
              key: "Mod-Enter",
              run: () => { onRunRef.current?.(); return true; },
            }])),
          ],
        });
        const view = new EditorView({ state, parent });
        setEditor(view);
      }
    };

    return (
      <div
        ref={editorParentRef}
        className="editor-container"
      />
    );
  }
);

export default CodeEditor;
