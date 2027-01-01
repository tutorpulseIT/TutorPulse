export type Course = { id: string; title: string; description: string; thumbnailFileId: string | null; category: string | null; instructor: string | null; credits: number; creditsEarned: number | null; extracurricular: boolean; status: string; enrolledAt: string; completedAt: string | null; lastAccessedAt: string | null; lastLessonId: string | null; lastLessonTitle: string | null; nextLessonId: string | null; totalLessons: number; completedLessons: number; progress: number; seconds: number }
export type Assignment = { id: string; title: string; description: string; courseId: string; courseTitle: string; teacher: string | null; dueAt: string | null; totalMarks: number; submissionType: string; allowLate: boolean; submittedAt: string | null; isLate: boolean | null; marks: number | null; feedback: string | null; gradedAt: string | null; state: 'pending' | 'submitted' | 'graded' | 'overdue'; needsRevision: boolean }
export type Quiz = { id: string; title: string; description: string; courseId: string; courseTitle: string; dueAt: string | null; timeLimitMinutes: number | null; maxAttempts: number | null; passingPercent: number; questionCount: number; totalMarks: number; attempts: number; bestPercent: number | null; passed: boolean; openAttemptId: string | null }
export type Result = { kind: 'quiz' | 'assignment'; id: string; title: string; courseId: string; courseTitle: string; score: number; maxScore: number; percent: number; passed: boolean | null; feedback: string | null; date: string }
export type Overview = {
  stats: { creditsEarned: number; creditsInProgress: number; enrolled: number; completed: number; minutes: number; averageQuiz: number | null; averageAssignment: number | null }
  courses: Course[]; assignments: Assignment[]; quizzes: Quiz[]; streak: number; weekly: Array<{ day: string; minutes: number }>
  recent: Array<{ kind: string; title: string; detail: string; date: string }>; achievements: Array<{ code: string; title: string; requirement: string; earnedAt: string }>
  goal: { targetMinutes: number; minutes: number; text: string | null }
}
export type Analytics = {
  overall: number; lessons: { done: number; total: number }; minutes: number; average: { quiz: number | null; assignment: number | null }; streak: number
  daily: Array<{ day: string; minutes: number }>; weeks: Array<{ week: string; lessons: number; minutes: number }>
  byCourse: Array<{ id: string; title: string; progress: number; minutes: number; average: number | null }>; scores: Result[]
}
export type Announcement = { id: string; title: string; body: string; createdAt: string; updatedAt?: string; courseId?: string; courseTitle: string | null; author?: string | null; audience?: string }
export type TeacherCourse = { studentGroup: string; id: string; title: string; description: string; status: string; reviewNote: string | null; thumbnailFileId: string | null; category: string | null; updatedAt: string; priceCents: number; enrollmentCount: number; lessonCount: number }
export type CoursePerformance = { id: string; title: string; status: string; updatedAt: string; enrollments: number; completionRate: number | null; quizAverage: number | null; assignmentAverage: number | null }
export type BuilderResource = { title: string; url: string | null; fileId: string | null; fileName: string | null }
export type BuilderLesson = { id: string; moduleId: string; title: string; description: string; contentType: string; body: string; url: string | null; fileId: string | null; fileName: string | null; durationMinutes: number | null; resources: BuilderResource[] }
export type BuilderModule = { id: string; title: string; description: string; lessons: BuilderLesson[] }
export type BuilderCourse = { id: string; title: string; description: string; categoryId: string | null; subjectId: string | null; difficulty: string | null; durationMinutes: number | null; thumbnailFileId: string | null; priceCents: number; credits: number; studentGroup: string; objectives: string[]; prerequisites: string; visibility: 'public' | 'unlisted'; enrollmentOpen: boolean; sequentialLessons: boolean; requireAssessments: boolean; status: string; reviewNote: string | null; submittedAt: string | null; updatedAt: string; category: string | null; instructor: string | null; enrollmentCount: number }
export type Check = { text: string; step: string }
export type Builder = { course: BuilderCourse; modules: BuilderModule[]; assignments: Array<{ id: string; title: string; status: string; totalMarks: number; dueAt: string | null }>; quizzes: Array<{ id: string; title: string; status: string; dueAt: string | null; questionCount: number }>; issues: Check[]; tips: Check[] }
export type Program = { id: string; title: string; description: string; level: keyof typeof programLevels; studentGroup: string; enrolledAt: string | null; completedAt: string | null; certificateCode: string | null; totalCredits: number; earnedCredits: number; courses: Array<{ id: string; title: string; credits: number; priceCents: number; status: string | null; available: boolean }> }
export const programLevels = { preprimary: 'Pre-primary program', school: 'School program', intermediate: 'Intermediate program', diploma: 'Diploma' } as const
export const studentGroups = ['Nursery', 'LKG', 'UKG', 'Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5', 'Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10', 'Class 11', 'Class 12', 'Diploma'] as const
export type Category = { id: string; extracurricular?: boolean; name: string; description?: string; courseCount?: number; subjects: Array<{ id: string; name: string; courseCount?: number }> }

// A course or program for one class is open only to students of that class. 'All' is open to everyone.
export const eligibleFor = (group: string, classGroup: string | null | undefined) => group === 'All' || group === classGroup
export const notEligible = (kind: 'course' | 'program', group: string, classGroup: string | null | undefined, child?: string) => classGroup
  ? `${child ? `${child} is` : 'You are'} not eligible for this ${kind}. It is for ${group} students and ${child ?? 'you'} ${child ? 'is' : 'are'} in ${classGroup}.`
  : child ? `Choose a class for ${child} before enrolling them in this ${kind}.` : `Choose your class before enrolling in this ${kind}.`

export const reportTerms = ['Term 1', 'Term 2', 'Final'] as const
export const reportGrades = ['A+', 'A', 'B+', 'B', 'C', 'D', 'E'] as const
export const reportRatings = ['Excellent', 'Good', 'Satisfactory', 'Needs improvement'] as const
export const reportAreas = { understanding: 'Understanding of the subject', participation: 'Class participation', homework: 'Homework and assignments', discipline: 'Effort and discipline' } as const
export const gradeFor = (percent: number) => percent >= 90 ? 'A+' : percent >= 80 ? 'A' : percent >= 70 ? 'B+' : percent >= 60 ? 'B' : percent >= 50 ? 'C' : percent >= 40 ? 'D' : 'E'
export type ReportScores = { lessonsDone: number; lessonsTotal: number; quizPercent: number | null; assignmentPercent: number | null }
// The overall score is the plain average of whichever of the three marks exist.
export const overallScore = (...marks: Array<number | null>) => { const found = marks.filter(mark => mark !== null); return found.length ? Math.round(found.reduce((sum, mark) => sum + mark, 0) / found.length) : null }
export type ReportCard = ReportScores & { id: string; studentId: string; studentName: string; classGroup: string | null; courseId: string; courseTitle: string; teacherName: string | null; term: (typeof reportTerms)[number]; examPercent: number | null; overallPercent: number | null; grade: (typeof reportGrades)[number]; ratings: Partial<Record<keyof typeof reportAreas, (typeof reportRatings)[number]>>; strengths: string; improvements: string; remarks: string; publishedAt: string | null; updatedAt: string }

// How a teacher sees a course: its title, with the class added when the title does not already begin with it.
export const classLabel = (title: string, group: string) => group === 'All' || title.startsWith(`${group} `) || title.startsWith(`${group}:`) ? title : `${title} (${group})`
export const classOrder = (group: string) => group === 'All' ? studentGroups.length : (studentGroups as readonly string[]).indexOf(group)
export const className = (group: string) => group === 'All' ? 'All classes' : group
