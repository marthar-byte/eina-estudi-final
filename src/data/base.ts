export type Answer = { id: string, text: string }
export type Question = { id: string; seminarId: string; seminarName: string; prompt: string; answers: Answer[]; correctAnswerId: string }
export const baseData: Question[] = [
  {
    "id": "q1",
    "seminarId": "S-seminari-1",
    "seminarName": "Seminari 1",
    "prompt": "Exemple: què és 2+2?",
    "answers": [
      {
        "id": "a0",
        "text": "3"
      },
      {
        "id": "a1",
        "text": "4"
      },
      {
        "id": "a2",
        "text": "5"
      },
      {
        "id": "a3",
        "text": "22"
      }
    ],
    "correctAnswerId": "a1"
  },
  {
    "id": "q2",
    "seminarId": "S-seminari-2",
    "seminarName": "Seminari 2",
    "prompt": "Exemple: capital de França?",
    "answers": [
      {
        "id": "a0",
        "text": "Madrid"
      },
      {
        "id": "a1",
        "text": "Roma"
      },
      {
        "id": "a2",
        "text": "París"
      },
      {
        "id": "a3",
        "text": "Lió"
      }
    ],
    "correctAnswerId": "a2"
  }
]
