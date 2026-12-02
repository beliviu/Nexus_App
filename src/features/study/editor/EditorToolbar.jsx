import { useRef } from 'react'
import { useEditorState } from '@tiptap/react'
import {
  BetweenHorizontalEnd,
  BetweenVerticalEnd,
  Bold,
  CodeXml,
  Columns3,
  FileSymlink,
  Heading1,
  Heading2,
  Heading3,
  Italic,
  Lightbulb,
  Link2,
  List,
  ListChecks,
  ListOrdered,
  Minus,
  Quote,
  Radical,
  Redo2,
  Rows3,
  Sigma,
  Table,
  Trash2,
  Underline,
  Undo2,
} from 'lucide-react'

const mod = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl+'

function ToolButton({ label, shortcut, icon: Icon, active, disabled, onClick, tabStop = false }) {
  return (
    <button
      aria-label={label}
      aria-pressed={active === undefined ? undefined : active}
      className={`study-tool${active ? ' is-active' : ''}`}
      disabled={disabled}
      onClick={onClick}
      onMouseDown={(event) => event.preventDefault()}
      tabIndex={tabStop ? 0 : -1}
      title={shortcut ? `${label} (${shortcut})` : label}
      type="button"
    >
      <Icon size={18} strokeWidth={1.9} />
    </button>
  )
}

const Divider = () => <span className="study-tool-divider" aria-hidden="true" />

// One tab stop for the whole toolbar; arrow keys move between its buttons.
function useRovingFocus() {
  const ref = useRef(null)
  const enabledButtons = () => [...(ref.current?.querySelectorAll('button:not(:disabled)') ?? [])]

  function onKeyDown(event) {
    const keys = { ArrowRight: 1, ArrowLeft: -1, Home: 'first', End: 'last' }
    const move = keys[event.key]
    if (!move) return
    event.preventDefault()
    const buttons = enabledButtons()
    const index = buttons.indexOf(document.activeElement)
    const next = move === 'first' ? 0 : move === 'last' ? buttons.length - 1 : (index + move + buttons.length) % buttons.length
    buttons[next]?.focus()
  }

  function onFocus(event) {
    ref.current?.querySelectorAll('button').forEach((button) => {
      button.tabIndex = button === event.target ? 0 : -1
    })
  }

  return { ref, onKeyDown, onFocus }
}

export default function EditorToolbar({ editor, onLink, onNoteLink, onMath }) {
  const roving = useRovingFocus()
  const tableRoving = useRovingFocus()
  const state = useEditorState({
    editor,
    selector: ({ editor: current }) => ({
      h1: current.isActive('heading', { level: 1 }),
      h2: current.isActive('heading', { level: 2 }),
      h3: current.isActive('heading', { level: 3 }),
      bold: current.isActive('bold'),
      italic: current.isActive('italic'),
      underline: current.isActive('underline'),
      link: current.isActive('link'),
      bullet: current.isActive('bulletList'),
      ordered: current.isActive('orderedList'),
      task: current.isActive('taskList'),
      quote: current.isActive('blockquote'),
      code: current.isActive('codeBlock'),
      callout: current.isActive('callout'),
      table: current.isActive('table'),
      canUndo: current.can().undo(),
      canRedo: current.can().redo(),
    }),
  })

  const run = (fn) => () => fn(editor.chain().focus()).run()

  return (
    <div className="study-toolbar-wrap">
      <div
        aria-label="Formatting"
        className="study-toolbar"
        onFocus={roving.onFocus}
        onKeyDown={roving.onKeyDown}
        ref={roving.ref}
        role="toolbar"
      >
        <ToolButton disabled={!state.canUndo} icon={Undo2} label="Undo" onClick={run((c) => c.undo())} shortcut={`${mod}Z`} />
        <ToolButton disabled={!state.canRedo} icon={Redo2} label="Redo" onClick={run((c) => c.redo())} shortcut={`${mod}Shift+Z`} />
        <Divider />
        <ToolButton active={state.h1} icon={Heading1} label="Heading 1" onClick={run((c) => c.toggleHeading({ level: 1 }))} />
        <ToolButton active={state.h2} icon={Heading2} label="Heading 2" onClick={run((c) => c.toggleHeading({ level: 2 }))} />
        <ToolButton active={state.h3} icon={Heading3} label="Heading 3" onClick={run((c) => c.toggleHeading({ level: 3 }))} />
        <Divider />
        <ToolButton active={state.bold} icon={Bold} label="Bold" onClick={run((c) => c.toggleBold())} shortcut={`${mod}B`} tabStop />
        <ToolButton active={state.italic} icon={Italic} label="Italic" onClick={run((c) => c.toggleItalic())} shortcut={`${mod}I`} />
        <ToolButton active={state.underline} icon={Underline} label="Underline" onClick={run((c) => c.toggleUnderline())} shortcut={`${mod}U`} />
        <ToolButton active={state.link} icon={Link2} label="Web link" onClick={onLink} shortcut={`${mod}K`} />
        <ToolButton icon={FileSymlink} label="Link to a note" onClick={onNoteLink} />
        <Divider />
        <ToolButton active={state.bullet} icon={List} label="Bullet list" onClick={run((c) => c.toggleBulletList())} />
        <ToolButton active={state.ordered} icon={ListOrdered} label="Numbered list" onClick={run((c) => c.toggleOrderedList())} />
        <ToolButton active={state.task} icon={ListChecks} label="Checklist" onClick={run((c) => c.toggleTaskList())} />
        <Divider />
        <ToolButton active={state.callout} icon={Lightbulb} label="Callout" onClick={run((c) => c.toggleCallout('definition'))} />
        <ToolButton active={state.quote} icon={Quote} label="Quote" onClick={run((c) => c.toggleBlockquote())} />
        <ToolButton active={state.code} icon={CodeXml} label="Code block" onClick={run((c) => c.toggleCodeBlock())} />
        <ToolButton icon={Sigma} label="Inline formula" onClick={() => onMath(false)} />
        <ToolButton icon={Radical} label="Formula block" onClick={() => onMath(true)} />
        <ToolButton
          disabled={state.table}
          icon={Table}
          label="Table"
          onClick={run((c) => c.insertTable({ rows: 3, cols: 3, withHeaderRow: true }))}
        />
        <ToolButton icon={Minus} label="Divider line" onClick={run((c) => c.setHorizontalRule())} />
      </div>

      {state.table && (
        <div
          aria-label="Table"
          className="study-toolbar is-context"
          onFocus={tableRoving.onFocus}
          onKeyDown={tableRoving.onKeyDown}
          ref={tableRoving.ref}
          role="toolbar"
        >
          <span className="study-toolbar-label">Table</span>
          <ToolButton icon={BetweenHorizontalEnd} label="Add row below" onClick={run((c) => c.addRowAfter())} tabStop />
          <ToolButton icon={BetweenVerticalEnd} label="Add column right" onClick={run((c) => c.addColumnAfter())} />
          <ToolButton icon={Rows3} label="Delete row" onClick={run((c) => c.deleteRow())} />
          <ToolButton icon={Columns3} label="Delete column" onClick={run((c) => c.deleteColumn())} />
          <ToolButton icon={Trash2} label="Delete table" onClick={run((c) => c.deleteTable())} />
        </div>
      )}
    </div>
  )
}
