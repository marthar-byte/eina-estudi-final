
import React, { useEffect, useState } from 'react'
import type { Question } from '../data/base'
export type ResultViewData = { correct: number, wrong: number, unanswered: number, wrongIds: string[], unansweredIds: string[] }
type State = 'unanswered'|'selected'|'validating'|'validated-correct'|'validated-wrong'
export function QuizPage(props:{ questions:Question[]; ids:string[]; externalBlind?:boolean; semColors:Map<string,string>; onFinish:(r:ResultViewData)=>void; onCancel:()=>void }){
  const qs = props.ids.map(id=> props.questions.find(q=>q.id===id)).filter(Boolean) as Question[]
  const [index,setIndex]=useState(0)
  const [answers,setAnswers]=useState<Record<string,string|null>>({})
  const [states,setStates]=useState<Record<string,State>>(()=>Object.fromEntries(qs.map(q=>[q.id,'unanswered'])))
  const [blind,setBlind]=useState(!!props.externalBlind)
  useEffect(()=>{ setBlind(!!props.externalBlind) },[props.externalBlind])
  const current = qs[index]
  function chooseAnswer(q:Question, answerId:string){ setAnswers(p=>({...p,[q.id]:answerId})); if(blind){ setStates(p=>({...p,[q.id]:'selected'})) } else { setStates(p=>({...p,[q.id]:'validating'})); setTimeout(()=>{ const correct=answerId===q.correctAnswerId; setStates(p=>({...p,[q.id]: correct?'validated-correct':'validated-wrong'})) },100) } }
  function deselect(q:Question){ setAnswers(p=>({...p,[q.id]:null})); setStates(p=>({...p,[q.id]:'unanswered'})) }
  function finish(){ let correct=0,wrong=0,unanswered=0; const wrongIds:string[]=[], unansweredIds:string[]=[]; for(const q of qs){ const a=answers[q.id]; if(!a){unanswered++; unansweredIds.push(q.id); continue} if(a===q.correctAnswerId) correct++; else {wrong++; wrongIds.push(q.id)} } props.onFinish({correct,wrong,unanswered,wrongIds,unansweredIds}) }
  function stateColor(s:State){ return s==='unanswered'?'gray':(s==='selected'||s==='validating')?'blue':(s==='validated-correct'?'green':'red') }
  function go(n:number){ if(n>=0&&n<qs.length) setIndex(n) }
  const semBg = props.semColors.get(current.seminarId) || '#f3f4f6'
  return (<div className='space-y-4'>
    <div className='flex items-center gap-3'><button className='btn btn-ghost' onClick={props.onCancel}>← Sortir</button><span className='ml-auto subtitle'>Mode: {blind?'Blind':'No blind'} (canvia’l al toggle superior)</span></div>
    <div className='card'>
      <div className='subtitle mb-2' style={{background:`${semBg}80`, display:'inline-block', padding:'.1rem .5rem', borderRadius:'.5rem'}}>{current.seminarName}</div>
      <p className='subtitle mb-2'>Pregunta {index+1} de {qs.length}</p>
      <h2 className='text-xl font-semibold mb-4'>{current.prompt}</h2>
      <div className='flex flex-col gap-3'>{current.answers.map(a=>{ const selected=answers[current.id]===a.id; const st=states[current.id]; const isCorrect=a.id===current.correctAnswerId; const showCorrect=!blind&&(st==='validated-wrong'||st==='validated-correct'); const showWrong=!blind&&st==='validated-wrong'&&selected; let cls='answer'; if(selected&&(st==='selected'||st==='validating')) cls+=' selected'; if(showCorrect&&isCorrect) cls+=' correct'; if(showWrong) cls+=' wrong'; return (<div key={a.id} className={cls} onClick={()=>chooseAnswer(current,a.id)} role='radio' aria-checked={selected}>{a.text}</div>) })}</div>
      <div className='mt-3 flex gap-2'><button className='btn btn-secondary' onClick={()=>deselect(current)}>Deselecciona</button></div>
    </div>
    <div className='flex items-center gap-3'><button className='btn btn-secondary' onClick={()=>go(index-1)} disabled={index===0}>Anterior</button><button className='btn btn-primary' onClick={()=>go(index+1)} disabled={index===qs.length-1}>Següent</button><button className='btn btn-primary ml-auto' onClick={finish}>Finalitza test</button></div>
    <div className='card flex flex-wrap gap-2'>{qs.map((q,i)=>{ const col=stateColor(states[q.id]); const cls={gray:'index-btn index-gray',blue:'index-btn index-blue',green:'index-btn index-green',red:'index-btn index-red'}[col]; return (<button key={q.id} className={cls} onClick={()=>go(i)}>{i+1}</button>) })}</div>
  </div>) }
