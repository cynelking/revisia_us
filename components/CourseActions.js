'use client';

import { useEffect, useState } from 'react';
import Icon from '@/components/Icon';
import { getSupabase } from '@/lib/supabase';
import { getOffline, removeOffline, saveOffline } from '@/lib/offline';
import { canSpeak, speak, stopSpeaking } from '@/lib/speech';

// Actions d'un cours : lecture audio, copie hors ligne, partage par lien ou dans un groupe.
export default function CourseActions({ course }) {
  const [saved, setSaved] = useState(false);
  const [reading, setReading] = useState(false);
  const [open, setOpen] = useState(false);
  const [shares, setShares] = useState([]);
  const [groups, setGroups] = useState([]);
  const [groupId, setGroupId] = useState('');
  const [note, setNote] = useState('');

  useEffect(() => { getOffline(course.id).then(r => setSaved(Boolean(r))).catch(() => {}); return () => stopSpeaking(); }, [course.id]);

  useEffect(() => {
    if (!open) return;
    const sb = getSupabase();
    Promise.all([
      sb.from('course_shares').select('id,code,group_id,created_at').eq('course_id', course.id).order('created_at', { ascending: false }),
      sb.from('study_groups').select('id,name')
    ]).then(([s, g]) => { setShares(s.data || []); setGroups(g.data || []); });
  }, [open, course.id]);

  async function toggleOffline() {
    try {
      if (saved) { await removeOffline(course.id); setSaved(false); setNote('Copie hors ligne supprimée.'); }
      else { await saveOffline(course); setSaved(true); setNote('Cours disponible sans connexion.'); }
    } catch (e) { setNote(e.message); }
  }

  function toggleAudio() {
    if (reading) { stopSpeaking(); setReading(false); return; }
    const c = course.content || {};
    setReading(speak(`${course.title}. ${c.summary || ''}`, { onEnd: () => setReading(false) }));
  }

  async function createShare(targetGroup) {
    setNote('');
    const { data, error } = await getSupabase().from('course_shares').insert({ course_id: course.id, title: course.title, group_id: targetGroup || null }).select('id,code,group_id,created_at').single();
    if (error) { setNote(error.message); return; }
    setShares(s => [data, ...s]);
    if (targetGroup) setNote('Cours partagé dans le groupe.');
  }
  async function revoke(id) {
    await getSupabase().from('course_shares').delete().eq('id', id);
    setShares(s => s.filter(x => x.id !== id));
  }
  async function copy(code) {
    try { await navigator.clipboard.writeText(`${window.location.origin}/shared/${code}`); setNote('Lien copié.'); } catch { setNote(`${window.location.origin}/shared/${code}`); }
  }

  const links = shares.filter(s => !s.group_id);
  return (
    <>
      <div className="course-export-row">
        {canSpeak() && <button className="btn secondary small" onClick={toggleAudio}><Icon name={reading ? 'stop' : 'volume'} size={16} /> {reading ? 'Arrêter' : 'Écouter'}</button>}
        <button className="btn secondary small" onClick={toggleOffline}><Icon name={saved ? 'check' : 'download'} size={16} /> {saved ? 'Disponible hors ligne' : 'Hors ligne'}</button>
        <button className="btn secondary small" onClick={() => setOpen(o => !o)} aria-expanded={open}><Icon name="share" size={16} /> Partager</button>
        {note && <span className="muted" role="status">{note}</span>}
      </div>
      {open && (
        <section className="surface panel share-panel">
          <h3>Partager ce cours</h3>
          <div className="inline-form">
            <button className="btn small" onClick={() => createShare(null)}><Icon name="link" size={16} /> Créer un lien</button>
            {groups.length > 0 && (
              <>
                <select className="input" value={groupId} onChange={e => setGroupId(e.target.value)} aria-label="Groupe">
                  <option value="">Dans un groupe…</option>
                  {groups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
                </select>
                <button className="btn secondary small" disabled={!groupId} onClick={() => createShare(groupId)}>Partager</button>
              </>
            )}
          </div>
          {links.map(s => (
            <div className="task-row" key={s.id}>
              <code className="code-chip">{s.code}</code>
              <span className="row-actions"><button className="btn secondary small" onClick={() => copy(s.code)}><Icon name="copy" size={16} /> Copier le lien</button><button className="btn secondary small" onClick={() => revoke(s.id)}>Révoquer</button></span>
            </div>
          ))}
          <p className="muted small-note">Toute personne connectée qui possède le lien peut ajouter une copie du cours. Révoquez le lien pour couper l’accès.</p>
        </section>
      )}
    </>
  );
}
