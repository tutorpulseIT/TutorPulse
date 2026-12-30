'use client'

import Link from 'next/link'
import { CheckCircle2, Circle, Clock, GraduationCap, PlayCircle } from 'lucide-react'
import { api, formatPrice, plural, useAction, useApi } from '../../../lib/client'
import { useSession } from '../../../components/session'
import { eligibleFor, notEligible, programLevels, studentGroups, type Program } from '../../../lib/models'
import { ClassPicker, useMyClass } from '../../../components/class-picker'
import { ProgramProgress } from '../../../components/programs'
import { programDisclaimer } from '../../../components/certificate'
import { Alert, Button, Empty, Load, PageHead, useFeedback } from '../../../components/ui'

const states = { completed: [CheckCircle2, 'Completed'], active: [PlayCircle, 'In progress'], pending: [Clock, 'Awaiting payment'] } as const

function ProgramCard({ program, onJoin }: { program: Program; onJoin: () => void }) {
  const { toast } = useFeedback()
  const { user } = useSession()
  const join = useAction(async () => {
    const { waiting } = await api<{ waiting: number }>(`student/programs/${program.id}/enrollment`, { method: 'POST' })
    toast(waiting ? `You joined ${program.title}. ${plural(waiting, 'paid course')} will open once payment is confirmed.` : `You joined ${program.title}.`); onJoin()
  })
  const missing = program.courses.filter(course => !course.status)
  const price = missing.reduce((sum, course) => sum + course.priceCents, 0)
  // Courses still to join must all be for this student's class.
  const blocked = missing.length > 0 && !program.enrolledAt && !eligibleFor(program.studentGroup, user?.classGroup)
  return <article className="card stack-md"><ProgramProgress program={program} />
    {program.description && <p className="muted">{program.description}</p>}
    <ul className="list">{program.courses.map(course => { const [Icon, label] = states[course.status as keyof typeof states] ?? [Circle, 'Not enrolled']; return <li key={course.id} className="list-item"><Icon size={18} aria-hidden className={course.status === 'completed' ? 'done-mark' : 'muted'} /><div className="grow"><Link className="strong" href={`/student/${course.status && course.status !== 'pending' ? 'courses' : 'explore'}/${course.id}`}>{course.title}</Link><div className="muted small">{label} · {plural(course.credits, 'credit')} · {formatPrice(course.priceCents)}</div></div></li> })}</ul>
    {blocked ? <Alert tone="warning">{notEligible('program', program.studentGroup, user?.classGroup)}</Alert> : (!program.enrolledAt || missing.length > 0) && (missing.some(course => !course.available) ? <Alert>Enrollment is closed for part of this program right now.</Alert>
      : <div className="stack-sm"><Button busy={join.busy} onClick={() => void join.run()}>{program.enrolledAt ? 'Enroll in the remaining courses' : missing.length ? `Enroll in ${plural(missing.length, 'course')}` : 'Claim this program'}</Button>{price > 0 && <span className="muted small">Total for paid courses: {formatPrice(price)}. We confirm payment with you directly.</span>}</div>)}
    {join.error && <Alert tone="error">{join.error}</Alert>}</article>
}

export default function ProgramsPage() {
  const data = useApi<{ programs: Program[] }>('student/programs')
  const mine = useMyClass()
  const order = (program: Program) => (studentGroups as readonly string[]).indexOf(program.studentGroup)
  // Programs for the chosen class, plus any the student has already joined.
  const shown = (programs: Program[]) => programs.filter(program => !mine.group || program.enrolledAt || ['All', mine.group].includes(program.studentGroup)).sort((a, b) => order(a) - order(b))
  return <div className="stack"><PageHead title="Programs" text="Complete every course in a program to earn its certificate." />
    <ClassPicker mine={mine} />
    <Load from={data}>{({ programs }) => shown(programs).length ? <>{Object.entries(programLevels).map(([level, heading]) => { const items = shown(programs).filter(program => program.level === level); return items.length ? <section key={level} className="stack-md"><h2>{heading}</h2><div className="grid-2" style={{ alignItems: 'start' }}>{items.map(program => <ProgramCard key={program.id} program={program} onJoin={data.reload} />)}</div></section> : null })}<p className="muted small">{programDisclaimer}</p></> : <div className="card"><Empty icon={<GraduationCap size={20} />} title="No programs here yet" text="Try another class. Programs appear once they are published." /></div>}</Load></div>
}
