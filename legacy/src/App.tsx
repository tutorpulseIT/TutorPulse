'use client'

import { useEffect, useState } from 'react'
import EnrollmentPage from './EnrollmentPage'
import WorkspacePage from './WorkspacePage'
import LoginScreen from './LoginScreen'
import AdminDashboard from './AdminDashboard'
import StudentDashboard from './StudentDashboard'
import { backendRequest, type AuthUser, type Role } from './api'
import { Activity, ArrowRight, ArrowUpRight, Award, Bell, BookOpen, CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, CircleHelp, ClipboardList, Clock3, FileText, GraduationCap, LayoutDashboard, LogOut, Menu, MessageCircle, MoreHorizontal, Play, Plus, Search, Settings, Sparkles, Users, X } from 'lucide-react'

type NavItem = { label: string; path: string; section?: string; icon: React.ReactNode }

const navByRole: Record<Role, NavItem[]> = {
  Student: [
    { label: 'Dashboard', path: '/student/dashboard', section: 'Overview', icon: <LayoutDashboard /> },
    { label: 'Explore Courses', path: '/student/courses', section: 'Learning', icon: <BookOpen /> },
    { label: 'My Learning', path: '/student/learning', section: 'Learning', icon: <GraduationCap /> },
    { label: 'Assignments', path: '/student/assignments', section: 'Learning', icon: <ClipboardList /> },
    { label: 'Quizzes', path: '/student/quizzes', section: 'Learning', icon: <FileText /> },
    { label: 'Progress & Analytics', path: '/student/progress', section: 'Performance', icon: <Activity /> },
    { label: 'Achievements', path: '/student/achievements', section: 'Performance', icon: <Award /> },
    { label: 'Certificates', path: '/student/certificates', section: 'Performance', icon: <Award /> },
    { label: 'Bookmarks', path: '/student/bookmarks', section: 'Personal', icon: <BookOpen /> },
    { label: 'Notifications', path: '/student/notifications', section: 'Personal', icon: <Bell /> },
    { label: 'My Profile', path: '/student/profile', section: 'Personal', icon: <Users /> },
    { label: 'Settings', path: '/student/settings', section: 'Personal', icon: <Settings /> },
  ],
  Teacher: [
    { label: 'Dashboard', path: '/teacher/dashboard', section: 'Overview', icon: <LayoutDashboard /> },
    { label: 'My Courses', path: '/teacher/courses', section: 'Course Management', icon: <BookOpen /> },
    { label: 'Create Course', path: '/teacher/courses/new', section: 'Course Management', icon: <Plus /> },
    { label: 'Students', path: '/teacher/students', section: 'Course Management', icon: <Users /> },
    { label: 'Assignments', path: '/teacher/assignments', section: 'Teaching', icon: <ClipboardList /> },
    { label: 'Submissions', path: '/teacher/submissions', section: 'Teaching', icon: <FileText /> },
    { label: 'Assessments', path: '/teacher/assessments', section: 'Teaching', icon: <Activity /> },
    { label: 'Profile', path: '/teacher/profile', section: 'Personal', icon: <Users /> },
    { label: 'Settings', path: '/teacher/settings', section: 'Personal', icon: <Settings /> },
  ],
  Admin: [
    { label: 'Dashboard', path: '/admin/dashboard', icon: <LayoutDashboard /> },
    { label: 'Users', path: '/admin/users', icon: <Users /> },
    { label: 'Courses', path: '/admin/courses', icon: <BookOpen /> },
    { label: 'Approvals', path: '/admin/approvals', icon: <Check /> },
    { label: 'Reports', path: '/admin/reports', icon: <Activity /> },
    { label: 'Settings', path: '/admin/settings', icon: <Settings /> },
  ],
  Parent: [
    { label: 'Dashboard', path: '/parent/dashboard', section: 'Overview', icon: <LayoutDashboard /> },
    { label: 'My Children', path: '/parent/children', section: 'Family', icon: <Users /> },
    { label: 'Academic Progress', path: '/parent/progress', section: 'Family', icon: <Activity /> },
    { label: 'Attendance', path: '/parent/attendance', section: 'Family', icon: <Check /> },
    { label: 'School Calendar', path: '/parent/calendar', section: 'Family', icon: <CalendarDays /> },
    { label: 'Messages', path: '/parent/messages', section: 'Personal', icon: <MessageCircle /> },
    { label: 'Settings', path: '/parent/settings', section: 'Personal', icon: <Settings /> },
  ],
}

const pathToLabel = (path: string, role: Role) => navByRole[role].find(item => item.path === path)?.label || 'Dashboard'
const normalizeLabel = (label: string) => ({
  Overview: 'Dashboard', 'Explore courses': 'Explore Courses', 'My courses': 'My Learning', 'My progress': 'Progress & Analytics',
  'Course approvals': 'Approvals', Payments: 'Reports', 'School calendar': 'School Calendar', 'My children': 'My Children',
  'Academic progress': 'Academic Progress', 'Live classes': 'Assignments', Timetable: 'School Calendar', Analytics: 'Assessments',
}[label] || label)
const renderLabel = (label: string) => ({ Dashboard: 'Overview', 'Explore Courses': 'Explore courses', 'My Learning': 'My courses', 'Progress & Analytics': 'My progress', 'School Calendar': 'School calendar', 'My Children': 'My children', 'Academic Progress': 'Academic progress', Assessments: 'Analytics', Approvals: 'Course approvals', 'Create Course': 'My courses' }[label] || label)
const week = [
  { day: 'MON', date: '12', height: 45 }, { day: 'TUE', date: '13', height: 67 }, { day: 'WED', date: '14', height: 53 }, { day: 'THU', date: '15', height: 82 }, { day: 'FRI', date: '16', height: 60 }, { day: 'SAT', date: '17', height: 38 }, { day: 'SUN', date: '18', height: 25 },
]

export default function App() {
  const previewLanding = typeof window !== 'undefined' && (() => { const params = new URLSearchParams(window.location.search); return params.get('preview') === 'landing' || params.get('landing') === '1' })()
  const [user, setUser] = useState<AuthUser | null>(() => {
    try { return JSON.parse(localStorage.getItem('tutor-pulse-user') || 'null') as AuthUser | null } catch { return null }
  })
  const [role, setRole] = useState<Role>(() => user?.role || 'Student')
  const [signedIn, setSignedIn] = useState(() => !previewLanding && localStorage.getItem('tutor-pulse-session') === 'active' && Boolean(localStorage.getItem('tutor-pulse-token')))
  const [authToken, setAuthToken] = useState(() => localStorage.getItem('tutor-pulse-token') || '')
  const [enrolledCourses, setEnrolledCourses] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem(`tutor-pulse-enrollments-${user?.id || 'current'}`) || '[]') as string[] } catch { return [] }
  })
  useEffect(() => {
    if (!signedIn || !authToken) return
    void backendRequest<{ enrollments: Array<{ course_name?: string }> }>('/enrollments', {}, authToken)
      .then(data => {
        const names = data.enrollments.map(item => item.course_name).filter((name): name is string => Boolean(name))
        if (names.length) setEnrolledCourses(names)
      })
      .catch(() => undefined)
  }, [authToken, signedIn])
  const [active, setActive] = useState<string>(() => pathToLabel(typeof window === 'undefined' ? '' : window.location.pathname, user?.role || 'Student'))
  const [menuOpen, setMenuOpen] = useState(false)
  const [roleMenuOpen, setRoleMenuOpen] = useState(false)
  const [notice, setNotice] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [profileOpen, setProfileOpen] = useState(false)
  const nav = navByRole[role]
  const navigateTo = (nextLabel: string, replace = false) => {
    const label = normalizeLabel(nextLabel)
    const item = nav.find(entry => entry.label === label) || nav[0]
    if (typeof window !== 'undefined') {
      const method = replace ? 'replaceState' : 'pushState'
      window.history[method]({ tutorPulsePath: item.path }, '', item.path)
    }
    setActive(item.label)
    setMenuOpen(false)
    setRoleMenuOpen(false)
    setSearchOpen(false)
    setSearchQuery('')
  }
  const setRoleView = (_next?: Role) => navigateTo('Dashboard')
  useEffect(() => {
    const onPopState = () => setActive(pathToLabel(window.location.pathname, role))
    window.addEventListener('popstate', onPopState)
    const allowed = navByRole[role].some(item => item.path === window.location.pathname)
    if (signedIn && !allowed) window.history.replaceState({ tutorPulsePath: navByRole[role][0].path }, '', navByRole[role][0].path)
    return () => window.removeEventListener('popstate', onPopState)
  }, [active, role, signedIn])
  const displayName = user?.name?.trim() || 'Learner'
  const firstName = displayName.split(/\s+/)[0]
  const greeting: Record<Role, string> = { Student: 'Ready for a great day?', Parent: 'Here’s your family at a glance.', Teacher: 'Your classroom is looking good.', Admin: 'Everything is in one place.' }
  const iconFor = (label: string) => nav.find(item => item.label === label)?.icon || <MessageCircle />
  const searchResults = nav.filter(item => item.label.toLowerCase().includes(searchQuery.toLowerCase()))
  const openSearch = () => { setSearchOpen(true); setProfileOpen(false); setNotice(false) }
  const toggleNotifications = () => { setNotice(current => !current); setSearchOpen(false); setProfileOpen(false) }
  const toggleProfile = () => { setProfileOpen(current => !current); setSearchOpen(false); setNotice(false) }

  if (!signedIn) return <LoginScreen onLogin={(nextUser, token) => { setUser(nextUser); setRole(nextUser.role); setAuthToken(token); localStorage.setItem('tutor-pulse-user', JSON.stringify(nextUser)); localStorage.setItem('tutor-pulse-token', token); localStorage.setItem('tutor-pulse-session', 'active'); setEnrolledCourses(JSON.parse(localStorage.getItem(`tutor-pulse-enrollments-${nextUser.id}`) || '[]') as string[]); setSignedIn(true); const dashboard = navByRole[nextUser.role][0]; window.history.replaceState({ tutorPulsePath: dashboard.path }, '', dashboard.path); setActive(dashboard.label) }} />

  const enrollCourse = (courseName: string) => setEnrolledCourses(current => {
    const next = current.includes(courseName) ? current : [...current, courseName]
    localStorage.setItem(`tutor-pulse-enrollments-${user?.id || 'current'}`, JSON.stringify(next))
    return next
  })

  const signOut = () => { localStorage.removeItem('tutor-pulse-token'); localStorage.removeItem('tutor-pulse-user'); localStorage.removeItem('tutor-pulse-session'); setAuthToken(''); setUser(null); setSignedIn(false); window.history.replaceState({}, '', '/'); setActive('Dashboard') }
  if (role === 'Admin') return <AdminDashboard active={active} onNavigate={navigateTo} onSignOut={signOut} />
  return <div className="app-shell">
    <aside className={`sidebar ${menuOpen ? 'open' : ''}`}>
      <div className="brand"><div className="brand-mark"><GraduationCap size={23}/><span /></div><span className="brand-name">Tutor <span>Pulse</span></span></div>
      <div className="workspace-label">YOUR LEARNING SPACE</div>
      <div className="role-switcher sidebar-account-card">
        <div className="avatar avatar-lilac">{displayName.split(/\s+/).map(part => part[0]).join('').slice(0, 2).toUpperCase()}</div>
        <div className="role-info"><strong>{role === 'Parent' ? `${firstName}'s family workspace` : role === 'Teacher' ? `${firstName}'s classroom` : `${firstName}'s workspace`}</strong><span>{role} account</span></div>
        <button className="role-toggle" aria-label="Choose workspace" aria-expanded={roleMenuOpen} onClick={() => setRoleMenuOpen(!roleMenuOpen)}><ChevronDown size={16} className={`muted ${roleMenuOpen ? 'expanded' : ''}`}/></button>
        {roleMenuOpen && <div className="role-menu" role="menu" aria-label="Switch workspace">{(['Student','Parent','Teacher'] as Role[]).map((choice,i)=><button role="menuitem" key={choice} className={`role-option ${role===choice?'current':''}`} onClick={() => setRoleView(choice)}><span className={`role-option-icon option-${choice.toLowerCase()}`}>{choice==='Student'?<GraduationCap size={17}/>:choice==='Parent'?<Users size={17}/>:<BookOpen size={17}/>}</span><span className="role-option-copy"><b>{choice}</b><small>{['Learn and explore courses','Support your family’s learning','Teach and manage your courses'][i]}</small></span>{role===choice&&<Check size={16} className="role-option-check"/>}</button>)}</div>}
      </div>
      <nav className="nav-list" aria-label={`${role} navigation`}>{nav.map((item, index) => <div className="nav-entry" key={item.path}>{(index === 0 || item.section !== nav[index - 1]?.section) && item.section && <div className="nav-section-label">{item.section}</div>}<button onClick={() => navigateTo(item.label)} className={`nav-item ${active === item.label ? 'selected' : ''}`}>{item.icon}<span>{item.label}</span>{item.label === 'Assignments' && role === 'Student' && <span className="nav-count">2</span>}</button></div>)}</nav>
      <div className="sidebar-bottom"><div className="help-card"><div className="help-icon"><CircleHelp size={18}/></div><strong>Need a hand?</strong><p>We’re here to help you learn.</p><button onClick={() => setNotice(true)}>Visit help centre <ArrowRight size={14}/></button></div><button className={`nav-item ${active === 'Settings' ? 'selected' : ''}`} onClick={() => { setActive('Settings'); setMenuOpen(false) }}><Settings/><span>Settings</span></button><button className="nav-item" onClick={signOut}><LogOut/><span>Sign out</span></button><div className="sidebar-foot">Made for curious minds <span>✳</span></div></div>
    </aside>
    {menuOpen && <button className="scrim" aria-label="Close navigation" onClick={() => setMenuOpen(false)} />}
    <main className="main-area">
      <header className="topbar"><button className="mobile-menu icon-button" aria-label="Open menu" onClick={() => setMenuOpen(true)}><Menu/></button><div className="crumb">{role} <ChevronRight size={14}/><strong>{active}</strong></div><div className="top-actions"><button className="search-box" aria-label="Search your workspace" aria-expanded={searchOpen} onClick={openSearch}><Search size={16}/><span>Search anything</span><kbd>⌘ K</kbd></button><button className="icon-button bell-button" aria-label="Notifications" aria-expanded={notice} onClick={toggleNotifications}><Bell size={19}/><i/></button><div className="top-divider"/><div className="account-menu-wrap"><button className="profile-button" aria-label={`${displayName} account menu`} aria-haspopup="menu" aria-expanded={profileOpen} onClick={toggleProfile}><div className="avatar avatar-photo">{displayName.split(/\s+/).map(part => part[0]).join('').slice(0, 2).toUpperCase()}</div><span>{displayName}</span><ChevronDown size={15}/></button>{profileOpen && <div className="account-menu" role="menu"><div className="account-menu-header"><strong>{displayName}</strong><span>{user?.email}</span><small>{role} account</small></div><button role="menuitem" onClick={() => { setActive('Settings'); setProfileOpen(false) }}><Settings size={14}/> Account settings</button><button role="menuitem" onClick={signOut}><LogOut size={14}/> Sign out</button></div>}</div></div></header>
      {searchOpen && <div className="search-pop" role="dialog" aria-label="Workspace search"><div className="search-pop-input"><Search size={16}/><input autoFocus value={searchQuery} onChange={event => setSearchQuery(event.target.value)} placeholder="Search your workspace" aria-label="Search your workspace"/><button aria-label="Close search" onClick={() => { setSearchOpen(false); setSearchQuery('') }}><X size={15}/></button></div><div className="search-results">{searchResults.length ? searchResults.map(item => <button key={item.path} onClick={() => navigateTo(item.label)}><span>{iconFor(item.label)}</span>{item.label}<ArrowRight size={14}/></button>) : <p>No matching workspace pages.</p>}</div></div>}
      {notice && <div className="notice-pop" role="status"><strong>You’re all caught up!</strong><span>New updates will appear here.</span><button aria-label="Close notifications" onClick={() => setNotice(false)}><X size={15}/></button></div>}
      <div className="content-wrap">
        {role === 'Student' && active === nav[0].label ? <StudentDashboard user={user} authToken={authToken} onNavigate={navigateTo} /> : ((role === 'Student' && (active === 'Explore Courses' || active === 'My Learning')) || (role === 'Teacher' && (active === 'My Courses' || active === 'Create Course')) || (role === 'Parent' && active === 'My Children')) ? <EnrollmentPage role={role} authToken={authToken} enrolledCourses={enrolledCourses} startInMyLearning={role === 'Student' && active === 'My Learning'} startCreating={role === 'Teacher' && active === 'Create Course'} onEnroll={enrollCourse} onBack={() => navigateTo('Dashboard')} /> : active !== nav[0].label ? <WorkspacePage role={role} active={renderLabel(active)} enrolledCourses={enrolledCourses} onNavigate={navigateTo} /> : <>
        <div className="page-heading"><div><div className="eyebrow">WEDNESDAY, OCTOBER 14, 2026 <span className="sun">✦</span></div><h1>Good morning, {firstName} <span className="wave">✳</span></h1><p>{active === 'Overview' ? greeting[role] : `${active} · Your learning journey, all in one place.`}</p></div><button className="date-button"><CalendarDays size={16}/> This week <ChevronDown size={15}/></button></div>
        {active !== 'Dashboard' && <div className="section-notice"><Sparkles size={18}/><div><strong>{active}</strong><span>This section is ready for you. Explore your learning dashboard below.</span></div><button onClick={() => navigateTo('Dashboard')}>Back to overview <ArrowRight size={15}/></button></div>}
        <section className="hero-card"><div className="hero-copy"><div className="live-pill"><span/>{role === 'Student' ? 'YOUR NEXT CLASS' : role === 'Parent' ? 'FAMILY LEARNING SNAPSHOT' : 'TODAY IN YOUR CLASSROOM'}</div><h2>{role === 'Student' ? <>Mathematics<br/>with Ms. Olivia</> : role === 'Parent' ? <>A bright week<br/>for the Morgan family</> : <>Your classroom<br/>is ready, Olivia</>}</h2><p>{role === 'Student' ? 'Algebra · Linear equations' : role === 'Parent' ? 'Maya and Leo are making steady progress' : '3 classes · 24 students · 5 items to review'}</p><div className="class-meta"><span><Clock3 size={15}/>{role === 'Student' ? '10:30 AM – 11:15 AM' : role === 'Parent' ? '2 children enrolled' : 'Next class · 9:30 AM'}</span><span className="meta-divider"/><span>{role === 'Student' ? 'Room 3B · Live online' : role === 'Parent' ? 'All attendance up to date' : 'Year 8 · Mathematics'}</span></div><button className="join-button" onClick={() => setNotice(true)}>{role === 'Student' ? <><Play size={15} fill="currentColor"/> Join classroom</> : role === 'Parent' ? <><Users size={15}/> View family overview</> : <><FileText size={15}/> Open teacher workspace</>} <ArrowRight size={16}/></button></div><div className="hero-art" aria-hidden="true"><div className="orbit orbit-one"/><div className="orbit orbit-two"/><div className="float-card card-a"><span>{role === 'Teacher' ? '24 students' : role === 'Parent' ? '96% attendance' : 'y = mx + b'}</span></div><div className="float-card card-b"><span>✳</span> {role === 'Parent' ? 'Growing every day!' : role === 'Teacher' ? 'You’ve got this!' : 'Let’s learn!'}</div><div className="hero-spark spark-a">✦</div><div className="hero-spark spark-b">✧</div><div className="hero-blob"><GraduationCap size={66}/></div></div><div className="hero-index">01 <span>/ 03</span><button aria-label="Previous item"><ChevronLeft size={15}/></button><button aria-label="Next item"><ChevronRight size={15}/></button></div></section>
        <div className="stats-grid">{role === 'Student' ? <><Stat icon={<BookOpen/>} tint="purple" label="Enrolled courses" value={String(enrolledCourses.length).padStart(2, '0')} change="On track"/><Stat icon={<Check/>} tint="green" label="Tasks completed" value="18" change="+4 this week"/><Stat icon={<Activity/>} tint="orange" label="Learning streak" value="12 days" change="You’re on fire!"/><Stat icon={<Clock3/>} tint="blue" label="Learning time" value="8.5 hrs" change="+2.5 hrs this week"/></> : role === 'Parent' ? <><Stat icon={<Users/>} tint="purple" label="Children enrolled" value="02" change="Both active this week"/><Stat icon={<Check/>} tint="green" label="Average attendance" value="96%" change="Above school average"/><Stat icon={<Activity/>} tint="orange" label="Course progress" value="78%" change="+6% this month"/><Stat icon={<MessageCircle/>} tint="blue" label="Teacher updates" value="03" change="1 new message"/></> : <><Stat icon={<Users/>} tint="purple" label="Students in your classes" value="24" change="Across 3 courses"/><Stat icon={<FileText/>} tint="green" label="To review" value="05" change="Due this week"/><Stat icon={<Check/>} tint="orange" label="Graded this week" value="32" change="+8 from last week"/><Stat icon={<Activity/>} tint="blue" label="Class engagement" value="87%" change="Up 5% this month"/></>}</div>
        <div className="dashboard-grid">{role === 'Student' ? <>
          <section className="panel courses-panel"><div className="panel-heading"><div><span className="panel-kicker">KEEP IT GOING</span><h3>{enrolledCourses.length ? 'Your courses' : 'Start learning'} <span className="small-count">{enrolledCourses.length}</span></h3></div><button className="text-link" onClick={() => { setActive('Explore courses') }}>{enrolledCourses.length ? 'View all' : 'Browse courses'} <ArrowRight size={15}/></button></div><div className="course-list">{enrolledCourses.length ? enrolledCourses.map(courseName => <div className="course-row" key={courseName}><div className="course-icon violet"><BookOpen size={15}/></div><div className="course-main"><div className="course-name-line"><strong>{courseName}</strong><span className="course-progress-label">Enrolled</span></div><span className="teacher-name">Ready to begin learning</span></div></div>) : <div className="dashboard-course-empty"><p>No courses enrolled yet.</p><span>Explore the catalog and enroll to start your learning plan.</span></div>}</div><button className="browse-link" onClick={() => setActive('Explore courses')}><Plus size={16}/> Explore more courses</button></section>
          <section className="panel activity-panel"><div className="panel-heading"><div><span className="panel-kicker">LITTLE BY LITTLE</span><h3>Learning activity</h3></div><button className="period-button">This week <ChevronDown size={14}/></button></div><div className="activity-summary"><strong>8.5 <small>hrs</small></strong><span className="trend"><ArrowUpRight size={14}/> 18% <i>vs last week</i></span></div><div className="chart" aria-label="Weekly learning activity chart">{week.map((d,i)=><div className="chart-day" key={d.day}><div className="bar-area"><span className={`bar ${i===3?'bar-active':''}`} style={{height:`${d.height}%`}}><i>{i===3?'2.4h':''}</i></span></div><span className={i===3?'day-active':''}>{d.day}</span></div>)}</div><div className="chart-legend"><span><i/> Study time</span><span>Goal: 2 hrs / day</span></div></section>
          <section className="panel schedule-panel"><div className="panel-heading"><div><span className="panel-kicker">MARK YOUR CALENDAR</span><h3>Coming up</h3></div><button className="icon-button small-more" aria-label="More schedule options"><MoreHorizontal size={19}/></button></div><div className="schedule-list"><ScheduleItem date="14" month="OCT" title="Mathematics" detail="Algebra · Ms. Olivia Chen" time="10:30 AM" color="purple" live/><ScheduleItem date="14" month="OCT" title="English Language" detail="Creative writing · Mrs. Ava Patel" time="1:00 PM" color="orange"/><ScheduleItem date="15" month="OCT" title="Science project" detail="The solar system · Due tomorrow" time="11:59 PM" color="blue"/></div><button className="text-link schedule-link" onClick={() => setActive('Timetable')}>View full timetable <ArrowRight size={15}/></button></section>
          <section className="focus-card"><div className="focus-decor">✳</div><div className="focus-content"><span className="panel-kicker">A LITTLE REMINDER</span><h3>Progress is progress,<br/>no matter how small.</h3><p>Every lesson you finish is a step toward something wonderful.</p><button onClick={() => setActive('My progress')}>See your progress <ArrowRight size={15}/></button></div><div className="focus-mark">✦</div></section>
        </> : role === 'Parent' ? <>
          <section className="panel courses-panel"><div className="panel-heading"><div><span className="panel-kicker">YOUR FAMILY</span><h3>Children’s progress</h3></div><button className="text-link" onClick={() => setActive('My children')}>View children <ArrowRight size={15}/></button></div><div className="child-list"><ChildProgress initials="MK" name="Maya Morgan" grade="Year 8 · 6 courses" progress={78} color="violet"/><ChildProgress initials="LM" name="Leo Morgan" grade="Year 5 · 5 courses" progress={64} color="blue"/></div><div className="parent-note"><Check size={15}/><span>Both children are on track with their learning goals.</span></div></section>
          <section className="panel activity-panel"><div className="panel-heading"><div><span className="panel-kicker">WELLBEING & ROUTINE</span><h3>Attendance this month</h3></div><span className="attendance-badge"><Check size={13}/> Excellent</span></div><div className="attendance-score">96<small>%</small><span>Present on 24 of 25 school days</span></div><div className="attendance-track"><span/></div><div className="attendance-foot"><span><i className="present-dot"/> Present <b>24 days</b></span><span><i className="absent-dot"/> Absent <b>1 day</b></span></div></section>
          <section className="panel schedule-panel"><div className="panel-heading"><div><span className="panel-kicker">STAY IN THE LOOP</span><h3>Recent updates</h3></div><button className="text-link" onClick={() => setActive('Messages')}>Messages <ArrowRight size={15}/></button></div><div className="update-list"><UpdateItem initials="OC" title="A note from Ms. Olivia" detail="Maya made a great contribution in class today." time="Today · 9:12 AM"/><UpdateItem initials="EB" title="Science project reminder" detail="Leo’s solar system project is due Friday." time="Yesterday"/><UpdateItem initials="SC" title="School newsletter" detail="October events and important dates." time="Oct 12"/></div></section>
          <section className="focus-card parent-focus"><div className="focus-decor">✳</div><div className="focus-content"><span className="panel-kicker">FAMILY CALENDAR</span><h3>Nothing beats<br/>learning together.</h3><p>Parent–teacher check-in · Thursday, October 22 at 4:00 PM.</p><button onClick={() => setActive('School calendar')}>Open school calendar <ArrowRight size={15}/></button></div><div className="focus-mark">✦</div></section>
        </> : <>
          <section className="panel courses-panel"><div className="panel-heading"><div><span className="panel-kicker">YOUR TEACHING SPACE</span><h3>Course overview</h3></div><button className="text-link" onClick={() => setActive('Explore courses')}>Manage courses <ArrowRight size={15}/></button></div><div className="teacher-course-list"><TeacherCourse name="Mathematics · Year 8" students="24 students" due="3 to grade" color="violet"/><TeacherCourse name="Mathematics · Year 7" students="21 students" due="1 to grade" color="blue"/><TeacherCourse name="Algebra foundations" students="18 students" due="1 to grade" color="peach"/></div><button className="browse-link" onClick={() => setActive('Students')}><Users size={15}/> Open student directory</button></section>
          <section className="panel activity-panel"><div className="panel-heading"><div><span className="panel-kicker">CLASSROOM PULSE</span><h3>Student engagement</h3></div><button className="period-button">This week <ChevronDown size={14}/></button></div><div className="activity-summary"><strong>87<small>%</small></strong><span className="trend"><ArrowUpRight size={14}/> 5% <i>vs last month</i></span></div><div className="engagement-list"><Engagement subject="Lesson participation" percent={92} color="violet"/><Engagement subject="Assignment completion" percent={84} color="blue"/><Engagement subject="Live class attendance" percent={87} color="peach"/></div><div className="chart-legend"><span><i/> Engagement score</span><span>Across 3 classes</span></div></section>
          <section className="panel schedule-panel"><div className="panel-heading"><div><span className="panel-kicker">YOUR TEACHING DAY</span><h3>Today’s schedule</h3></div><button className="text-link" onClick={() => setActive('Schedule')}>Full schedule <ArrowRight size={15}/></button></div><div className="schedule-list"><ScheduleItem date="14" month="OCT" title="Year 8 Mathematics" detail="Algebra · Room 3B" time="9:30 AM" color="purple"/><ScheduleItem date="14" month="OCT" title="Year 7 Mathematics" detail="Fractions · Room 2A" time="11:15 AM" color="blue"/><ScheduleItem date="14" month="OCT" title="Office hours" detail="Student support · Online" time="2:00 PM" color="orange"/></div><button className="text-link schedule-link" onClick={() => setActive('Schedule')}>Manage timetable <ArrowRight size={15}/></button></section>
          <section className="focus-card teacher-focus"><div className="focus-decor">✳</div><div className="focus-content"><span className="panel-kicker">QUICK ACTION</span><h3>Keep the feedback<br/>flowing.</h3><p>Five assignments are waiting for your feedback this week.</p><button onClick={() => setActive('Assignments')}>Review assignments <ArrowRight size={15}/></button></div><div className="focus-mark">✦</div></section>
        </>}
        </div>
        </>}
        <footer className="footer"><span>© 2026 OneonDigital</span><span>Learn Your Way. Grow Every Day. <b>✳</b></span><button>Privacy · Help</button></footer>
      </div>
    </main>
  </div>
}

function Stat({icon,tint,label,value,change}:{icon:React.ReactNode;tint:string;label:string;value:string;change:string}) { return <div className="stat-card"><div className="stat-top"><span className={`stat-icon ${tint}`}>{icon}</span><span className="stat-more"><MoreHorizontal size={18}/></span></div><span className="stat-label">{label}</span><div className="stat-value">{value}</div><div className="stat-change"><span className="change-dot"/>{change}</div></div> }
function ScheduleItem({date,month,title,detail,time,color,live=false}:{date:string;month:string;title:string;detail:string;time:string;color:string;live?:boolean}) { return <div className="schedule-item"><div className={`date-tile ${color}`}><b>{date}</b><span>{month}</span></div><div className="schedule-copy"><strong>{title} {live&&<span className="live-tag">LIVE</span>}</strong><span>{detail}</span></div><span className="schedule-time">{time}</span></div> }
function ChildProgress({initials,name,grade,progress,color}:{initials:string;name:string;grade:string;progress:number;color:string}) { return <div className="child-progress"><div className={`child-avatar ${color}`}>{initials}</div><div className="child-info"><div className="child-title"><strong>{name}</strong><span>{progress}%</span></div><span className="child-grade">{grade}</span><div className="progress-track"><span className={color} style={{width:`${progress}%`}}/></div></div><ArrowUpRight className="child-arrow" size={17}/></div> }
function UpdateItem({initials,title,detail,time}:{initials:string;title:string;detail:string;time:string}) { return <div className="update-item"><div className="update-avatar">{initials}</div><div className="update-copy"><strong>{title}</strong><span>{detail}</span></div><time>{time}</time></div> }
function TeacherCourse({name,students,due,color}:{name:string;students:string;due:string;color:string}) { return <div className="teacher-course"><span className={`course-icon ${color}`}><BookOpen size={16}/></span><div className="teacher-course-copy"><strong>{name}</strong><span>{students}</span></div><span className="grading-pill">{due}</span><ArrowRight size={15} className="teacher-course-arrow"/></div> }
function Engagement({subject,percent,color}:{subject:string;percent:number;color:string}) { return <div className="engagement-row"><div><span>{subject}</span><b>{percent}%</b></div><div className="progress-track"><span className={color} style={{width:`${percent}%`}}/></div></div> }
