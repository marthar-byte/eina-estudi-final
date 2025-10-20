import React, { useEffect, useMemo, useState } from 'react'
import { HomePage } from './pages/HomePage'
import { QuizPage, ResultViewData } from './pages/QuizPage'
import { baseData, Question } from './data/base'
import { cloudLoad, cloudSaveDebounced, cloudSaveNow } from './sync'

type View =
  | { name:'home' }
  | { name:'quiz', questionIds:string[], source:'seminar'|'random'|'review' }
  | { name:'results', result: ResultViewData }

const LS_WRONG='wrongRepo'
const LS_QUESTIONS='questionsRepo'
const LS_BLIND='blindGlobal'
const LS_DARK='darkMode'

export type WrongRepoItem = {
  questionId:string
  firstAddedAt:number
  lastSeenAt:number
  timesWrong:number
  seminarId:string
}

function loadWrongRepo():WrongRepoItem[]{ return JSON.parse(localStorage.getItem(LS_WRONG)||'[]') }
function saveWrongRepo(items:WrongRepoItem[]){ localStorage.setItem(LS_WRONG, JSON.stringify(items)) }

function loadQuestions():Question[]{
  const raw = localStorage.getItem(LS_QUESTIONS)
  if(raw){
    try { return JSON.parse(raw) as Question[] } catch{ /* fallthrough */ }
  }
  localStorage.setItem(LS_QUESTIONS, JSON.stringify(baseData))
  return baseData
}
function saveQuestions(qs:Question[]){ localStorage.setItem(LS_QUESTIONS, JSON.stringify(qs)) }

// petit switch iOS
function IOSwitch({checked, onChange, ariaLabel}:{checked:boolean; onChange:(v:boolean)=>void; ariaLabel?:string}) {
  return (
    <label className="switch cursor-pointer select-none" aria-label={ariaLabel||'switch'}>
      <input type="checkbox" checked={checked} onChange={e=>onChange(e.target.checked)} />
      <span className="slider"><span className="knob" /></span>
    </label>
  )
}

// color per seminari
function seminarColorMap(questions:Question[]){
  const ids = Array.from(new Set(questions.map(q=>q.seminarId)))
  const palette = ['#ef4444','#f59e0b','#10b981','#3b82f6','#8b5cf6','#ec4899','#14b8a6','#22c55e','#eab308','#0ea5e9']
  const map = new Map<string,string>()
  ids.forEach((id,i)=> map.set(id, palette[i%palette.length]))
  return map
}

export default function App(){
  const [view,setView]=useState<View>({name:'home'})
  const [questions,setQuestions]=useState<Question[]>(loadQuestions())
  const [wrongRepo,setWrongRepo]=useState<WrongRepoItem[]>(loadWrongRepo())
  const [blind,setBlind]=useState<boolean>(()=> localStorage.getItem(LS_BLIND)==='true')
  const [dark,setDark]=useState<boolean>(()=> localStorage.getItem(LS_DARK)==='true')
  const [syncState, setSyncState] = useState<'idle'|'saving'|'ok'|'error'>('idle')

  useEffect(()=>{ document.documentElement.setAttribute('data-theme', dark?'dark':'light'); localStorage.setItem(LS_DARK, String(dark)) },[dark])
  function toggleBlind(b:boolean){ setBlind(b); localStorage.setItem(LS_BLIND,String(b)) }

  async function handleSyncNow(){
    try{
      setSyncState('saving')
      await cloudSaveNow(questions, wrongRepo)
      setSyncState('ok')
      setTimeout(()=> setSyncState('idle'), 1000)
    }catch{
      setSyncState('error')
      setTimeout(()=> setSyncState('idle'), 1500)
    }
  }

  // carregar dades del núvol si cal (opcional)
  useEffect(()=>{ (async()=>{
    try{
      const cloud = await cloudLoad()
      if(cloud?.questions){ setQuestions(cloud.questions); saveQuestions(cloud.questions) }
      if(cloud?.wrongRepo){ setWrongRepo(cloud.wrongRepo); saveWrongRepo(cloud.wrongRepo) }
    }catch{/*ignore*/}
  })() },[])

  const seminars = useMemo(()=>{
    const map = new Map<string,{id:string,name:string,count:number}>()
    for(const q of questions){
      const ex = map.get(q.seminarId) || { id:q.seminarId, name:q.seminarName, count:0 }
      ex.count++; ex.name = q.seminarName
      map.set(q.seminarId, ex)
    }
    return Array.from(map.values()).sort((a,b)=>a.name.localeCompare(b.name))
  },[questions])

  const semColors = useMemo(()=> seminarColorMap(questions), [questions])

  function addQuestions(newQs:Question[]){
    const byId=new Set(questions.map(q=>q.id))
    const merged=[...questions]
    for(const q of newQs){ if(!byId.has(q.id)) merged.push(q) }
    setQuestions(merged); saveQuestions(merged)
    cloudSaveDebounced(merged, wrongRepo)
  }

  function updateQuestion(q:Question){
    const next = questions.map(x=> x.id===q.id ? q : x)
    setQuestions(next); saveQuestions(next)
    cloudSaveDebounced(next, wrongRepo)
  }

  function deleteQuestion(id:string){
    const next = questions.filter(q=>q.id!==id)
    setQuestions(next); saveQuestions(next)
    const nextWrong = wrongRepo.filter(w=> next.some(q=>q.id===w.questionId))
    setWrongRepo(nextWrong); saveWrongRepo(nextWrong)
    cloudSaveDebounced(next, nextWrong)
  }

  function deleteSeminar(seminarId:string){
    if(!window.confirm('Segur que vols eliminar el seminari i TOTES les seves preguntes?')) return
    const next = questions.filter(q=>q.seminarId!==seminarId)
    setQuestions(next); saveQuestions(next)
    const nextWrong = wrongRepo.filter(w=> next.some(q=>q.id===w.questionId))
    setWrongRepo(nextWrong); saveWrongRepo(nextWrong)
    cloudSaveDebounced(next, nextWrong)
  }

  function renameSeminar(seminarId:string, newName:string){
    const next = questions.map(q=> q.seminarId===seminarId ? {...q, seminarName: newName} : q)
    setQuestions(next); saveQuestions(next)
    cloudSaveDebounced(next, wrongRepo)
  }

  function startSeminarReview(seminarId:string){
    const all = questions.filter(q=>q.seminarId===seminarId)
    const wrongIds = new Set(wrongRepo.filter(w=>w.seminarId===seminarId).map(w=>w.questionId))
    const ids = all.filter(q=>wrongIds.has(q.id)).map(q=>q.id)
    if(ids.length===0){ alert('No tens errades en aquest seminari. 👌'); return }
    setView({ name:'quiz', questionIds: ids, source:'review' })
  }

  function startSeminarFull(seminarId:string){
    const ids = questions.filter(q=>q.seminarId===seminarId).map(q=>q.id)
    if(ids.length===0){ alert('Aquest seminari no té preguntes.'); return }
    setView({ name:'quiz', questionIds: ids, source:'seminar' })
  }

  function startRandom(randSel:string[], perSem:number){
    const ids:string[]=[]
    const bySem = new Map<string, Question[]>()
    for(const q of questions){
      if(randSel.includes(q.seminarId)){
        const arr = bySem.get(q.seminarId) || []
        arr.push(q); bySem.set(q.seminarId, arr)
      }
    }
    for(const sid of randSel){
      const arr = (bySem.get(sid)||[]).slice()
      for(let i=arr.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [arr[i],arr[j]]=[arr[j],arr[i]] }
      ids.push(...arr.slice(0, perSem).map(q=>q.id))
    }
    if(ids.length===0){ alert('Cap pregunta seleccionada.'); return }
    setView({ name:'quiz', questionIds: ids, source:'random' })
  }

  function handleFinished(result: ResultViewData){ setView({ name:'results', result }) }

  function pushWrongsToRepo(ids:string[]){
    if(ids.length===0){ alert('No hi ha errades en aquest test.'); return }
    const existingIds = new Set(wrongRepo.map(r=>r.questionId))
    const newIds = ids.filter(id=>!existingIds.has(id))
    if(newIds.length===0){ alert('No hi ha errades noves per afegir.'); return }
    if(!window.confirm(`Vols afegir ${newIds.length} errades noves al dipòsit?`)) return

    const byId=new Map(wrongRepo.map(r=>[r.questionId,r])); const now=Date.now()
    for(const qid of newIds){
      const q=questions.find(x=>x.id===qid)!
      const ex=byId.get(qid)
      if(ex){ ex.lastSeenAt=now; ex.timesWrong+=1 }
      else { byId.set(qid,{questionId:qid, firstAddedAt:now, lastSeenAt:now, timesWrong:1, seminarId:q.seminarId}) }
    }
    const arr=Array.from(byId.values()); setWrongRepo(arr); saveWrongRepo(arr)
    cloudSaveDebounced(questions, arr)
    alert('Errades noves afegides correctament al dipòsit.')
  }

  function clearWrongFiltered(ids:string[]){
    const left = wrongRepo.filter(x=>!ids.includes(x.questionId))
    setWrongRepo(left); saveWrongRepo(left)
    cloudSaveDebounced(questions, left)
  }

  function startWrongRandom(n:number){
    const pool = wrongRepo
      .map(w=>w.questionId)
      .filter(id => questions.some(q=>q.id===id))
    if(pool.length===0){ alert('No tens errades al dipòsit.'); return }
    const ids = pool.slice()
    for(let i=ids.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [ids[i],ids[j]]=[ids[j],ids[i]] }
    const pick = ids.slice(0, n)
    setView({ name:'quiz', questionIds: pick, source:'review' })
  }

  function removeWrong(id:string){
    clearWrongFiltered([id])
  }

  function goHome(){ setView({ name:'home' }) }

  return (
    <div className='min-h-screen p-6 max-w-6xl mx-auto'>
      <header className='flex items-center justify-between mb-6'>
        <h1 className='text-3xl font-bold'>Eina d'estudi</h1>
        <div className='right flex items-center gap-3'>
          <button className='btn btn-secondary' onClick={handleSyncNow}>
            {syncState==='saving'?'Guardant…':syncState==='ok'?'Desat!':syncState==='error'?'Error':'Sincronitza ara'}
          </button>
          <span className='subtitle'>Blind</span>
          <IOSwitch checked={blind} onChange={toggleBlind} ariaLabel='Blind test' />
          <span className='subtitle'>Dark</span>
          <IOSwitch checked={dark} onChange={setDark} ariaLabel='Dark mode' />
        </div>
      </header>

      {view.name==='home' && <HomePage
        seminars={seminars}
        questions={questions}
        wrongRepo={wrongRepo}
        blindGlobal={blind}
        semColors={semColors}
        onStartSeminarFromWrong={startSeminarReview}
        onStartSeminarFull={startSeminarFull}
        onStartRandom={startRandom}
        onAddQuestions={addQuestions}
        onUpdateQuestion={updateQuestion}
        onDeleteQuestion={deleteQuestion}
        onDeleteSeminar={deleteSeminar}
        onRenameSeminar={renameSeminar}
        onStartWrongRandom={startWrongRandom}
        onRemoveWrong={removeWrong}
      />}

      {view.name==='quiz' && (
        <QuizPage
          key={String(blind)}
          questions={questions}
          ids={view.questionIds}
          externalBlind={blind}
          semColors={semColors}
          onFinish={handleFinished}
          onCancel={goHome}
        />
      )}

      {view.name==='results' && (
        <div className='space-y-6'>
          <button className='btn btn-ghost' onClick={goHome}>← Tornar a l’Inici</button>
          <h2 className='title'>Resultats</h2>
          <ResultsChart correct={view.result.correct} wrong={view.result.wrong} unanswered={view.result.unanswered} />
          <div className='flex gap-3'>
            <button className='btn btn-primary' onClick={()=>pushWrongsToRepo(view.result.wrongIds)}>Afegeix errades al dipòsit</button>
            <button className='btn btn-secondary' onClick={()=>clearWrongFiltered(view.result.wrongIds)}>Marca errades com revisades</button>
          </div>
          <WrongList questions={questions} wrongIds={view.result.wrongIds} />
        </div>
      )}
    </div>
  )
}

function ResultsChart({correct, wrong, unanswered}:{correct:number, wrong:number, unanswered:number}){
  const total = Math.max(1, correct+wrong+unanswered)
  const c = 100, r = 80
  const frac = (n:number)=> (n/total)*2*Math.PI
  const seg = (start:number, portion:number)=>{
    const end = start + frac(portion)
    const sx = c + r*Math.cos(start), sy=c + r*Math.sin(start)
    const ex = c + r*Math.cos(end),   ey=c + r*Math.sin(end)
    const large = portion/total > .5 ? 1 : 0
    const d = `M ${c} ${c} L ${sx} ${sy} A ${r} ${r} 0 ${large} 1 ${ex} ${ey} Z`
    return { d }
  }
  const sC = 0
  const sW = sC + frac(correct)
  const sU = sW + frac(wrong)
  const pc = seg(sC, correct)
  const pw = seg(sW, wrong)
  const pu = seg(sU, unanswered)
  return (
    <div className='card inline-block'>
      <svg width='200' height='200' viewBox='0 0 200 200'>
        <path {...pc} fill='#16a34a' />
        <path {...pw} fill='#dc2626' />
        <path {...pu} fill='#e5e7eb' />
        <circle cx={100} cy={100} r={80} fill='none' stroke='#fff' strokeWidth='2'/>
      </svg>
      <div className='flex gap-4 text-sm justify-center pb-2'>
        <span><span style={{display:'inline-block',width:12,height:12,background:'#16a34a',borderRadius:2,marginRight:6}}/>Correctes ({correct})</span>
        <span><span style={{display:'inline-block',width:12,height:12,background:'#dc2626',borderRadius:2,marginRight:6}}/>Errades ({wrong})</span>
        <span><span style={{display:'inline-block',width:12,height:12,background:'#e5e7eb',borderRadius:2,marginRight:6}}/>No contestades ({unanswered})</span>
      </div>
    </div>
  )
}

function WrongList({questions, wrongIds}:{questions:Question[], wrongIds:string[]}){
  const wrongQs = wrongIds.map(id=>questions.find(q=>q.id===id)).filter(Boolean) as Question[]
  return (
    <div className='card'>
      <h3 className='font-semibold mb-2'>Preguntes errades</h3>
      {wrongQs.length===0 && <p className='subtitle'>Cap errada 🎉</p>}
      <div className='space-y-4'>
        {wrongQs.map(q=> (
          <div key={q.id} className='border-t pt-3'>
            <p className='font-medium mb-2'>{q.prompt}</p>
            <ul className='space-y-1'>
              {q.answers.map(a=>{
                const isCorrect=a.id===q.correctAnswerId
                return <li key={a.id} className={isCorrect?'text-green-700':'text-red-700'}>• {a.text}</li>
              })}
            </ul>
          </div>
        ))}
      </div>
    </div>
  )
}
