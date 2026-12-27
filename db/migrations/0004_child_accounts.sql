-- Children without an email sign in with a username. The parent who created the account looks after it.
ALTER TABLE users
  ALTER COLUMN email DROP NOT NULL,
  ADD COLUMN username text,
  ADD COLUMN managed_by uuid REFERENCES users(id) ON DELETE SET NULL,
  ADD CONSTRAINT users_username_check CHECK (username ~ '^[a-z0-9][a-z0-9._-]{2,29}$'),
  ADD CONSTRAINT users_login_check CHECK (email IS NOT NULL OR username IS NOT NULL);
CREATE UNIQUE INDEX users_username_idx ON users (username);
CREATE INDEX users_managed_by_idx ON users (managed_by) WHERE managed_by IS NOT NULL;

-- Either side can ask to connect. parent_id stays empty until the parent approves a student's request.
ALTER TABLE parent_child_links
  ALTER COLUMN parent_id DROP NOT NULL,
  ADD COLUMN requested_by text NOT NULL DEFAULT 'parent' CHECK (requested_by IN ('parent', 'student')),
  ADD COLUMN parent_email text,
  ADD CONSTRAINT parent_child_sides_check CHECK (
    (requested_by = 'parent' AND parent_id IS NOT NULL) OR (requested_by = 'student' AND student_id IS NOT NULL AND parent_email IS NOT NULL)),
  ADD CONSTRAINT parent_child_approved_check CHECK (status <> 'approved' OR parent_id IS NOT NULL);
CREATE UNIQUE INDEX parent_child_student_open_idx ON parent_child_links (student_id, parent_email) WHERE requested_by = 'student' AND status = 'pending';
CREATE INDEX parent_child_parent_email_idx ON parent_child_links (parent_email) WHERE status = 'pending';
