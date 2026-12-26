-- Files are stored in PostgreSQL so uploads work without an external object store.
CREATE TABLE files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid REFERENCES users(id) ON DELETE SET NULL,
  purpose text NOT NULL CHECK (purpose IN ('avatar', 'thumbnail', 'course', 'submission', 'branding')),
  name text NOT NULL,
  mime text NOT NULL,
  size integer NOT NULL CHECK (size > 0),
  data bytea NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX files_owner_idx ON files (owner_id);

ALTER TABLE users
  ADD COLUMN is_active boolean NOT NULL DEFAULT true,
  ADD COLUMN avatar_file_id uuid REFERENCES files(id) ON DELETE SET NULL,
  ADD COLUMN phone text,
  ADD COLUMN onboarding_step integer NOT NULL DEFAULT 0,
  ADD COLUMN onboarding_completed_at timestamptz,
  ADD COLUMN notification_prefs jsonb NOT NULL DEFAULT '{}',
  ADD COLUMN last_active_at timestamptz,
  ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now();
CREATE INDEX users_role_created_idx ON users (role, created_at DESC);

CREATE TABLE sessions (
  token_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sessions_user_idx ON sessions (user_id);

CREATE TABLE password_reset_tokens (
  token_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX password_reset_user_idx ON password_reset_tokens (user_id);

CREATE TABLE rate_limits (
  key text PRIMARY KEY,
  hits integer NOT NULL,
  resets_at timestamptz NOT NULL
);

CREATE TABLE student_profiles (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  education_level text,
  interests text[] NOT NULL DEFAULT '{}',
  preferred_subjects text[] NOT NULL DEFAULT '{}',
  learning_goals text,
  weekly_goal_minutes integer NOT NULL DEFAULT 120 CHECK (weekly_goal_minutes BETWEEN 0 AND 6000),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE teacher_profiles (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  biography text,
  subjects text[] NOT NULL DEFAULT '{}',
  expertise text,
  experience_years integer CHECK (experience_years BETWEEN 0 AND 80),
  qualifications text,
  accepts_messages boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- student_id stays empty until the child approves, so a request never reveals whether an email has an account.
CREATE TABLE parent_child_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  student_email text NOT NULL,
  student_id uuid REFERENCES users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'revoked')),
  created_at timestamptz NOT NULL DEFAULT now(),
  responded_at timestamptz,
  CHECK (status <> 'approved' OR student_id IS NOT NULL)
);
CREATE UNIQUE INDEX parent_child_open_idx ON parent_child_links (parent_id, student_email) WHERE status IN ('pending', 'approved');
CREATE INDEX parent_child_student_idx ON parent_child_links (student_id) WHERE status = 'approved';
CREATE INDEX parent_child_email_idx ON parent_child_links (student_email) WHERE status = 'pending';

CREATE TABLE categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX categories_name_idx ON categories (lower(name));

CREATE TABLE subjects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id uuid NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX subjects_name_idx ON subjects (category_id, lower(name));

INSERT INTO categories (name, description) VALUES
  ('Mathematics', 'Numbers, algebra, geometry and reasoning'),
  ('Science', 'Physics, chemistry, biology and the natural world'),
  ('English', 'Reading, writing and communication'),
  ('Computer Science', 'Programming, data and digital skills'),
  ('Creative Arts', 'Design, music and visual expression'),
  ('Life Skills', 'Study habits, wellbeing and practical skills');

-- 'approved' keeps its existing meaning: the course is published.
ALTER TABLE courses DROP CONSTRAINT courses_status_check;
ALTER TABLE courses
  ADD CONSTRAINT courses_status_check CHECK (status IN ('draft', 'pending', 'changes_requested', 'approved', 'rejected', 'archived')),
  ALTER COLUMN status SET DEFAULT 'draft',
  ADD COLUMN category_id uuid REFERENCES categories(id) ON DELETE RESTRICT,
  ADD COLUMN subject_id uuid REFERENCES subjects(id) ON DELETE SET NULL,
  ADD COLUMN difficulty text CHECK (difficulty IN ('Beginner', 'Intermediate', 'Advanced')),
  ADD COLUMN duration_minutes integer CHECK (duration_minutes > 0),
  ADD COLUMN thumbnail_file_id uuid REFERENCES files(id) ON DELETE SET NULL,
  ADD COLUMN objectives text[] NOT NULL DEFAULT '{}',
  ADD COLUMN prerequisites text NOT NULL DEFAULT '',
  ADD COLUMN visibility text NOT NULL DEFAULT 'public' CHECK (visibility IN ('public', 'unlisted')),
  ADD COLUMN enrollment_open boolean NOT NULL DEFAULT true,
  ADD COLUMN sequential_lessons boolean NOT NULL DEFAULT false,
  ADD COLUMN require_assessments boolean NOT NULL DEFAULT false,
  ADD COLUMN submitted_at timestamptz,
  ADD COLUMN published_at timestamptz,
  ADD COLUMN reviewed_by uuid REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN reviewed_at timestamptz,
  ADD COLUMN review_note text,
  ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now();
UPDATE courses SET published_at = created_at WHERE status = 'approved';
UPDATE courses SET submitted_at = created_at WHERE status = 'pending';
CREATE INDEX courses_status_idx ON courses (status, published_at DESC);
CREATE INDEX courses_teacher_idx ON courses (teacher_id);
CREATE INDEX courses_category_idx ON courses (category_id);

UPDATE courses c SET category_id = k.id FROM categories k
WHERE c.category_id IS NULL AND ((c.title ILIKE '%math%' AND k.name = 'Mathematics') OR (c.title ILIKE '%english%' AND k.name = 'English') OR (c.title ILIKE '%science%' AND k.name = 'Science'));

CREATE TABLE course_modules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id uuid NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  position integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX course_modules_course_idx ON course_modules (course_id, position);

CREATE TABLE lessons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id uuid NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  module_id uuid NOT NULL REFERENCES course_modules(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  content_type text NOT NULL DEFAULT 'text' CHECK (content_type IN ('text', 'video', 'document', 'link')),
  body text NOT NULL DEFAULT '',
  url text,
  file_id uuid REFERENCES files(id) ON DELETE SET NULL,
  duration_minutes integer CHECK (duration_minutes > 0),
  position integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX lessons_module_idx ON lessons (module_id, position);
CREATE INDEX lessons_course_idx ON lessons (course_id);

CREATE TABLE lesson_resources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lesson_id uuid NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  title text NOT NULL,
  url text,
  file_id uuid REFERENCES files(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (url IS NOT NULL OR file_id IS NOT NULL)
);
CREATE INDEX lesson_resources_lesson_idx ON lesson_resources (lesson_id);

-- Existing enrollments stay active. New paid enrollments start as 'pending' until payment is confirmed.
ALTER TABLE enrollments
  ADD COLUMN status text NOT NULL DEFAULT 'active' CHECK (status IN ('pending', 'active', 'completed', 'cancelled')),
  ADD COLUMN completed_at timestamptz,
  ADD COLUMN last_lesson_id uuid REFERENCES lessons(id) ON DELETE SET NULL,
  ADD COLUMN last_accessed_at timestamptz;
CREATE INDEX enrollments_student_idx ON enrollments (student_id, status);
CREATE INDEX enrollments_created_idx ON enrollments (created_at);

CREATE TABLE lesson_progress (
  student_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  lesson_id uuid NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  first_opened_at timestamptz NOT NULL DEFAULT now(),
  last_opened_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  PRIMARY KEY (student_id, lesson_id)
);
CREATE INDEX lesson_progress_lesson_idx ON lesson_progress (lesson_id);

CREATE TABLE learning_activity (
  student_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  course_id uuid NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  day date NOT NULL DEFAULT current_date,
  seconds integer NOT NULL DEFAULT 0,
  last_beat_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (student_id, course_id, day)
);
CREATE INDEX learning_activity_day_idx ON learning_activity (day);

CREATE TABLE lesson_notes (
  student_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  lesson_id uuid NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  body text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (student_id, lesson_id)
);

CREATE TABLE assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id uuid NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  instructions text NOT NULL DEFAULT '',
  total_marks integer NOT NULL CHECK (total_marks BETWEEN 1 AND 1000),
  due_at timestamptz,
  submission_type text NOT NULL DEFAULT 'text' CHECK (submission_type IN ('text', 'file', 'both')),
  allow_late boolean NOT NULL DEFAULT true,
  allow_resubmit boolean NOT NULL DEFAULT true,
  attachment_file_id uuid REFERENCES files(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX assignments_course_idx ON assignments (course_id, status);
CREATE INDEX assignments_due_idx ON assignments (due_at) WHERE status = 'published';

CREATE TABLE assignment_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id uuid NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body text NOT NULL DEFAULT '',
  file_id uuid REFERENCES files(id) ON DELETE SET NULL,
  attempt integer NOT NULL DEFAULT 1,
  is_late boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'graded', 'returned')),
  marks numeric(7,2) CHECK (marks >= 0),
  feedback text NOT NULL DEFAULT '',
  submitted_at timestamptz NOT NULL DEFAULT now(),
  graded_by uuid REFERENCES users(id) ON DELETE SET NULL,
  graded_at timestamptz,
  UNIQUE (assignment_id, student_id),
  CHECK (status <> 'graded' OR marks IS NOT NULL)
);
CREATE INDEX submissions_student_idx ON assignment_submissions (student_id);

CREATE TABLE quizzes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id uuid NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  due_at timestamptz,
  time_limit_minutes integer CHECK (time_limit_minutes BETWEEN 1 AND 600),
  max_attempts integer CHECK (max_attempts BETWEEN 1 AND 100),
  passing_percent integer NOT NULL DEFAULT 60 CHECK (passing_percent BETWEEN 1 AND 100),
  shuffle boolean NOT NULL DEFAULT false,
  show_answers boolean NOT NULL DEFAULT true,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX quizzes_course_idx ON quizzes (course_id, status);

CREATE TABLE quiz_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quiz_id uuid NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
  prompt text NOT NULL,
  explanation text NOT NULL DEFAULT '',
  marks integer NOT NULL DEFAULT 1 CHECK (marks BETWEEN 1 AND 100),
  position integer NOT NULL
);
CREATE INDEX quiz_questions_quiz_idx ON quiz_questions (quiz_id, position);

CREATE TABLE quiz_options (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id uuid NOT NULL REFERENCES quiz_questions(id) ON DELETE CASCADE,
  label text NOT NULL,
  is_correct boolean NOT NULL DEFAULT false,
  position integer NOT NULL
);
CREATE INDEX quiz_options_question_idx ON quiz_options (question_id, position);

CREATE TABLE quiz_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quiz_id uuid NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  question_order uuid[] NOT NULL,
  started_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz,
  submitted_at timestamptz,
  score integer,
  max_score integer,
  percent integer CHECK (percent BETWEEN 0 AND 100),
  passed boolean
);
CREATE INDEX quiz_attempts_student_idx ON quiz_attempts (student_id, quiz_id);
CREATE INDEX quiz_attempts_quiz_idx ON quiz_attempts (quiz_id);
CREATE UNIQUE INDEX quiz_attempts_open_idx ON quiz_attempts (quiz_id, student_id) WHERE submitted_at IS NULL;

CREATE TABLE quiz_answers (
  attempt_id uuid NOT NULL REFERENCES quiz_attempts(id) ON DELETE CASCADE,
  question_id uuid NOT NULL REFERENCES quiz_questions(id) ON DELETE CASCADE,
  option_ids uuid[] NOT NULL,
  is_correct boolean,
  PRIMARY KEY (attempt_id, question_id)
);

CREATE TABLE student_achievements (
  student_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code text NOT NULL,
  earned_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (student_id, code)
);

CREATE TABLE certificates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  student_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  course_id uuid NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  student_name text NOT NULL,
  course_title text NOT NULL,
  completed_at timestamptz NOT NULL,
  issued_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (student_id, course_id)
);

CREATE TABLE bookmarks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  course_id uuid REFERENCES courses(id) ON DELETE CASCADE,
  lesson_id uuid REFERENCES lessons(id) ON DELETE CASCADE,
  resource_id uuid REFERENCES lesson_resources(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (num_nonnulls(course_id, lesson_id, resource_id) = 1),
  UNIQUE (student_id, course_id),
  UNIQUE (student_id, lesson_id),
  UNIQUE (student_id, resource_id)
);

CREATE TABLE course_reviews (
  course_id uuid NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rating integer NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (course_id, student_id)
);

ALTER TABLE notifications
  ADD COLUMN type text NOT NULL DEFAULT 'general',
  ADD COLUMN link text,
  ADD COLUMN read_at timestamptz,
  ADD COLUMN dedupe_key text;
CREATE INDEX notifications_user_idx ON notifications (user_id, created_at DESC);
CREATE UNIQUE INDEX notifications_dedupe_idx ON notifications (user_id, dedupe_key) WHERE dedupe_key IS NOT NULL;

CREATE TABLE announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id uuid REFERENCES users(id) ON DELETE SET NULL,
  course_id uuid REFERENCES courses(id) ON DELETE CASCADE,
  audience text NOT NULL DEFAULT 'All' CHECK (audience IN ('All', 'Student', 'Teacher', 'Parent')),
  title text NOT NULL,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX announcements_course_idx ON announcements (course_id, created_at DESC);

CREATE TABLE conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  teacher_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  course_id uuid NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (parent_id, teacher_id, student_id, course_id)
);
CREATE INDEX conversations_teacher_idx ON conversations (teacher_id);

CREATE TABLE messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body text NOT NULL,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX messages_conversation_idx ON messages (conversation_id, created_at);

CREATE TABLE contact_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  email text NOT NULL,
  subject text NOT NULL,
  message text NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid,
  actor_name text NOT NULL,
  action text NOT NULL,
  target_type text NOT NULL,
  target_id text,
  target_label text NOT NULL DEFAULT '',
  detail jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_logs_created_idx ON audit_logs (created_at DESC);

CREATE FUNCTION reject_audit_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only';
END $$;
CREATE TRIGGER audit_logs_append_only BEFORE UPDATE OR DELETE ON audit_logs FOR EACH ROW EXECUTE FUNCTION reject_audit_change();

CREATE TABLE platform_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  updated_by uuid REFERENCES users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
