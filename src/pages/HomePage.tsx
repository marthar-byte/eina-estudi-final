import React, { useEffect, useMemo, useState } from 'react'
import type { Question } from '../data/base'

type Seminar = { id: string, name: string, count: number }
type WrongRepoItem = { questionId: string, firstAddedAt: number, lastSeenAt: number, timesWrong: number, seminarId: string }

function uid(prefix='q'){ return prefix + Math.random().toString(36).slice(2,9) }
const LS_DRAFT_SEMS = 'draftSeminars_v1'

/** Helper: descarrega un Blob com a fitxer */
function downloadBlob(blob: Blob, filename: string){
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = filename
  document.body.appendChild(a); a.click()
  a.remove(); URL.revokeObjectURL(url)
}

/** Exporta CSV amb totes les preguntes */
function toCSV(questions: Question[]){
  const esc = (s:string)=> '"' + (s??'').replace(/"/g,'""') + '"'
  const rows: string[] = []
  rows.push(['seminarId','seminarName','questionId','prompt','answers','correctAnswerId'].join(','))
  for(const q of questions){
    const answers = q.answers.map(a=>`${a.id}:${a.text.replace(/\n/g,' ')}`).join(' | ')
    rows.push([q.seminarId,q.seminarName,q.id,q.prompt.replace(/\n/g,' '),answers,q.correctAnswerId].map(esc).join(','))
  }
  return rows.join('\n')
}

/** Parser d’importació des de text — (el mantenim per si el reaprofites aviat) */
function parsePasted(text: string, defaultSemId='S?', defaultSemName='Seminari?'): Question[] {
  const lines = text.split(/\r?\n/).map(l=>l.trim())
  let currentSemId = defaultSemId, currentSemName = defaultSemName
  const out: Question[] = []
  let qPrompt: string | null = null
  let opts: {text: string, correct: boolean}[] = []

  function flush(){
    if(!qPrompt || opts.length===0) return
    const answers = opts.slice(0,4).map((o,i)=>({ id:'a'+i, text:o.text.replace(/\*\*/g,'') }))
    const correctIndex = Math.max(0, opts.findIndex(o=>o.correct))
    const correctId = answers[Math.max(0, Math.min(answers.length-1, correctIndex))]?.id || 'a0'
    out.push({ id: uid(), seminarId: currentSemId, seminarName: currentSemName, prompt: qPrompt, answers, correctAnswerId: correctId })
    qPrompt=null; opts=[]
  }

  for(const raw0 of lines){
    const raw = raw0.trim()
    if(!raw) continue
    const seminarMatch = raw.match(/^(.+?):\s*(.+)$/)
    if(seminarMatch && !/^\d+[\).\s]/.test(raw)){
      currentSemName = seminarMatch[2].trim()
      currentSemId = currentSemName.toLowerCase().replace(/\s+/g,'-').replace(/[^a-z0-9\-]/g,'') || uid('S')
      continue
    }
    const qMatch = raw.match(/^\d+[\).\s]+(.+)/)
    if(qMatch){ flush(); qPrompt = qMatch[1].trim(); opts=[]; continue }
    const aMatch = raw.match(/^[a-dA-D][\)\.]\s+(.+)/)
    if(aMatch){
      const txt = aMatch[1].trim()
      const correct = /\*\*(.+)\*\*/.test(txt)
      opts.push({ text: txt, correct }); continue
    }
  }
  flush()
  return out
}

export function HomePage(props: {
  seminars: Seminar[]
  questions: Question[]
  wrongRepo: WrongRepoItem[]
  blindGlobal: boolean
  semColors: Map<string,string>
  onStartSeminarFromWrong: (seminarId: string)=>void
  onStartSeminarFull: (seminarId: string)=>void
  onStartRandom: (seminarIds: string[], perSem: number)=>void
  onAddQuestions: (qs: Question[])=>void
  onUpdateQuestion: (q: Question)=>void
  onDeleteQuestion: (id: string)=>void
  onDeleteSeminar: (seminarId:string)=>void
  onRenameSeminar: (seminarId:string, newName:string)=>void
  onStartWrongRandom: (n:number)=>void
  onRemoveWrong: (questionId:string)=>void
}) {
  /** Toolbar: export */
  function exportCSV(){
    const csv = toCSV(props.questions)
    downloadBlob(new Blob([csv], {type:'text/csv;charset=utf-8'}), 'preguntes.csv')
  }

  /** ===== Draft seminaris (independents de l’alta de preguntes) ===== */
  type DraftSem = { id:string, name:string }
  const [draftSeminars, setDraftSeminars] = useState<DraftSem[]>(()=>{
    try{ return JSON.parse(localStorage.getItem(LS_DRAFT_SEMS)||'[]') }catch{ return [] }
  })
  useEffect(()=>{ localStorage.setItem(LS_DRAFT_SEMS, JSON.stringify(draftSeminars)) },[draftSeminars])

  const [newSemName, setNewSemName] = useState('')
  function createDraftSem(){
    const name = newSemName.trim()
    if(!name){ alert('Posa un nom de seminari.'); return }
    const id = name.toLowerCase().replace(/\s+/g,'-').replace(/[^a-z0-9\-]/g,'') || uid('S')
    if(draftSeminars.some(s=>s.id===id) || props.seminars.some(s=>s.id===id)){
      alert('Ja existeix un seminari amb aquest identificador.')
      return
    }
    setDraftSeminars(prev=> [...prev, {id, name}])
    setNewSemName('')
  }
  function removeDraft(id:string){
    setDraftSeminars(prev=> prev.filter(s=>s.id!==id))
  }

   /** ===== 1) SEMINARIS en targetes (paperera a baix dreta) ===== */
  const seminarButtons = (
    <section className="card section">
      <div className="flex items-center justify-between mb-2">
        <h2 className="font-semibold">Seminaris</h2>
        <button className="btn btn-secondary" onClick={exportCSV}>Descarrega informe (CSV)</button>
      </div>
      <p className="subtitle mb-3">
        Prem un seminari per començar-lo sencer.  
        Pots eliminar-lo amb la paperera (avall a la dreta).
      </p>

      <div className="grid-sems">
        {props.seminars.map(s=>{
          const bg = props.semColors.get(s.id) || '#e5e7eb'
          return (
            <div
              key={s.id}
              className="seminar-card"
              style={{ background: `${bg}15`, borderColor: `${bg}60` }}
            >
              {/* Número de preguntes - part superior esquerra */}
              <div className="top-info">
                <span className="count chip">{s.count}</span>
              </div>

              {/* Nom central */}
              <button
                className="center-btn"
                onClick={()=>props.onStartSeminarFull(s.id)}
                title={`${s.name} · ${s.count} preguntes`}
              >
                <span className="name">{s.name}</span>
              </button>

              {/* Icona paperera - part inferior dreta */}
              <div className="bottom-info right">
                <button
                  className="btn-icon delete"
                  title="Esborra seminari"
                  aria-label={`Esborra ${s.name}`}
                  onClick={()=>{
                    if(confirm(`Segur que vols eliminar el seminari «${s.name}» i totes les seves preguntes?`)){
                      props.onDeleteSeminar(s.id)
                    }
                  }}
                >
                  🗑️
                </button>
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )


  /** ===== 2) TEST ALEATORI (toggle 5/10) ===== */
  const [randSel, setRandSel] = useState<string[]>([])
  const [perSem, setPerSem] = useState<5|10>(5)

  const randomSection = (
    <section className="card section">
      <h2 className="font-semibold">Test aleatori</h2>
      <div className="mb-2">
        <p className="subtitle">Selecciona seminaris (multiselecció):</p>
        <div className="chips-wrap">
          {props.seminars.map(s=>{
            const sel = randSel.includes(s.id)
            const bg = props.semColors.get(s.id) || '#e5e7eb'
            return (
              <button
                key={s.id}
                className={`chip-btn ${sel?'active':''}`}
                style={{ borderColor: `${bg}80` }}
                onClick={()=> setRandSel(prev => sel ? prev.filter(x=>x!==s.id) : [...prev, s.id])}
              >
                {s.name} <span className="chip">{s.count}</span>
              </button>
            )
          })}
        </div>
      </div>
      <div className="flex items-center gap-3">
        <span className="subtitle">Preguntes per seminari</span>
        <div className="segmented" role="tablist" aria-label="Per seminari">
          <button role="tab" aria-selected={perSem===5} className={perSem===5?'on':''} onClick={()=>setPerSem(5)}>5</button>
          <button role="tab" aria-selected={perSem===10} className={perSem===10?'on':''} onClick={()=>setPerSem(10)}>10</button>
        </div>
        <button className="btn btn-primary ml-auto" onClick={()=> props.onStartRandom(randSel, perSem)} disabled={randSel.length===0}>
          Comença
        </button>
      </div>
      <p className="subtitle mt-2">Mode actual: {props.blindGlobal ? 'Blind' : 'No blind'}.</p>
    </section>
  )

  /** ===== 3) REPOSITORI D’ERRADES ===== */
  const byId = useMemo(()=> new Map(props.questions.map(q=>[q.id,q])), [props.questions])
  const wrongs = useMemo(()=>{
    return props.wrongRepo
      .map(w=>({ w, q: byId.get(w.questionId) }))
      .filter(x=> !!x.q) as {w:WrongRepoItem, q:Question}[]
  },[props.wrongRepo, byId])

  const wrongsSection = (
    <section className="card section">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">Repositori d’errades</h2>
        <div className="flex items-center gap-2">
          <button className="btn btn-secondary" onClick={()=>props.onStartWrongRandom(10)}>Repàs 10</button>
          <button className="btn btn-secondary" onClick={()=>props.onStartWrongRandom(20)}>Repàs 20</button>
        </div>
      </div>

      {/* Llegenda de colors per seminari */}
      <div className="chips-wrap mt-2 mb-3">
        {props.seminars.map(s=>{
          const color = props.semColors.get(s.id) || '#e5e7eb'
          return (
            <span key={s.id} className="legend">
              <span className="legend-dot" style={{ background: color }} />
              {s.name}
            </span>
          )
        })}
      </div>

      {wrongs.length===0 && <div className="subtitle italic">No hi ha errades al dipòsit. 🎉</div>}

      <div className="stack-v">
        {wrongs.map(({w,q})=>{
          const color = props.semColors.get(q.seminarId) || '#e5e7eb'
          return (
            <div key={q.id} className="item" style={{ borderLeft: `6px solid ${color}` }}>
              <div className="flex items-start gap-2">
                <div className="flex-1">
                  <div className="font-medium">{q.prompt}</div>
                  <ul className="text-sm mt-1 list-disc pl-5">
                    {q.answers.map(a=> <li key={a.id}>{a.text}{a.id===q.correctAnswerId ? ' ✓' : ''}</li>)}
                  </ul>
                </div>
                <button className="btn btn-danger" onClick={()=>props.onRemoveWrong(q.id)}>Treu del dipòsit</button>
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )

  /** ===== 4) REPOSITORI DE PREGUNTES (filtre únic + correcte en verd) ===== */
  const [selectedSemId, setSelectedSemId] = useState<string>('') // selecció única
  const filteredQuestions = useMemo(()=>{
    if(!selectedSemId) return []
    return props.questions.filter(q=> q.seminarId===selectedSemId)
  },[props.questions, selectedSemId])

  const [editId, setEditId] = useState<string>('')
  const [edit, setEdit] = useState<Question|null>(null)
  function startEdit(q:Question){ setEditId(q.id); setEdit(JSON.parse(JSON.stringify(q))) }
  function saveEdit(){
    if(!edit) return
    props.onUpdateQuestion(edit)
    setEditId(''); setEdit(null)
  }

  const repoPreguntesSection = (
    <section className="card section">
      <h2 className="font-semibold">Repositori de preguntes</h2>
      <div className="mb-2">
        <p className="subtitle">Selecciona <strong>un</strong> seminari per veure les preguntes:</p>
        <div className="chips-wrap">
          {props.seminars.map(s=>{
            const sel = selectedSemId===s.id
            const bg = props.semColors.get(s.id) || '#e5e7eb'
            return (
              <button
                key={s.id}
                className={`chip-btn ${sel?'active':''}`}
                style={{ borderColor: `${bg}80` }}
                onClick={()=> setSelectedSemId(prev => prev===s.id ? '' : s.id) }
              >
                {s.name} <span className="chip">{s.count}</span>
              </button>
            )
          })}
        </div>
      </div>

      {!selectedSemId && (<div className="subtitle italic">Cap seminari seleccionat. Tria’n un per veure les preguntes.</div>)}

      {!!selectedSemId && (
        <div className="stack-v">
          {filteredQuestions.map(q=>(
            <div key={q.id} className="item">
              <div className="flex items-start gap-2">
                <div className="flex-1">
                  <div className="font-medium mb-1">{q.prompt}</div>
                  <ul className="answers-list">
                    {q.answers.map(a=>{
                      const isCorrect = a.id===q.correctAnswerId
                      return <li key={a.id} className={`ans-li ${isCorrect?'correct':''}`}>{a.text}</li>
                    })}
                  </ul>
                </div>
                <button className="btn btn-secondary" onClick={()=>startEdit(q)}>Edita</button>
                <button className="btn btn-danger" onClick={()=>props.onDeleteQuestion(q.id)}>Esborra</button>
              </div>

              {editId===q.id && edit && (
                <div className="mt-3 space-y-2">
                  <input className="w-full border rounded px-2 py-1" value={edit.prompt} onChange={e=>setEdit({...edit, prompt:e.target.value})} />
                  {edit.answers.map((a,i)=>(
                    <div key={a.id} className="flex items-center gap-2">
                      <input className="flex-1 border rounded px-2 py-1" value={a.text} onChange={e=>{
                        const next = edit.answers.slice(); next[i] = {...a, text:e.target.value}; setEdit({...edit, answers: next})
                      }} />
                      <label className="chip">
                        <input type="radio" checked={edit.correctAnswerId===a.id} onChange={()=> setEdit({...edit, correctAnswerId: a.id})} /> correcta
                      </label>
                    </div>
                  ))}
                  <div className="flex gap-2">
                    <button className="btn btn-primary" onClick={saveEdit}>Desa</button>
                    <button className="btn btn-secondary" onClick={()=>{ setEditId(''); setEdit(null) }}>Cancel·la</button>
                  </div>
                </div>
              )}
            </div>
          ))}
          {filteredQuestions.length===0 && <div className="subtitle italic">Sense preguntes en aquest seminari.</div>}
        </div>
      )}
    </section>
  )

  /** ===== 5) CREAR NOU SEMINARI (independent) ===== */
  const crearSeminariSection = (
    <section className="card section">
      <h2 className="font-semibold">Crear nou seminari</h2>
      <p className="subtitle">Aquesta acció és independent de l’afegit de preguntes.</p>
      <div className="flex gap-2 items-center">
        <input className="w-full border rounded px-3 py-2" placeholder="Nom del nou seminari"
          value={newSemName} onChange={e=>setNewSemName(e.target.value)} />
        <button className="btn btn-primary" onClick={createDraftSem}>Crea</button>
      </div>
      {draftSeminars.length>0 && (
        <>
          <p className="subtitle mt-3">Seminaris creats (pendents de preguntes):</p>
          <div className="chips-wrap mt-1">
            {draftSeminars.map(s=>(
              <span key={s.id} className="chip-btn" title={s.id}>
                {s.name}
                <button className="btn btn-ghost" onClick={()=>removeDraft(s.id)} aria-label="Elimina" style={{marginLeft:6}}>✕</button>
              </span>
            ))}
          </div>
        </>
      )}
    </section>
  )

  /** ===== 6) AFEGIR PREGUNTES (manual) — triant primer el seminari ===== */
  const [targetSemId, setTargetSemId] = useState<string>('') // selecció única per afegir preguntes
  function allSemOptions(): {id:string,name:string, source:'existing'|'draft'}[] {
    const existing = props.seminars.map(s=>({id:s.id, name:s.name, source:'existing' as const}))
    const drafts = draftSeminars.map(s=>({id:s.id, name:s.name, source:'draft' as const}))
    return [...drafts, ...existing]
  }
  function afterAddToSem(semId:string){
    // si era draft i ja s'ha afegit al menys 1 pregunta, el podem mantenir o netejar; optem per mantenir-lo
    setTargetSemId(semId)
  }

  const afegirPreguntesSection = (
    <section className="card section">
      <h2 className="font-semibold">Afegir preguntes (manual)</h2>
      <p className="subtitle">Tria primer el seminari i després afegeix la pregunta.</p>

      <div className="mb-2">
        <p className="subtitle">Seminari objectiu (selecció única):</p>
        <div className="chips-wrap">
          {allSemOptions().map(s=>{
            const sel = targetSemId===s.id
            const bg = props.semColors.get(s.id) || '#e5e7eb'
            return (
              <button
                key={s.id}
                className={`chip-btn ${sel?'active':''}`}
                style={{ borderColor: `${bg}80` }}
                onClick={()=> setTargetSemId(prev => prev===s.id ? '' : s.id) }
                title={s.source==='draft' ? 'Seminari (esborrany)' : 'Seminari'}
              >
                {s.name}{s.source==='draft' ? ' (nou)' : ''}
              </button>
            )
          })}
        </div>
      </div>

      <ManualAdder disabled={!targetSemId} onAdd={(q)=>{
        if(!targetSemId){ alert('Tria un seminari primer.'); return }
        // Troba nom
        const opt = allSemOptions().find(s=>s.id===targetSemId)
        const semName = opt?.name || 'Seminari?'
        const newQ: Question = {
          id: uid(),
          seminarId: targetSemId,
          seminarName: semName,
          prompt: q.prompt,
          answers: q.opts.map((t,i)=> ({ id:'a'+i, text:t })),
          correctAnswerId: 'a'+q.correct
        }
        props.onAddQuestions([newQ])
        afterAddToSem(targetSemId)
      }} />
    </section>
  )

  return (
    <div className="space-y-8">
      {seminarButtons}
      {randomSection}
      {wrongsSection}
      {repoPreguntesSection}
      {crearSeminariSection}
      {afegirPreguntesSection}
    </div>
  )
}

/** Component petit per afegir una pregunta manualment */
function ManualAdder({onAdd, disabled}:{onAdd:(x:{prompt:string, opts:string[], correct:number})=>void; disabled?:boolean}){
  const [form, setForm] = useState({ prompt:'', opts:['','','',''], correct:0 })
  return (
    <div className="space-y-2">
      <input className="w-full border rounded px-3 py-2" placeholder="Enunciat de la pregunta" value={form.prompt} onChange={e=>setForm({...form, prompt:e.target.value})} disabled={disabled} />
      {form.opts.map((o, i)=> (
        <div key={i} className="flex items-center gap-2">
          <input className="flex-1 border rounded px-3 py-2" placeholder={"Opció "+(i+1)} value={o} onChange={e=>{
            const next = [...form.opts]; next[i] = e.target.value; setForm({...form, opts: next})
          }} disabled={disabled} />
          <label className="chip"><input type="radio" disabled={disabled} checked={form.correct===i} onChange={()=> setForm({...form, correct:i})} /> correcta</label>
        </div>
      ))}
      <div className="flex gap-2">
        <button className="btn btn-primary" disabled={disabled} onClick={()=>{
          onAdd(form)
          setForm({ prompt:'', opts:['','','',''], correct:0 })
        }}>Afegir</button>
      </div>
    </div>
  )
}
