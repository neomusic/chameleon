import type { ReactNode } from 'react'

type Chunks = Array<string | ReactNode>

export const richTags = {
  mono: (chunks: Chunks): ReactNode => <span className="mono">{chunks}</span>,
  strong: (chunks: Chunks): ReactNode => <strong>{chunks}</strong>,
  faint: (chunks: Chunks): ReactNode => <span className="faint">{chunks}</span>
}
