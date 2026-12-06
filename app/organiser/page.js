'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Icon from '@/components/Icon';
import { getSupabase } from '@/lib/supabase';
import { useSession } from '@/lib/useSession';
import RevisionPlanner from '@/components/RevisionPlanner';
import EssayCorrector from '@/components/EssayCorrector';

const NAV = [
  ['notes','Notes','notes'],['tasks','Devoirs & objectifs','tasks'],['schedule','Planning','calendar'],['plan','Plan auto','target'],['essay','Rédaction','pen'],['focus','Concentration','timer']
];

export default function WorkspacePage(){
  const session=useSession();
  const [tab,setTab]=useState('notes');
  const [plan,setPlan]=useState('free'); const [featureIds,setFeatureIds]=useState([]);
  const [notes,setNotes]=useState([]); const [tasks,setTasks]=useState([]); const [schedules,setSchedules]=useState([]);
  const [title,setTitle]=useState(''); const [body,setBody]=useState(''); const [due,setDue]=useState(''); const [sessionDate,setSessionDate]=useState(''); const [duration,setDuration]=useState(30);
  const [question,setQuestion]=useState(''); const [answer,setAnswer]=useState(''); const [busy,setBusy]=useState(false); const [message,setMessage]=useState('');
  const [seconds,setSeconds]=useState(1500); const [running,setRunning]=useState(false);
  const premium=['premium','school'].includes(plan); const tutorAccess=premium||featureIds.includes(1);
  useEffect(()=>{if(!session?.user?.id)return; const sb=getSupabase(); Promise.all([
    sb.from('profiles').select('plan,subscription_status,subscription_ends_at').eq('id',session.user.id).maybeSingle(),
    sb.from('feature_entitlements').select('feature_id').eq('user_id',session.user.id).eq('active',true),
    sb.from('study_notes').select('*').order('updated_at',{ascending:false}),
    sb.from('study_tasks').select('*').order('created_at',{ascending:false}),
    sb.from('study_schedules').select('*').order('starts_at',{ascending:true})
  ]).then(([p,f,n,t,s])=>{const valid=p.data?.subscription_status==='active'&&(!p.data.subscription_ends_at||new Date(p.data.subscription_ends_at)>new Date());setPlan(valid?(p.data?.plan||'free'):'free');setFeatureIds((f.data||[]).map(x=>x.feature_id));setNotes(n.data||[]);setTasks(t.data||[]);setSchedules(s.data||[]);});},[session?.user?.id]);
  useEffect(()=>{if(!running)return;const id=setInterval(()=>setSeconds(v=>{if(v<=1){setRunning(false);return 0;}return v-1;}),1000);return()=>clearInterval(id);},[running]);
  const completed=tasks.filter(t=>t.completed).length;
  const nextTasks=useMemo(()=>tasks.slice(0,6),[tasks]);
  if(session===undefined)return <div className="loading">Chargement…</div>;
  if(!session)return <main className="shell"><p>Connectez-vous pour accéder à votre espace.</p><Link className="btn" href="/">Connexion</Link></main>;
  async function addNote(e){e.preventDefault();if(!title.trim())return;const {data,error}=await getSupabase().from('study_notes').insert({title:title.trim(),body}).select().single();if(error){setMessage(error.message);return;}setNotes([data,...notes]);setTitle('');setBody('');setMessage('Note enregistrée.');}
  async function addTask(e){e.preventDefault();if(!title.trim())return;const {data,error}=await getSupabase().from('study_tasks').insert({title:title.trim(),due_at:due||null}).select().single();if(error){setMessage(error.message);return;}setTasks([data,...tasks]);setTitle('');setDue('');setMessage('Objectif ajouté.');}
  async function addSchedule(e){e.preventDefault();if(!title.trim()||!sessionDate)return;const {data,error}=await getSupabase().from('study_schedules').insert({title:title.trim(),starts_at:new Date(sessionDate).toISOString(),duration_minutes:Number(duration)}).select().single();if(error){setMessage(error.message);return;}setSchedules([...schedules,data].sort((a,b)=>new Date(a.starts_at)-new Date(b.starts_at)));setTitle('');setSessionDate('');setMessage('Séance planifiée.');}
  async function toggleTask(task){const {error}=await getSupabase().from('study_tasks').update({completed:!task.completed}).eq('id',task.id);if(error){setMessage(error.message);return;}setTasks(tasks.map(t=>t.id===task.id?{...t,completed:!t.completed}:t));}
  async function askTutor(e){e.preventDefault();if(!question.trim())return;if(!tutorAccess){setMessage('Activez le Professeur IA pour 200 FCFA ou passez à Premium.');return;}setBusy(true);setAnswer('');setMessage('');try{const res=await fetch('/api/tutor',{method:'POST',headers:{'content-type':'application/json',authorization:`Bearer ${session.access_token}`},body:JSON.stringify({question,mode:'teacher'})});const data=await res.json();if(!res.ok)throw new Error(data.error||'Réponse indisponible.');setAnswer(data.answer);}catch(err){setMessage(err.message);}finally{setBusy(false);}}
  const formatTime=()=>`${String(Math.floor(seconds/60)).padStart(2,'0')}:${String(seconds%60).padStart(2,'0')}`;
  return <main className="shell workspace-shell">
    <div className="workspace-layout"><aside className="workspace-nav surface">{NAV.map(([id,label,icon])=><button key={id} className={`nav-item ${tab===id?'active':''}`} onClick={()=>{setTab(id);setMessage('');}}><span><Icon name={icon} size={18} /></span>{label}{(id==='tutor'&&!tutorAccess)||(['groups','teacher','admin'].includes(id)&&!premium)&&<small>PRO</small>}</button>)}</aside>
    <section className="workspace-main"><div className="workspace-heading"><div><div className="eyebrow">Organiser</div><h1>{NAV.find(n=>n[0]===tab)?.[1]}</h1><p className="muted">Notes, devoirs, planning et minuteur de concentration.</p></div></div>
    {message&&<p className="notice" role="status">{message}</p>}
    {tab==='plan'&&<RevisionPlanner onSaved={()=>getSupabase().from('study_schedules').select('*').order('starts_at',{ascending:true}).then(({data})=>setSchedules(data||[]))}/>}
    {tab==='essay'&&<EssayCorrector token={session.access_token} allowed={tutorAccess}/>}
    {tab==='focus'&&<article className="surface panel focus-card"><h2>Concentration</h2><div className="timer">{formatTime()}</div><div className="form-actions"><button className="btn" onClick={()=>setRunning(!running)}>{running?'Pause':'Démarrer'}</button><button className="btn secondary" onClick={()=>{setRunning(false);setSeconds(1500);}}>Réinitialiser</button></div><p className="muted small-note">Pomodoro : 25 minutes de travail.</p></article>}
    {tab==='notes'&&<><form className="surface panel" onSubmit={addNote}><h2>Créer une note</h2><input className="input" placeholder="Titre de la note" value={title} onChange={e=>setTitle(e.target.value)} required/><textarea className="input textarea" placeholder="Écrivez vos notes de cours…" value={body} onChange={e=>setBody(e.target.value)} rows={5}/><button className="btn">Enregistrer la note</button></form><div className="note-grid">{notes.map(n=><article className="surface panel" key={n.id}><h3>{n.title}</h3><p>{n.body}</p><small className="muted">Modifié le {new Date(n.updated_at).toLocaleDateString('fr-FR')}</small></article>)}</div></>}
    {tab==='tasks'&&<><form className="surface panel" onSubmit={addTask}><h2>Ajouter un devoir ou objectif</h2><input className="input" placeholder="Ex. Réviser les fonctions" value={title} onChange={e=>setTitle(e.target.value)} required/><label className="field">Échéance<input className="input" type="datetime-local" value={due} onChange={e=>setDue(e.target.value)}/></label><button className="btn">Ajouter</button></form><article className="surface panel"><h2>Ma liste</h2>{tasks.map(t=><label className="task-row" key={t.id}><input type="checkbox" checked={t.completed} onChange={()=>toggleTask(t)}/><span className={t.completed?'done':''}>{t.title}</span>{t.due_at&&<small className="muted">{new Date(t.due_at).toLocaleString('fr-FR')}</small>}</label>)}</article></>}
    {tab==='schedule'&&<><form className="surface panel" onSubmit={addSchedule}><h2>Planifier une séance</h2><input className="input" placeholder="Matière ou sujet" value={title} onChange={e=>setTitle(e.target.value)} required/><label className="field">Date et heure<input className="input" type="datetime-local" value={sessionDate} onChange={e=>setSessionDate(e.target.value)} required/></label><label className="field">Durée (minutes)<input className="input" type="number" min="5" max="600" value={duration} onChange={e=>setDuration(e.target.value)}/></label><button className="btn">Enregistrer la séance</button></form><article className="surface panel"><h2>Mon planning</h2>{schedules.length?schedules.map(s=><div className="task-row" key={s.id}><strong>{s.title}</strong><span>{new Date(s.starts_at).toLocaleString('fr-FR')} · {s.duration_minutes} min</span></div>):<p>Aucune séance planifiée.</p>}</article></>}
    </section></div></main>;
}
