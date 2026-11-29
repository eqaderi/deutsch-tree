import type { ReactNode } from 'react'

/** One section of a node page: a panel under its own heading, in normal case and the body colour. */
export function Panel({ id, heading, children }: { id: string; heading: string; children: ReactNode }) {
  return (
    <section className="panel" aria-labelledby={id}>
      <h2 id={id} className="panel-heading">
        {heading}
      </h2>
      {children}
    </section>
  )
}
