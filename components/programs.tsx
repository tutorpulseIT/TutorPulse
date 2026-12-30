import { plural } from '../lib/client'
import { programLevels, type Program } from '../lib/models'
import { Badge, ButtonLink, Progress } from './ui'

export const programPercent = (program: Program) => Math.round(100 * program.courses.filter(course => course.status === 'completed').length / program.courses.length)

// A short line of progress for one program, used on the dashboard and the programs page.
export function ProgramProgress({ program }: { program: Program }) {
  const done = program.courses.filter(course => course.status === 'completed').length
  return <div className="stack-sm"><div className="spread"><span className="strong">{program.title}</span>{program.completedAt ? <Badge tone="success">Completed</Badge> : <Badge tone="primary" plain>{programLevels[program.level]}</Badge>}</div>
    <Progress value={programPercent(program)} label={`Progress in ${program.title}`} />
    <div className="spread"><span className="muted small">{done} of {plural(program.courses.length, 'course')} · {program.earnedCredits} of {program.totalCredits} credits</span>{program.certificateCode && <ButtonLink size="sm" variant="secondary" href="/student/certificates">View certificate</ButtonLink>}</div></div>
}
