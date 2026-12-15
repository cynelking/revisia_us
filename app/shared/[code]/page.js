'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import Icon from '@/components/Icon';
import { getSupabase } from '@/lib/supabase';
import { useSession } from '@/lib/useSession';

export default function SharedCoursePage() {
  const { code } = useParams();
  const router = useRouter();
  const session = useSession();
  const [share, setShare] = useState(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!session?.user?.id) return;
    getSupabase().rpc('get_share', { share_code: code }).then(({ data }) => setShare(data?.[0] || null));
  }, [session?.user?.id, code]);

  async function importCourse() {
    setBusy(true); setError('');
    const { data, error: err } = await getSupabase().rpc('import_share', { share_code: code });
    setBusy(false);
    if (err) { setError(err.message); return; }
    router.push(`/course/${data}`);
  }

  if (session === undefined || (session && share === undefined)) return <div className="loading">Chargement…</div>;
  if (!session) return <main className="shell"><p>Connectez-vous pour voir ce cours partagé.</p><Link className="btn" href="/">Connexion</Link></main>;
  if (!share) return <main className="shell"><Link href="/" className="back-link"><Icon name="chevL" size={16} /> Mes cours</Link><p>Ce lien est invalide, révoqué, ou réservé aux membres d’un groupe.</p></main>;

  const c = share.content || {};
  return (
    <main className="shell">
      <Link href="/" className="back-link"><Icon name="chevL" size={16} /> Mes cours</Link>
      <section className="page-hero">
        <div className="eyebrow">Cours partagé par {share.author}</div>
        <h1>{share.title}</h1>
        <p>{(c.flashcards || []).length} flashcards · {(c.qa || []).length} questions-réponses · {(c.questions || []).length} questions de quiz</p>
        <button className="btn" onClick={importCourse} disabled={busy}><Icon name="download" size={16} /> {busy ? 'Ajout…' : 'Ajouter à ma bibliothèque'}</button>
        {error && <p className="notice" role="alert">{error}</p>}
      </section>
      <section className="surface panel content-card">
        <h2>Aperçu</h2>
        <p className="share-preview">{String(c.summary || 'Aucun contenu.').slice(0, 1400)}{String(c.summary || '').length > 1400 ? '…' : ''}</p>
      </section>
    </main>
  );
}
