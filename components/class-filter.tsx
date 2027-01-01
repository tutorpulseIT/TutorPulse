'use client'

import { classOrder, type TeacherCourse } from '../lib/models'
import { useApi, useQuery } from '../lib/client'
import { SelectField } from './ui'

// The classes this teacher actually has courses for, youngest first.
export const classesOf = (courses: TeacherCourse[]) => [...new Set(courses.map(course => course.studentGroup))].sort((a, b) => classOrder(a) - classOrder(b))
export const classOption = (group: string) => ({ value: group, label: group === 'All' ? 'Open to all classes' : group })

// The teacher's courses and the class chosen in the address. An empty value means every class.
export function useClassFilter() {
  const query = useQuery()
  const data = useApi<{ courses: TeacherCourse[] }>('teacher/courses')
  const courses = data.data?.courses ?? []
  const group = query.get('class')
  return { query, data, courses, group, inClass: courses.filter(course => !group || course.studentGroup === group), groupOf: (courseId: string) => courses.find(course => course.id === courseId)?.studentGroup }
}

// Changing class also clears anything chosen within the previous one.
export function ClassSelect({ filter }: { filter: ReturnType<typeof useClassFilter> }) {
  return <SelectField label="Class" placeholder="Every class" options={classesOf(filter.courses).map(classOption)} value={filter.group} onChange={event => filter.query.set({ class: event.target.value, course: null, assignment: null, page: null })} />
}
