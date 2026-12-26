-- Enrollments made before the LMS had no access status. Unconfirmed payments for paid courses wait for an administrator, as new ones do.
UPDATE enrollments e SET status = 'pending' FROM courses c WHERE c.id = e.course_id AND c.price_cents > 0 AND e.payment_status <> 'paid' AND e.status = 'active';
