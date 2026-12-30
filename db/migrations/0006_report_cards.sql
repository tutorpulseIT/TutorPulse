-- A teacher's report card for one student in one course and term. Scores are stored as they stood when it was saved.
CREATE TABLE report_cards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  course_id uuid NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  teacher_id uuid REFERENCES users(id) ON DELETE SET NULL,
  term text NOT NULL CHECK (term IN ('Term 1', 'Term 2', 'Final')),
  lessons_done integer NOT NULL,
  lessons_total integer NOT NULL,
  quiz_percent integer,
  assignment_percent integer,
  exam_percent integer CHECK (exam_percent BETWEEN 0 AND 100),
  overall_percent integer,
  grade text NOT NULL CHECK (grade IN ('A+', 'A', 'B+', 'B', 'C', 'D', 'E')),
  ratings jsonb NOT NULL DEFAULT '{}',
  strengths text NOT NULL DEFAULT '',
  improvements text NOT NULL DEFAULT '',
  remarks text NOT NULL,
  published_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (student_id, course_id, term)
);
CREATE INDEX report_cards_course_idx ON report_cards (course_id);

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'tutorpulse_web') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON report_cards TO tutorpulse_web;
  END IF;
END $$;
