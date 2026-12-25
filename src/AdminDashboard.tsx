import { useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { AlertCircle, ArrowRight, BarChart3, BookOpen, Check, ChevronRight, CreditCard, GraduationCap, LayoutDashboard, LogOut, Search, Settings, ShieldCheck, Users, X } from 'lucide-react'

type Submission = { id: string; title: string; teacher: string; subject: string; submitted: string; status: 'Pending review' | 'Approved' | 'Changes requested' }
const seed: Submission[] = [
  { id: 'sub-1', title: 'Creative Coding for Beginners', teacher: 'Olivia Chen', subject: 'Computer Science', submitted: 'Today, 9:40 AM', status: 'Pending review' },
  { id: 'sub-2', title: 'Physics Fundamentals', teacher: 'Priya Shah', subject: 'Science', submitted: 'Yesterday', status: 'Pending review' },
  { id: 'sub-3', title: 'English Communication', teacher: 'Ava Patel', subject: 'English', submitted: 'Oct 12', status: 'Approved' },
]
const nav = [
  { label: 'Overview', icon: <LayoutDashboard /> },
  { label: 'Course approvals', icon: <ShieldCheck /> },
  { label: 'Users', icon: <Users /> },
  { label: 'Payments', icon: <CreditCard /> },
  { label: 'Reports', icon: <BarChart3 /> },
  { label: 'Settings', icon: <Settings /> },
]

export default function AdminDashboard({ active, onNavigate, onSignOut }: { active: string; onNavigate: (value: string) => void; onSignOut: () => void }) {
  const [query, setQuery] = useState('')
  const [notice, setNotice] = useState('')
  const [submissions, setSubmissions] = useState<Submission[]>(() => {
    try { return JSON.parse(localStorage.getItem('tutor-pulse-course-submissions') || 'null') || seed } catch { return seed }
  })
  const save = (next: Submission[]) => { setSubmissions(next); localStorage.setItem('tutor-pulse-course-submissions', JSON.stringify(next)) }
  const filtered = useMemo(() => submissions.filter(item => `${item.title} ${item.teacher} ${item.subject}`.toLowerCase().includes(query.toLowerCase())), [submissions, query])
  const approve = (id: string, status: Submission['status']) => { save(submissions.map(item => item.id === id ? { ...item, status } : item)); setNotice(status === 'Approved' ? 'Course approved and added to the Tutor Pulse marketplace.' : 'Course sent back to the teacher for changes.') }
  const pending = submissions.filter(item => item.status === 'Pending review').length

  return <div className="admin-shell">
    <aside className="admin-sidebar">
      <div className="brand"><div className="brand-mark"><GraduationCap size={23}/><span /></div><span className="brand-name">Tutor <span>Pulse</span></span></div>
      <div className="admin-label">ADMIN CONSOLE</div>
      <div className="admin-profile"><div className="admin-avatar">JD</div><div><strong>Jordan Davis</strong><span>Platform admin</span></div></div>
      <nav className="admin-nav">{nav.map(item => <button key={item.label} className={active === item.label ? 'selected' : ''} onClick={() => onNavigate(item.label)}>{item.icon}<span>{item.label}</span>{item.label === 'Course approvals' && pending > 0 && <b>{pending}</b>}</button>)}</nav>
      <div className="admin-sidebar-bottom"><div className="admin-secure"><ShieldCheck size={17}/><strong>Protected workspace</strong><span>Only admins can approve listings and manage platform activity.</span></div><button className="admin-signout" onClick={onSignOut}><LogOut size={16}/> Sign out</button></div>
    </aside>
    <main className="admin-main">
      <header className="admin-topbar"><div><span className="admin-breadcrumb">Tutor Pulse admin <ChevronRight size={14}/> <b>{active}</b></span><h1>{active === 'Overview' ? 'Good morning, Jordan' : active}</h1><p>{active === 'Course approvals' ? 'Review teacher submissions before they go live.' : 'Keep the Tutor Pulse learning community moving forward.'}</p></div><div className="admin-top-actions"><label className="admin-search"><Search size={16}/><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search platform"/></label><div className="admin-top-avatar">JD</div></div></header>
      {notice && <div className="admin-notice"><Check size={16}/><span>{notice}</span><button onClick={() => setNotice('')}><X size={15}/></button></div>}
      {active === 'Course approvals' ? <ApprovalPage filtered={filtered} pending={pending} approve={approve}/> : active === 'Overview' ? <OverviewPage submissions={submissions} pending={pending} onNavigate={onNavigate}/> : <AdminSection active={active} onNotice={setNotice}/>} 
    </main>
  </div>
}

function OverviewPage({ submissions, pending, onNavigate }: { submissions: Submission[]; pending: number; onNavigate: (value: string) => void }) { return <section className="admin-content"><PageIntro kicker="PLATFORM HEALTH" title="Everything at a glance" text="Monitor learning, creators, and payments from one place."/><div className="admin-stats"><AdminStat icon={<BookOpen/>} label="Live courses" value="48" change="+6 this month" tint="purple"/><AdminStat icon={<Users/>} label="Active learners" value="1,284" change="+12.8% vs last month" tint="blue"/><AdminStat icon={<CreditCard/>} label="Course revenue" value="₹4.82L" change="+18.4% this month" tint="green"/><AdminStat icon={<AlertCircle/>} label="Needs review" value={String(pending).padStart(2, '0')} change="Teacher submissions" tint="orange"/></div><div className="admin-grid"><section className="admin-panel"><PanelHeading kicker="ACTION CENTER" title="Course approvals" action="View queue" onClick={() => onNavigate('Course approvals')}/>{submissions.filter(item => item.status === 'Pending review').slice(0, 3).map(item => <MiniApproval key={item.id} item={item} onClick={() => onNavigate('Course approvals')}/>)}</section><section className="admin-panel"><PanelHeading kicker="THIS MONTH" title="Marketplace activity"/><div className="admin-chart"><div className="admin-chart-bars"><i style={{height:'42%'}}/><i style={{height:'65%'}}/><i style={{height:'52%'}}/><i className="hot" style={{height:'82%'}}/><i style={{height:'70%'}}/><i style={{height:'91%'}}/></div><div><strong>₹4.82L</strong><span>Gross course sales <em>+18.4%</em></span></div></div></section></div></section> }

function ApprovalPage({ filtered, pending, approve }: { filtered: Submission[]; pending: number; approve: (id: string, status: Submission['status']) => void }) { return <section className="admin-content"><PageIntro kicker="QUALITY & SAFETY" title="Course review queue" text="Approve great learning experiences and keep course quality high." badge={<span className="pending-summary"><AlertCircle size={15}/> {pending} pending</span>}/><div className="approval-card"><div className="approval-tabs"><button className="active">Needs review <b>{pending}</b></button><button>Approved</button><button>Changes requested</button></div><div className="approval-list">{filtered.map(item => <article className="approval-row" key={item.id}><div className="approval-icon"><BookOpen size={18}/></div><div className="approval-copy"><div className="approval-title"><strong>{item.title}</strong><span className={`status-pill ${item.status.toLowerCase().replaceAll(' ', '-')}`}>{item.status}</span></div><span>{item.subject} · submitted by {item.teacher}</span><small>{item.submitted} · Includes course outline, schedule and pricing</small></div><div className="approval-actions">{item.status === 'Pending review' ? <><button className="request-button" onClick={() => approve(item.id, 'Changes requested')}>Request changes</button><button className="approve-button" onClick={() => approve(item.id, 'Approved')}><Check size={14}/> Approve</button></> : <button className="review-button">View details <ArrowRight size={14}/></button>}</div></article>)}{!filtered.length && <div className="admin-empty">No submissions match your search.</div>}</div></div></section> }

function AdminSection({ active, onNotice }: { active: string; onNotice: (value: string) => void }) {
  const content: Record<string, { kicker: string; title: string; text: string; cards: [string, string, string][] }> = {
    Users: { kicker: 'PEOPLE & ACCESS', title: 'User directory', text: 'Review the people who learn, teach, and support the platform.', cards: [['1,284', 'Active students', '96 new this month'], ['186', 'Parents connected', '94% have notifications on'], ['72', 'Teachers', '8 pending verification']] },
    Payments: { kicker: 'FINANCE CENTER', title: 'Payments & payouts', text: 'Track course purchases, teacher earnings, refunds, and platform revenue.', cards: [['₹4.82L', 'Gross sales', '+18.4% this month'], ['₹3.91L', 'Teacher payouts', '82% settled'], ['₹91K', 'Platform fees', '19% average margin']] },
    Reports: { kicker: 'INSIGHTS', title: 'Reports & analytics', text: 'Understand what is working across courses, learners, and teachers.', cards: [['87%', 'Learning engagement', '+5% from last month'], ['72%', 'Course completion', '+9% this quarter'], ['4.8/5', 'Average rating', 'From 1,284 reviews']] },
    Settings: { kicker: 'PLATFORM CONTROLS', title: 'Admin settings', text: 'Configure review rules, payment settings, notifications, and access.', cards: [['ON', 'Course moderation', 'Approval required before publishing'], ['ON', 'Payment protection', 'Refunds require admin review'], ['ON', 'Family notifications', 'Parents receive weekly summaries']] },
  }
  const data = content[active] || content.Settings
  return <section className="admin-content"><PageIntro kicker={data.kicker} title={data.title} text={data.text}/><div className="admin-stats">{data.cards.map(([value, label, change], index) => <AdminStat key={label} icon={[<Users key="users"/>, <CreditCard key="credit-card"/>, <BarChart3 key="bar-chart"/>][index]} label={label} value={value} change={change} tint={['purple','green','blue'][index]}/>)}</div><section className="admin-panel admin-detail-panel"><PanelHeading kicker="READY TO USE" title={`${active} workspace`}/><div className="admin-checklist"><CheckRow title={`${data.title} is connected`} text="Your changes are saved automatically on this device."/><CheckRow title="Role permissions are active" text="Only the correct workspace can access this section."/><CheckRow title="Tutor Pulse is protected" text="Admin actions are isolated from learner dashboards."/></div><button className="approve-button" onClick={() => onNotice(`${active} settings are up to date.`)}>Confirm workspace <ArrowRight size={14}/></button></section></section>
}

function PageIntro({ kicker, title, text, badge }: { kicker: string; title: string; text: string; badge?: ReactNode }) { return <div className="admin-page-title"><div><span className="admin-kicker">{kicker}</span><h2>{title}</h2><p>{text}</p></div>{badge}</div> }
function PanelHeading({ kicker, title, action, onClick }: { kicker: string; title: string; action?: string; onClick?: () => void }) { return <div className="admin-panel-heading"><div><span className="admin-kicker">{kicker}</span><h3>{title}</h3></div>{action && <button onClick={onClick}>{action} <ArrowRight size={14}/></button>}</div> }
function MiniApproval({ item, onClick }: { item: Submission; onClick: () => void }) { return <div className="mini-approval"><div className="approval-icon small"><BookOpen size={15}/></div><div><strong>{item.title}</strong><span>{item.teacher} · {item.submitted}</span></div><button onClick={onClick}><ChevronRight size={16}/></button></div> }
function CheckRow({ title, text }: { title: string; text: string }) { return <div className="check-row"><span><Check size={14}/></span><div><strong>{title}</strong><small>{text}</small></div></div> }
function AdminStat({ icon, label, value, change, tint }: { icon: ReactNode; label: string; value: string; change: string; tint: string }) { return <div className="admin-stat"><span className={`admin-stat-icon ${tint}`}>{icon}</span><span className="admin-stat-label">{label}</span><strong>{value}</strong><small><i/> {change}</small></div> }
