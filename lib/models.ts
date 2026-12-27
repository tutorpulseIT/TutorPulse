export type Course = { id: string; title: string; description: string; thumbnailFileId: string | null; category: string | null; instructor: string | null; status: string; enrolledAt: string; completedAt: string | null; lastAccessedAt: string | null; lastLessonId: string | null; lastLessonTitle: string | null; nextLessonId: string | null; totalLessons: number; completedLessons: number; progress: number; seconds: number }
export type Assignment = { id: string; title: string; description: string; courseId: string; courseTitle: string; teacher: string | null; dueAt: string | null; totalMarks: number; submissionType: string; allowLate: boolean; submittedAt: string | null; isLate: boolean | null; marks: number | null; feedback: string | null; gradedAt: string | null; state: 'pending' | 'submitted' | 'graded' | 'overdue'; needsRevision: boolean }
export type Quiz = { id: string; title: string; description: string; courseId: string; courseTitle: string; dueAt: string | null; timeLimitMinutes: number | null; maxAttempts: number | null; passingPercent: number; questionCount: number; totalMarks: number; attempts: number; bestPercent: number | null; passed: boolean; openAttemptId: string | null }
export type Result = { kind: 'quiz' | 'assignment'; id: string; title: string; courseId: string; courseTitle: string; score: number; maxScore: number; percent: number; passed: boolean | null; feedback: string | null; date: string }
export type Overview = {
  stats: { enrolled: number; completed: number; minutes: number; averageQuiz: number | null; averageAssignment: number | null }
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
export type TeacherCourse = { id: string; title: string; description: string; status: string; reviewNote: string | null; thumbnailFileId: string | null; category: string | null; updatedAt: string; priceCents: number; enrollmentCount: number; lessonCount: number }
export type CoursePerformance = { id: string; title: string; status: string; updatedAt: string; enrollments: number; completionRate: number | null; quizAverage: number | null; assignmentAverage: number | null }
export type BuilderResource = { title: string; url: string | null; fileId: string | null; fileName: string | null }
export type BuilderLesson = { id: string; moduleId: string; title: string; description: string; contentType: string; body: string; url: string | null; fileId: string | null; fileName: string | null; durationMinutes: number | null; resources: BuilderResource[] }
export type BuilderModule = { id: string; title: string; description: string; lessons: BuilderLesson[] }
export type BuilderCourse = { id: string; title: string; description: string; categoryId: string | null; subjectId: string | null; difficulty: string | null; durationMinutes: number | null; thumbnailFileId: string | null; priceCents: number; objectives: string[]; prerequisites: string; visibility: 'public' | 'unlisted'; enrollmentOpen: boolean; sequentialLessons: boolean; requireAssessments: boolean; status: string; reviewNote: string | null; submittedAt: string | null; updatedAt: string; category: string | null; instructor: string | null; enrollmentCount: number }
export type Check = { text: string; step: string }
export type Builder = { course: BuilderCourse; modules: BuilderModule[]; assignments: Array<{ id: string; title: string; status: string; totalMarks: number; dueAt: string | null }>; quizzes: Array<{ id: string; title: string; status: string; dueAt: string | null; questionCount: number }>; issues: Check[]; tips: Check[] }
export type Category = { id: string; name: string; description?: string; courseCount?: number; subjects: Array<{ id: string; name: string; courseCount?: number }> }
