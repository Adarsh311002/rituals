'use client';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { toast, Empty } from './shared';

const when = (ts) =>
  new Date(ts).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });

// Ctrl/Cmd + Enter submits.
const submitOnShortcut = (fn) => (e) => {
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
    e.preventDefault();
    fn();
  }
};

export default function ScrapTab() {
  const [notes, setNotes] = useState(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');

  const load = () => api('/api/scraps').then(setNotes).catch(toast);
  useEffect(() => { load(); }, []);

  const add = async () => {
    const t = text.trim();
    if (!t || busy) return;
    setBusy(true);
    try {
      await api('/api/scraps', { method: 'POST', body: { body: t } });
      setText('');
      load();
    } catch (e) {
      toast(e);
    } finally {
      setBusy(false);
    }
  };

  const update = async (id, patch) => {
    try {
      const row = await api('/api/scraps', { method: 'PATCH', body: { id, ...patch } });
      setNotes((ns) => ns.map((n) => (n.id === id ? row : n)));
      if (patch.pinned !== undefined) load(); // re-sort
      return true;
    } catch (e) {
      toast(e);
      return false;
    }
  };

  const remove = async (id) => {
    if (!confirm('Delete this note?')) return;
    try {
      await api('/api/scraps?id=' + id, { method: 'DELETE' });
      setNotes((ns) => ns.filter((n) => n.id !== id));
    } catch (e) {
      toast(e);
    }
  };

  const shown = (notes || []).filter((n) => !search || n.body.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="stack scrap-tab">
      <section className="card hero-card">
        <p className="eyebrow">Scrap pad</p>
        <h2>Brainstorm</h2>
        <p className="muted">Jot down anything to keep in mind: ideas, things to consider, loose thoughts.</p>
        <textarea
          className="scrap-input"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={submitOnShortcut(add)}
          placeholder="Write anything…"
          rows={4}
          maxLength={20000}
        />
        <div className="form-actions">
          <span className="muted hint">Ctrl + Enter to save</span>
          <button className="btn primary" onClick={add} disabled={busy || !text.trim()}>{busy ? 'Saving…' : 'Keep it'}</button>
        </div>
      </section>

      {notes && notes.length > 4 && (
        <input className="scrap-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={`Search ${notes.length} notes…`} />
      )}

      {!notes ? (
        <div className="loading">Loading…</div>
      ) : notes.length === 0 ? (
        <Empty>Nothing here yet. Whatever you write stays until you delete it.</Empty>
      ) : shown.length === 0 ? (
        <Empty>No notes match “{search}”.</Empty>
      ) : (
        <div className="scrap-list">
          {shown.map((n) => (
            <Note key={n.id} note={n} onSave={(body) => update(n.id, { body })} onPin={() => update(n.id, { pinned: !n.pinned })} onDelete={() => remove(n.id)} />
          ))}
        </div>
      )}
    </div>
  );
}

function Note({ note, onSave, onPin, onDelete }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(note.body);
  const edited = new Date(note.updated_at) - new Date(note.created_at) > 60_000;

  const save = async () => {
    if (!draft.trim()) return;
    if (draft.trim() === note.body) return setEditing(false);
    if (await onSave(draft)) setEditing(false);
  };

  return (
    <article className={`card scrap ${note.pinned ? 'pinned' : ''}`}>
      {editing ? (
        <>
          <textarea
            className="scrap-input"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') { setDraft(note.body); setEditing(false); }
              else submitOnShortcut(save)(e);
            }}
            rows={Math.min(14, Math.max(3, draft.split('\n').length + 1))}
            maxLength={20000}
            autoFocus
          />
          <div className="form-actions">
            <button className="btn" onClick={() => { setDraft(note.body); setEditing(false); }}>Cancel</button>
            <button className="btn primary" onClick={save} disabled={!draft.trim()}>Save</button>
          </div>
        </>
      ) : (
        <>
          <p className="scrap-body" onDoubleClick={() => setEditing(true)}>{note.body}</p>
          <div className="scrap-foot">
            <span className="muted">
              {note.pinned && <span className="pin-tag">Pinned · </span>}
              {when(note.created_at)}{edited ? ` · edited ${when(note.updated_at)}` : ''}
            </span>
            <div className="row-actions">
              <button className="btn ghost small" onClick={onPin}>{note.pinned ? 'Unpin' : 'Pin'}</button>
              <button className="btn ghost small" onClick={() => { setDraft(note.body); setEditing(true); }}>Edit</button>
              <button className="btn ghost small danger" onClick={onDelete} aria-label="Delete">✕</button>
            </div>
          </div>
        </>
      )}
    </article>
  );
}
