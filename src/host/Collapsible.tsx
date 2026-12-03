import { useState, type ReactNode } from 'react';

/** A card that collapses to a single header line showing a short summary. */
export function Collapsible({ title, summary, defaultOpen = false, children }: { title: string; summary?: ReactNode; defaultOpen?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className={`card collapsible ${open ? 'open' : ''}`}>
      <button type="button" className="collapse-head" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span className="chev" aria-hidden>
          ▸
        </span>
        <span className="collapse-title">{title}</span>
        {summary && <span className="collapse-summary">{summary}</span>}
      </button>
      {open && <div className="collapse-body">{children}</div>}
    </section>
  );
}
