'use client'

import { Catalog } from '../../../components/catalog'
import { PageHead } from '../../../components/ui'

export default function ExplorePage() { return <div className="stack"><PageHead title="Explore courses" text="Find something new to learn." /><Catalog base="/student/explore" /></div> }
