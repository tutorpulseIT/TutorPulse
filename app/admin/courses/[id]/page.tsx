'use client'

import { use } from 'react'
import { CourseReview } from '../../../../components/admin-courses'

export default function CoursePage({ params }: { params: Promise<{ id: string }> }) { return <CourseReview id={use(params).id} /> }
