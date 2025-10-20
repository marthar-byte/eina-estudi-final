
import { createClient } from '@supabase/supabase-js'
import type { Question } from './data/base'
import type { WrongRepoItem } from './App'

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string
const BUCKET = 'sync'
const FILE_Q = 'questions.json'
const FILE_W = 'wrongRepo.json'

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY)

async function downloadJSON(path: string){
  const { data, error } = await supabase.storage.from(BUCKET).download(path)
  if (error) throw error
  const text = await data.text()
  try { return JSON.parse(text) } catch { return null }
}

async function uploadJSON(path: string, obj: any){
  const blob = new Blob([JSON.stringify(obj)], { type: 'application/json' })
  const { error } = await supabase.storage.from(BUCKET).upload(path, blob, { upsert: true, contentType: 'application/json' })
  if (error) throw error
}

export async function cloudLoad(){
  const [q, w] = await Promise.allSettled([downloadJSON(FILE_Q), downloadJSON(FILE_W)])
  return {
    questions: q.status==='fulfilled' && Array.isArray(q.value) ? q.value as Question[] : null,
    wrongRepo: w.status==='fulfilled' && Array.isArray(w.value) ? w.value as WrongRepoItem[] : null
  }
}

let saveTimer: number | undefined
export function cloudSaveDebounced(questions: Question[], wrongRepo: WrongRepoItem[], delay=600){
  if (saveTimer) window.clearTimeout(saveTimer)
  saveTimer = window.setTimeout(async ()=>{
    await Promise.all([
      uploadJSON(FILE_Q, questions),
      uploadJSON(FILE_W, wrongRepo)
    ])
  }, delay)
}

export async function cloudSaveNow(questions: Question[], wrongRepo: WrongRepoItem[]){
  await Promise.all([
    uploadJSON(FILE_Q, questions),
    uploadJSON(FILE_W, wrongRepo)
  ])
}
