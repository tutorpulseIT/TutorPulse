-- Certificates now wait for an administrator. Ones already issued stay approved.
ALTER TABLE certificates
  ADD COLUMN status text NOT NULL DEFAULT 'approved' CHECK (status IN ('pending', 'approved', 'rejected')),
  ADD COLUMN level text CHECK (level IN ('Beginner', 'Intermediate', 'Advanced')),
  ADD COLUMN review_note text NOT NULL DEFAULT '',
  ADD COLUMN reviewed_by uuid REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN reviewed_at timestamptz;
ALTER TABLE certificates ALTER COLUMN status SET DEFAULT 'pending';
UPDATE certificates x SET level = c.difficulty FROM courses c WHERE c.id = x.course_id;

-- A scheduled online class. The meeting itself happens on the service the teacher links to.
CREATE TABLE live_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id uuid NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  title text NOT NULL,
  starts_at timestamptz NOT NULL,
  duration_minutes integer NOT NULL CHECK (duration_minutes BETWEEN 5 AND 480),
  link text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX live_sessions_course_idx ON live_sessions (course_id, starts_at);

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'tutorpulse_web') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON live_sessions TO tutorpulse_web;
  END IF;
END $$;
