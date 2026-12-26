'use client'

import { Messages } from '../../../components/messages'
import { PageHead } from '../../../components/ui'

export default function TeacherMessages() { return <div className="stack"><PageHead title="Messages" text="Conversations with parents about their child’s learning." /><Messages empty="Parents can start a conversation from their own portal. You will be notified." /></div> }
