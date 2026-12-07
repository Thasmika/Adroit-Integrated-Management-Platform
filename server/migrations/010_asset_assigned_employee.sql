-- Migration 010: a vehicle / machine can be assigned to an employee (driver / operator / user).
-- Additive only: existing assets keep all their data and start with no assigned employee.
-- If the employee record is ever deleted, the asset simply becomes unassigned.

ALTER TABLE assets ADD COLUMN IF NOT EXISTS assigned_employee_id uuid REFERENCES employees(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS assets_assigned_employee_idx ON assets (assigned_employee_id);
