import { memo } from 'react'
import BlockEditor from './BlockEditor.jsx'

// A block on the sheet. Its width is stored; its height follows the text.
function BlockNode({ data }) {
  const { block } = data
  return (
    <div
      className="canvas-block"
      data-color={block.color}
      data-kind={block.kind}
      data-role={block.role}
      style={{ width: block.w }}
    >
      <BlockEditor doc={block.doc} />
    </div>
  )
}

export default memo(BlockNode)
