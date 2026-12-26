'use client'

import { use } from 'react'
import { AssignmentEditor } from '../../../../components/assignment-form'

export default function EditAssignmentPage({ params }: { params: Promise<{ id: string }> }) { return <AssignmentEditor id={use(params).id} /> }
