'use client'

import { Catalog } from '../../../components/catalog'
import { PageHead } from '../../../components/ui'

export default function ParentExplore() { return <div className="stack"><PageHead title="Explore courses" text="Open a course to enroll your child." /><Catalog base="/parent/explore" /></div> }
