import type { Metadata } from 'next'
import Link from 'next/link'
import { Award, BarChart3, ClipboardCheck, Eye, HeartHandshake, Route, ShieldCheck } from 'lucide-react'
import { ButtonLink } from '../../components/ui'
import { HeroSearch, HomeCategories, HomeCourses, HomeInstructors, RolePicker } from '../../components/home'

export const metadata: Metadata = { title: { absolute: 'TutorPulse – Learn smarter. Grow faster. Achieve more.' } }

const reasons = [
  { icon: Route, title: 'A clear next step', text: 'Pick up at the lesson you left, with progress saved as you go.' },
  { icon: ClipboardCheck, title: 'Feedback that counts', text: 'Assignments are reviewed by your teacher, and quizzes are scored the moment you submit.' },
  { icon: BarChart3, title: 'Progress you can check', text: 'Every chart is drawn from work you actually did, by course and by week.' },
  { icon: ShieldCheck, title: 'Private by default', text: 'Parents and students connect only when the other side approves.' },
]
const facts = [
  { icon: Eye, text: 'Browse every course without an account' },
  { icon: Award, text: 'Certificates anyone can verify' },
  { icon: HeartHandshake, text: 'Parents and teachers in the loop' },
]
const faqs = [
  ['Do I need an account to look around?', 'No. You can browse every published course and its curriculum. You only need an account to enroll.'],
  ['What does it cost?', 'Each course shows its own price, and teachers can also publish free courses. For paid courses, we confirm payment with you before the course opens.'],
  ['How do certificates work?', 'You receive one when you meet a course’s completion requirements. Each has its own code that anyone can check on this site.'],
  ['My child has no email address. Can they join?', 'Yes. Create a parent account, open My Children, add your child and choose their class. You open their learning from your own login.'],
  ['Can a parent see everything a student does?', 'Only once they are connected. Parents can then see progress, assignments and grades, and enroll their child in courses. They cannot change a student’s work.'],
  ['Can I teach here?', 'Yes. Register as a teacher, build your course and submit it. It may be reviewed before it is published.'],
]

export default function LandingPage() {
  return <>
    <section className="hero"><div className="container"><div><h1>Learn Smarter. Grow Faster. Achieve More.</h1><p>A modern learning platform connecting students, educators and parents through engaging courses, personalized learning and meaningful academic progress.</p><HeroSearch /><div className="row hero-actions"><ButtonLink href="/register" size="lg">Get Started</ButtonLink><ButtonLink href="/courses" size="lg" variant="secondary">Explore Courses</ButtonLink></div></div><HeroArt /></div></section>
    <section className="facts" aria-label="Good to know"><ul className="container">{facts.map(item => <li key={item.text}><item.icon size={20} aria-hidden />{item.text}</li>)}</ul></section>

    <section className="section"><div className="container"><div className="section-head"><div><h2>Featured courses</h2><p>Recently published, and open for enrollment.</p></div><Link href="/courses" className="strong">See all courses</Link></div><HomeCourses /></div></section>
    <section className="section alt"><div className="container"><div className="section-head"><div><h2>Find your subject</h2><p>Choose a category to see what is available now.</p></div></div><HomeCategories /></div></section>
    <section className="section" id="roles"><div className="container"><div className="section-head"><div><h2>What brings you here?</h2><p>Each role gets its own workspace, all connected to the same courses.</p></div></div><RolePicker /></div></section>

    <section className="section alt" id="how-it-works"><div className="container"><div className="section-head"><div><h2>How TutorPulse works</h2></div></div><ol className="timeline">{[['Choose a course', 'Read the curriculum and requirements before you commit.'], ['Work through lessons', 'Go at your own pace. Your place is saved on every device.'], ['Practise and get feedback', 'Submit assignments, take quizzes and see where to improve.'], ['Finish with proof', 'Meet the requirements and download your certificate.']].map(([title, text]) => <li key={title}><h3>{title}</h3><p>{text}</p></li>)}</ol></div></section>
    <section className="section"><div className="container"><div className="section-head"><div><h2>Why choose TutorPulse</h2><p>Learning works best when everyone involved can see the same picture.</p></div></div><div className="grid-4" style={{ gap: 32 }}>{reasons.map(item => <div key={item.title} className="feature"><span className="icon-tile teal"><item.icon size={20} aria-hidden /></span><h3>{item.title}</h3><p>{item.text}</p></div>)}</div></div></section>

    <HomeInstructors />
    <section className="section alt" id="faq"><div className="container"><div className="section-head"><div><h2>Frequently asked questions</h2></div></div><div className="faq">{faqs.map(([question, answer]) => <details key={question}><summary>{question}</summary><p>{answer}</p></details>)}</div></div></section>
    <section className="section"><div className="container"><div className="cta"><div><h2>Start with one lesson.</h2><p>Create an account and pick a course that interests you.</p></div><ButtonLink href="/register" size="lg">Get Started</ButtonLink></div></div></section>
  </>
}

function HeroArt() {
  return <svg className="hero-art" viewBox="0 0 560 420" role="img" aria-label="Illustration of a course page with lessons, a progress chart and connected people"><rect x="30" y="36" width="440" height="330" rx="16" fill="#fff" stroke="#cbd5e1" /><path d="M30 52a16 16 0 0 1 16-16h94v330H46a16 16 0 0 1-16-16z" fill="#1e1b4b" /><rect x="50" y="60" width="28" height="28" rx="8" fill="#818cf8" />{[112, 142, 172, 202, 232].map((y, index) => <g key={y}><rect x="42" y={y - 8} width="86" height="24" rx="6" fill={index === 1 ? '#4338ca' : 'none'} /><circle cx="56" cy={y + 4} r="4" fill="#a5b4fc" /><rect x="68" y={y} width={44 - index * 4} height="7" rx="3.5" fill="#c7d2fe" opacity=".8" /></g>)}
    <rect x="164" y="62" width="130" height="12" rx="6" fill="#172033" /><rect x="164" y="82" width="84" height="8" rx="4" fill="#cbd5e1" /><rect x="164" y="108" width="280" height="112" rx="10" fill="#e6f5f3" /><path d="M164 196c48-40 86 6 136-28s90-34 144-10v52a10 10 0 0 1-10 10H174a10 10 0 0 1-10-10z" fill="#0f766e" opacity=".22" /><circle cx="304" cy="164" r="26" fill="#fff" /><path d="m297 152 20 12-20 12z" fill="#0f766e" />
    <rect x="164" y="236" width="132" height="106" rx="10" fill="#f8fafc" stroke="#e2e8f0" />{[34, 52, 28, 66, 46].map((height, index) => <rect key={index} x={180 + index * 21} y={326 - height} width="13" height={height} rx="3" fill={index === 3 ? '#4338ca' : '#c7d2fe'} />)}<rect x="312" y="236" width="132" height="106" rx="10" fill="#f8fafc" stroke="#e2e8f0" />{[0, 1, 2].map(index => <g key={index}><circle cx="332" cy={262 + index * 28} r="8" fill={index < 2 ? '#16a34a' : '#fff'} stroke={index < 2 ? '#16a34a' : '#8a98ab'} />{index < 2 && <path d={`m328 ${262 + index * 28} 3 3 5-6`} fill="none" stroke="#fff" strokeWidth="2" />}<rect x="348" y={258 + index * 28} width={76 - index * 12} height="8" rx="4" fill="#cbd5e1" /></g>)}
    <g><rect x="396" y="18" width="142" height="72" rx="12" fill="#fff" stroke="#cbd5e1" /><circle cx="424" cy="54" r="16" fill="#fff4e0" /><path d="m424 45 3 6 6 1-4.500 4 1 6-5.500-3-5.500 3 1-6-4.500-4 6-1z" fill="#b45309" /><rect x="450" y="42" width="68" height="8" rx="4" fill="#172033" /><rect x="450" y="58" width="46" height="7" rx="3.500" fill="#cbd5e1" /></g>
    <g><rect x="372" y="322" width="166" height="76" rx="12" fill="#fff" stroke="#cbd5e1" />{[['#c7d2fe', 404], ['#99d5cd', 430], ['#fcd9a0', 456]].map(([fill, x]) => <g key={x}><circle cx={Number(x)} cy="360" r="17" fill={String(fill)} stroke="#fff" strokeWidth="3" /><circle cx={Number(x)} cy="355" r="5" fill="#172033" /><path d={`M${Number(x) - 9} 369a9 7 0 0 1 18 0`} fill="#172033" /></g>)}<rect x="484" y="350" width="36" height="8" rx="4" fill="#172033" /><rect x="484" y="364" width="26" height="7" rx="3.500" fill="#cbd5e1" /></g></svg>
}
