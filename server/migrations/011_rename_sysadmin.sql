-- Migration 011: the System Administrator is Nimal Premaratne.
-- The administrator account was named "System Administrator", and 77 vehicles still showed the old sample
-- user "Anjali Rao" (an inactive demo account) as Responsible officer.
-- Only display names change: login email, password, role and permissions are untouched.
-- "Responsible officer" on vehicles stores the officer's name, so it is pointed at the administrator.
-- The audit trail is history and keeps the names recorded at the time. The inactive sample account stays as it is.

UPDATE users SET name = 'Nimal Premaratne'
 WHERE id = 'u-admin' AND role = 'sysadmin' AND name = 'System Administrator';

UPDATE assets SET officer = 'Nimal Premaratne'
 WHERE officer IN ('Anjali Rao', 'System Administrator')
   AND EXISTS (SELECT 1 FROM users WHERE id = 'u-admin' AND name = 'Nimal Premaratne');
