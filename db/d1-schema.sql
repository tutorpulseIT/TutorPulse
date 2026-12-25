CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, role TEXT NOT NULL CHECK (role IN ('Student','Parent','Teacher','Admin')), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS courses (id TEXT PRIMARY KEY, teacher_id TEXT, title TEXT NOT NULL, description TEXT NOT NULL, price_cents INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'approved', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS enrollments (id TEXT PRIMARY KEY, course_id TEXT NOT NULL REFERENCES courses(id), student_id TEXT NOT NULL REFERENCES users(id), parent_id TEXT, payment_status TEXT NOT NULL DEFAULT 'pending', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
INSERT OR IGNORE INTO users (id,name,email,password_hash,role) VALUES
('demo-student','Maya Kim','maya@tutorpulse.school','$2b$10$oUzgGG722ajlfvW9hcN5I.gTe4sn9PrUBWNVKHt3wK2Kn49hB9QrK','Student'),
('demo-parent','Alex Morgan','alex@tutorpulse.school','$2b$10$zhYSqxAnYGURQ2syg5rEo..olqxQOngSBwHwu9oh6FUl/ILDJy2Eu','Parent'),
('demo-teacher','Olivia Chen','olivia@tutorpulse.school','$2b$10$s4Scugr82mmJnVaJw73ISe0P36MyRRoafjpSt6s5pAsFSC3jqb/za','Teacher'),
('demo-admin','Jordan Davis','admin@tutorpulse.school','$2b$10$idCAAWuEPlG3Zn4JNTQTHOsel/fqSxkdxXWrK8g/Pq6c6H5pMzMX.','Admin');
INSERT OR IGNORE INTO courses (id,teacher_id,title,description,price_cents,status) VALUES
('math-mastery','demo-teacher','Mathematics Mastery','Build confidence with algebra, geometry and real-world challenges.',2999,'approved'),
('english-communication','demo-teacher','English Communication','Find your voice through stories, conversation and creative projects.',2499,'approved'),
('science-explorers','demo-teacher','Science Explorers','Ask big questions, run experiments and understand the world around us.',3499,'approved');
