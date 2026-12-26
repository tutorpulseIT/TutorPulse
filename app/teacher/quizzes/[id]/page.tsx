'use client'

import { use } from 'react'
import { QuizEditor } from '../../../../components/quiz-form'

export default function EditQuizPage({ params }: { params: Promise<{ id: string }> }) { return <QuizEditor id={use(params).id} /> }
