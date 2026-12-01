import React, { useEffect, useState } from 'react';
import { ChevronRight } from 'lucide-react';

// 记住每个板块的展开状态
let cache: Record<string, boolean> | null = null;
const loaded = chrome.storage.local.get('uiOpen').then((r: any) => { cache = r.uiOpen || {}; return cache; });
function useOpen(id: string, def: boolean): [boolean, (v: boolean) => void] {
  const [open, setOpen] = useState<boolean>(cache && id in cache ? cache[id] : def);
  useEffect(() => { loaded.then((c) => { if (id in c!) setOpen(c![id]); }); }, [id]);
  return [open, (v) => { setOpen(v); cache = { ...(cache || {}), [id]: v }; chrome.storage.local.set({ uiOpen: cache }); }];
}

export function Section({ id, title, icon, summary, action, defaultOpen = true, tone, children }: {
  id: string; title: React.ReactNode; icon?: React.ReactNode; summary?: React.ReactNode; action?: React.ReactNode; defaultOpen?: boolean; tone?: 'alert' | 'quiet'; children: React.ReactNode;
}) {
  const [open, setOpen] = useOpen(id, defaultOpen);
  return (
    <section className={`sec ${open ? 'open' : ''} ${tone || ''}`}>
      <div className="sec-h">
        <button className="sec-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
          <ChevronRight className="chev" size={16} aria-hidden />
          {icon && <span className="sec-ic" aria-hidden>{icon}</span>}
          <span className="sec-t">{title}</span>
          {summary != null && <span className="sec-s">{summary}</span>}
        </button>
        {action && <div className="sec-a">{action}</div>}
      </div>
      <div className="sec-b" aria-hidden={!open}><div className="sec-in">{children}</div></div>
    </section>
  );
}

export function Fold({ head, sub, right, lead, children, defaultOpen = false }: { head: React.ReactNode; sub?: React.ReactNode; right?: React.ReactNode; lead?: React.ReactNode; children: React.ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className={`fold ${open ? 'open' : ''}`}>
      <div className="fold-h">
        {lead}
        <button className="fold-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
          <ChevronRight className="chev" size={14} aria-hidden />
          <span className="fold-t"><b>{head}</b>{sub && <small>{sub}</small>}</span>
        </button>
        {right}
      </div>
      <div className="sec-b"><div className="sec-in"><div className="fold-b">{children}</div></div></div>
    </div>
  );
}
