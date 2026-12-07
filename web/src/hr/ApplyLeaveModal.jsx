import React, { useMemo, useState, useEffect } from 'react';
import { useStore } from '../core/store.jsx';
import { Modal, Field, DateInput, Icon } from '../core/ui.jsx';
import { iso, TODAY } from '../core/shared.js';
import { scopeEmployees } from '../core/access.js';
import { LEAVE_TYPES, leaveTaken } from './data.js';
import LeavePrintModal from './LeavePrintModal.jsx';
import { AddableSelect, withLookup } from '../core/AddableSelect.jsx';

// With `leave`, the same form edits that existing application (employee fixed, values pre-filled).
export default function ApplyLeaveModal({ emp: givenEmp, leave: editing, onClose }) {
  const { state, act, notify } = useStore();
  const fixedEmp = givenEmp || (editing ? state.employees.find((e) => e.id === editing.empId) || { id: editing.empId } : null);
  const [busy, setBusy] = useState(false);
  const u = state.user;
  const pool = useMemo(() => scopeEmployees(u, state.employees).filter((e) => e.status === 'Active' || e.status === 'On Notice'), [state.employees, u]);
  const depts = [...new Set(pool.map((e) => e.department))];
  const [dept, setDept] = useState(fixedEmp?.department || depts[0]);
  const deptEmps = pool.filter((e) => e.department === dept);
  const [empId, setEmpId] = useState(fixedEmp?.id || deptEmps[0]?.id);
  const emp = state.employees.find((e) => e.id === empId);
  const [type, setType] = useState(editing?.type || LEAVE_TYPES[0]);
  const [start, setStart] = useState(editing ? editing.start : iso(new Date(TODAY.getTime() + 14 * 864e5)));
  const [end, setEnd] = useState(editing ? editing.end : iso(new Date(TODAY.getTime() + 43 * 864e5)));
  const [reason, setReason] = useState(editing?.reason || '');
  const [contact, setContact] = useState(editing ? (editing.contactAbroad || '') : emp ? (emp.emergencyContact || emp.mobile || '') : '');
  const [err, setErr] = useState('');
  const [printAfterSubmit, setPrintAfterSubmit] = useState(null); // leave object if user wants to print

  // Item 7: Once select employee, auto-fill home number / emergency contact
  useEffect(() => {
    if (emp && !editing) {
      const homeNumber = emp.emergencyContact || emp.mobile || '';
      setContact(homeNumber);
    }
  }, [empId]);

  const days = start && end ? Math.round((new Date(end) - new Date(start)) / 864e5) + 1 : 0;
  const overlap = emp && state.leaves.some((l) => l.id !== editing?.id && l.empId === emp.id && !['Rejected', 'Completed', 'Cancelled'].includes(l.status) && !(l.end < start || l.start > end));

  const submit = async (e) => {
    e.preventDefault();
    if (!emp) { setErr('Select the employee.'); return; }
    if (!start || !end) { setErr('Enter the first and last day of leave.'); return; }
    if (days < 1) { setErr('The last day must be on or after the first day.'); return; }
    if (days > 366) { setErr(`These dates give ${days} days of leave. Check the year of the first and last day.`); return; }
    if (!reason.trim()) { setErr('Enter the reason or remarks.'); return; }
    if (overlap && !(editing && ['Rejected', 'Completed', 'Cancelled'].includes(editing.status))) { setErr('This employee already has leave recorded in these dates.'); return; }
    setBusy(true);
    if (editing) {
      try {
        await act.updateLeave(editing.id, { type, start, end, reason, contactAbroad: contact });
        notify(`Leave application ${editing.id} updated`);
        onClose();
      } catch (x) { setErr(x.message); setBusy(false); }
      return;
    }
    try {
      const l = await act.submitLeave({ empId: emp.id, type, start, end, reason, contactAbroad: contact });
      notify(`Leave request ${l.id} submitted for ${emp.name}. HR will review it.`);
      setPrintAfterSubmit(l);
    } catch (x) { setErr(x.message); setBusy(false); }
  };

  if (printAfterSubmit) {
    return <LeavePrintModal leave={printAfterSubmit} emp={emp} close={() => { setPrintAfterSubmit(null); onClose(); }} />;
  }

  return (
    <Modal title={editing ? `Edit leave application ${editing.id}` : 'New leave request'} onClose={onClose}
      footer={<><button className="btn" type="button" onClick={onClose}>Cancel</button><button className="btn btn-primary" form="leave-form" type="submit" disabled={busy}><Icon n="check" size={16} /> {editing ? (busy ? 'Saving…' : 'Save changes') : busy ? 'Submitting…' : 'Submit request'}</button></>}>
      <form id="leave-form" className="form-grid" onSubmit={submit}>
        {editing && <p className="field-hint span-2">Employee: <strong>{editing.empId} · {fixedEmp?.name || ''}</strong> · stage: <strong>{editing.status}</strong> (editing does not change the stage)</p>}
        {!fixedEmp && (
          <>
            <Field label="Department / branch">
              <select id="lv-dept" value={dept} disabled={depts.length === 1} onChange={(e) => { const newDept = e.target.value; setDept(newDept); const first = pool.find((x) => x.department === newDept); setEmpId(first?.id); }}>
                {depts.map((d) => <option key={d}>{d}</option>)}
              </select>
            </Field>
            <Field label="Employee">
              <select id="lv-emp" value={empId} onChange={(e) => setEmpId(e.target.value)}>
                {deptEmps.map((x) => <option key={x.id} value={x.id}>{x.id} · {x.name}</option>)}
              </select>
            </Field>
          </>
        )}
        <Field label="Leave type" span={2}>
          <AddableSelect id="lv-type" value={type} onChange={(e) => setType(e.target.value)} options={withLookup(state.config, 'leaveType', LEAVE_TYPES)}
            onAdd={(v) => act.addLookup('leaveType', v)} placeholder="New leave type, e.g. Maternity Leave" />
        </Field>
        <Field label="From"><DateInput id="lv-start" value={start} onChange={(e) => setStart(e.target.value)} /></Field>
        <Field label="To (last day of leave)"><DateInput id="lv-end" value={end} onChange={(e) => setEnd(e.target.value)} /></Field>
        <div className="calc span-2">
          <span><strong>{Math.max(0, days)}</strong> calendar days</span>
          {emp && type === 'Annual Leave' && <span>Annual leave already taken in {TODAY.getFullYear()}: <strong>{leaveTaken(state.leaves, emp)}</strong> days</span>}
          {type === 'Sick Leave' && <span>Attach the medical certificate after submission</span>}
        </div>
        <Field label="Reason / remarks" span={2}>
          <textarea id="lv-reason" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Annual vacation to home country" />
        </Field>
        <Field label="Contact while on leave / Home number" hint="Auto-filled from employee profile; update if using a different overseas number" span={2}>
          <input id="lv-contact" value={contact} onChange={(e) => setContact(e.target.value)} placeholder="Home number / phone abroad" />
        </Field>
        {err && <p className="error span-2" role="alert">{err}</p>}
        <p className="field-hint span-2">
          Route: Department Head / HR submits → HR review → Management approval → vacation → rejoining recorded.
          {emp?.sponsor && <> (Visa Sponsor: <strong>{emp.sponsor}</strong>)</>}
        </p>
      </form>
    </Modal>
  );
}
