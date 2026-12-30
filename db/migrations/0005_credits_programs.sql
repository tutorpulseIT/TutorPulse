-- Credits, student groups, extracurricular categories, programs (bundles of courses) and their certificates.
ALTER TABLE courses
  ADD COLUMN credits integer NOT NULL DEFAULT 5 CHECK (credits BETWEEN 1 AND 60),
  ADD COLUMN student_group text NOT NULL DEFAULT 'All' CHECK (student_group IN ('All', 'Nursery', 'LKG', 'UKG', 'Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5', 'Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10', 'Class 11', 'Class 12', 'Diploma'));
-- The class a student says they are in, used to show them the right programs and activities.
ALTER TABLE student_profiles ADD COLUMN class_group text CHECK (class_group IN ('Nursery', 'LKG', 'UKG', 'Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5', 'Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10', 'Class 11', 'Class 12', 'Diploma'));
UPDATE courses c SET credits = 10 FROM categories k WHERE k.id = c.category_id AND k.name IN ('Mathematics', 'Science', 'English', 'Computer Science');

ALTER TABLE categories ADD COLUMN extracurricular boolean NOT NULL DEFAULT false;
INSERT INTO categories (name, description)
  SELECT v.name, v.description FROM (VALUES ('Music', 'Singing, instruments and rhythm'), ('Dance', 'Classical, folk and modern dance'), ('Sports & Yoga', 'Fitness, games and mindfulness')) AS v(name, description)
  WHERE NOT EXISTS (SELECT 1 FROM categories k WHERE lower(k.name) = lower(v.name));
UPDATE categories SET extracurricular = true WHERE name IN ('Creative Arts', 'Music', 'Dance', 'Sports & Yoga');

-- Kept on the enrollment, so a later change to a course never rewrites credits a student already earned.
ALTER TABLE enrollments ADD COLUMN credits_earned integer;
UPDATE enrollments e SET credits_earned = c.credits FROM courses c WHERE c.id = e.course_id AND e.status = 'completed';

CREATE TABLE programs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  level text NOT NULL CHECK (level IN ('preprimary', 'school', 'intermediate', 'diploma')),
  student_group text NOT NULL DEFAULT 'All' CHECK (student_group IN ('All', 'Nursery', 'LKG', 'UKG', 'Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5', 'Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10', 'Class 11', 'Class 12', 'Diploma')),
  published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX programs_title_idx ON programs (lower(title));
CREATE TABLE program_courses (
  program_id uuid NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
  course_id uuid NOT NULL REFERENCES courses(id) ON DELETE RESTRICT,
  position integer NOT NULL,
  PRIMARY KEY (program_id, course_id)
);
CREATE TABLE program_enrollments (
  program_id uuid NOT NULL REFERENCES programs(id) ON DELETE RESTRICT,
  student_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  enrolled_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  PRIMARY KEY (program_id, student_id)
);
CREATE INDEX program_enrollments_student_idx ON program_enrollments (student_id);

ALTER TABLE certificates
  ALTER COLUMN course_id DROP NOT NULL,
  ADD COLUMN program_id uuid REFERENCES programs(id) ON DELETE RESTRICT,
  ADD COLUMN kind text NOT NULL DEFAULT 'course' CHECK (kind IN ('course', 'activity', 'program')),
  ADD COLUMN program_level text,
  ADD COLUMN credits integer,
  ADD CONSTRAINT certificates_source_check CHECK (num_nonnulls(course_id, program_id) = 1),
  ADD UNIQUE (student_id, program_id);
UPDATE certificates x SET credits = c.credits FROM courses c WHERE c.id = x.course_id;

-- The website's own login cannot create tables, so it needs rights on the new ones.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'tutorpulse_web') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON programs, program_courses, program_enrollments TO tutorpulse_web;
  END IF;
END $$;

-- A young child's profile has no email and no password. The parent who looks after it opens it from their own account.
ALTER TABLE users DROP CONSTRAINT users_login_check;
ALTER TABLE users ADD CONSTRAINT users_login_check CHECK (email IS NOT NULL OR username IS NOT NULL OR managed_by IS NOT NULL);
ALTER TABLE sessions ADD COLUMN opened_by uuid REFERENCES users(id) ON DELETE CASCADE;
