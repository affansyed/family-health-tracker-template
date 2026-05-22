import { useEffect, useState } from 'react';
import { CheckCircle2, Trash2, ShieldPlus, Users, Edit3, RotateCcw } from 'lucide-react';
import { collection, addDoc, deleteDoc, doc, getDocs, onSnapshot, setDoc, Timestamp, query, orderBy, updateDoc, deleteField } from 'firebase/firestore';
import { db, FOCAL_PATIENT_ID, useAuth } from '../firebase';

const normalizeAccessId = (accessId: string) => accessId.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');

const parseCsv = (text: string) => {
  const rows: string[][] = [];
  let row: string[] = [];
  let value = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    const next = text[i + 1];

    if (char === '"') {
      if (inQuotes && next === '"') {
        value += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      row.push(value);
      value = '';
    } else if ((char === '\n' || char === '\r') && !inQuotes) {
      if (char === '\r' && next === '\n') i += 1;
      row.push(value);
      if (row.some(cell => cell.trim() !== '')) rows.push(row);
      row = [];
      value = '';
    } else {
      value += char;
    }
  }

  row.push(value);
  if (row.some(cell => cell.trim() !== '')) rows.push(row);
  return rows;
};

const parseSmartBpDate = (value: string) => {
  const trimmed = value.trim();
  const match = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)$/i);
  if (!match) return null;

  const [, month, day, yearRaw, hourRaw, minute, second = '00', periodRaw] = match;
  const year = Number(yearRaw.length === 2 ? `20${yearRaw}` : yearRaw);
  let hour = Number(hourRaw);
  const period = periodRaw.toUpperCase();
  if (period === 'PM' && hour !== 12) hour += 12;
  if (period === 'AM' && hour === 12) hour = 0;

  return new Date(`${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}T${String(hour).padStart(2, '0')}:${minute}:${second}+05:00`);
};

const getPakistanDateInput = (date: Date) => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Karachi',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
}).format(date);

const getPakistanTimeInput = (date: Date) => new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Karachi',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
}).format(date);

const getPakistanDisplay = (date: Date) => ({
  recordedAt: new Intl.DateTimeFormat('en-PK', { timeZone: 'Asia/Karachi', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true }).format(date),
  recordedDate: new Intl.DateTimeFormat('en-PK', { timeZone: 'Asia/Karachi', year: 'numeric', month: 'long', day: 'numeric' }).format(date),
});

const toPakistanTimestamp = (dateInput: string, timeInput: string) => {
  const timeWithSeconds = timeInput.length === 5 ? `${timeInput}:00` : timeInput;
  return new Date(`${dateInput}T${timeWithSeconds}+05:00`);
};

const numberOrNull = (value: string | undefined) => {
  if (!value || !value.trim()) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

const getHeaderIndex = (headers: string[], possibleNames: string[]) => {
  const normalizedHeaders = headers.map(header => header.trim().toLowerCase());
  return possibleNames
    .map(name => normalizedHeaders.indexOf(name.toLowerCase()))
    .find(index => index >= 0) ?? -1;
};

export default function Admin() {
  const { accessProfile, userData } = useAuth();
  const [authorizedUsers, setAuthorizedUsers] = useState<any[]>([]);
  const [newAccessId, setNewAccessId] = useState('');
  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState<'admin' | 'user'>('user');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [currentWeightKg, setCurrentWeightKg] = useState('');
  const [importSummary, setImportSummary] = useState<{ imported: number; skipped: number; fileName: string } | null>(null);
  const [readings, setReadings] = useState<any[]>([]);
  const [showDeletedReadings, setShowDeletedReadings] = useState(false);
  const [editingReading, setEditingReading] = useState<any | null>(null);
  const [editForm, setEditForm] = useState({ date: '', time: '', systolic: '', diastolic: '', pulse: '', spO2: '', notes: '', measurementLocation: '', measurementSite: '' });

  const isAdmin = accessProfile?.role === 'admin';

  useEffect(() => {
    if (!isAdmin) return;
    const unsubscribe = onSnapshot(collection(db, 'authorizedUsers'), (snapshot) => {
      setAuthorizedUsers(snapshot.docs.map(userDoc => ({ id: userDoc.id, ...userDoc.data() })));
    });
    return () => unsubscribe();
  }, [isAdmin]);

  useEffect(() => {
    if (!isAdmin) return;
    const q = query(collection(db, 'patients', FOCAL_PATIENT_ID, 'vitals'), orderBy('timestamp', 'desc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setReadings(snapshot.docs.map(vitalDoc => ({ id: vitalDoc.id, ...vitalDoc.data() })));
    });
    return () => unsubscribe();
  }, [isAdmin]);

  useEffect(() => {
    if (userData?.currentWeightKg !== undefined) {
      setCurrentWeightKg(String(userData.currentWeightKg));
    }
  }, [userData?.currentWeightKg]);

  const importSmartBpCsv = async (file: File | null) => {
    if (!isAdmin || !file) return;
    setBusy(true);
    setStatus('Importing SmartBP CSV...');
    setImportSummary(null);

    try {
      const text = await file.text();
      const rows = parseCsv(text);
      const headers = rows[0] || [];
      const dataRows = rows.slice(1);

      const dateIndex = getHeaderIndex(headers, ['Date']);
      const systolicIndex = getHeaderIndex(headers, ['Systolic(mmHg)', 'Systolic']);
      const diastolicIndex = getHeaderIndex(headers, ['Diastolic(mmHg)', 'Diastolic']);
      const pulseIndex = getHeaderIndex(headers, ['Pulse(BPM)', 'Pulse']);
      const weightIndex = getHeaderIndex(headers, ['Weight(kgs)', 'Weight']);
      const notesIndex = getHeaderIndex(headers, ['Notes']);

      if (dateIndex < 0 || systolicIndex < 0 || diastolicIndex < 0) {
        setStatus('Import failed: CSV must include Date, Systolic(mmHg), and Diastolic(mmHg).');
        return;
      }

      let imported = 0;
      let skipped = 0;

      for (const row of dataRows) {
        const capturedDate = parseSmartBpDate(row[dateIndex] || '');
        const systolic = numberOrNull(row[systolicIndex]);
        const diastolic = numberOrNull(row[diastolicIndex]);

        if (!capturedDate || systolic === null || diastolic === null) {
          skipped += 1;
          continue;
        }

        const pulse = numberOrNull(row[pulseIndex]);
        const weight = numberOrNull(row[weightIndex]);
        const notes = notesIndex >= 0 ? (row[notesIndex] || '').trim() : '';
        const pulsePressure = systolic - diastolic;
        const map = Number((diastolic + (pulsePressure / 3)).toFixed(2));

        const readingData: any = {
          patientId: FOCAL_PATIENT_ID,
          enteredBy: accessProfile?.id || 'admin-import',
          timestamp: Timestamp.fromDate(capturedDate),
          recordedAt: new Intl.DateTimeFormat('en-PK', { timeZone: 'Asia/Karachi', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true }).format(capturedDate),
          recordedDate: new Intl.DateTimeFormat('en-PK', { timeZone: 'Asia/Karachi', year: 'numeric', month: 'long', day: 'numeric' }).format(capturedDate),
          recordedTimezone: 'Asia/Karachi GMT+5',
          systolic,
          diastolic,
          pulsePressure,
          map,
          source: 'smartbp-import'
        };

        if (pulse !== null) readingData.pulse = pulse;
        if (weight !== null) readingData.weight = weight;
        if (notes) readingData.notes = notes;

        await addDoc(collection(db, 'patients', FOCAL_PATIENT_ID, 'vitals'), readingData);
        imported += 1;
      }

      setStatus(`Imported ${imported} SmartBP reading(s). Skipped ${skipped} row(s). Non-essential fields were ignored.`);
      setImportSummary({ imported, skipped, fileName: file.name });
    } catch (error: any) {
      setStatus(error.message || 'Failed to import SmartBP CSV.');
    } finally {
      setBusy(false);
    }
  };

  const clearVitals = async () => {
    if (!isAdmin) return;
    const confirmed = window.confirm('Delete all vital readings? This cannot be undone.');
    if (!confirmed) return;

    setBusy(true);
    setStatus('Deleting vital readings...');
    try {
      const vitalsSnapshot = await getDocs(collection(db, 'patients', FOCAL_PATIENT_ID, 'vitals'));
      await Promise.all(vitalsSnapshot.docs.map(vitalDoc => deleteDoc(vitalDoc.ref)));
      setStatus(`Deleted ${vitalsSnapshot.size} vital reading(s).`);
    } catch (error: any) {
      setStatus(error.message || 'Failed to delete vital readings.');
    } finally {
      setBusy(false);
    }
  };

  const visibleReadings = readings.filter((reading) => showDeletedReadings ? Boolean(reading.deletedAt) : !reading.deletedAt).slice(0, 50);

  const startEditReading = (reading: any) => {
    const date = reading.timestamp?.toDate?.() || new Date();
    setEditingReading(reading);
    setEditForm({
      date: getPakistanDateInput(date),
      time: getPakistanTimeInput(date),
      systolic: reading.systolic !== undefined ? String(reading.systolic) : '',
      diastolic: reading.diastolic !== undefined ? String(reading.diastolic) : '',
      pulse: reading.pulse !== undefined ? String(reading.pulse) : '',
      spO2: reading.spO2 !== undefined ? String(reading.spO2) : '',
      notes: reading.notes || '',
      measurementLocation: reading.measurementLocation || '',
      measurementSite: reading.measurementSite || '',
    });
  };

  const saveEditedReading = async () => {
    if (!isAdmin || !editingReading) return;
    const systolic = numberOrNull(editForm.systolic);
    const diastolic = numberOrNull(editForm.diastolic);
    if (systolic === null || diastolic === null) {
      setStatus('Please enter both BP High and BP Low before saving an edited reading.');
      return;
    }

    setBusy(true);
    try {
      const capturedDate = toPakistanTimestamp(editForm.date, editForm.time);
      const display = getPakistanDisplay(capturedDate);
      const pulse = numberOrNull(editForm.pulse);
      const spO2 = numberOrNull(editForm.spO2);
      const pulsePressure = systolic - diastolic;
      const map = Number((diastolic + (pulsePressure / 3)).toFixed(2));

      await updateDoc(doc(db, 'patients', FOCAL_PATIENT_ID, 'vitals', editingReading.id), {
        timestamp: Timestamp.fromDate(capturedDate),
        recordedAt: display.recordedAt,
        recordedDate: display.recordedDate,
        recordedTimezone: 'Asia/Karachi GMT+5',
        systolic,
        diastolic,
        pulse: pulse === null ? deleteField() : pulse,
        spO2: spO2 === null ? deleteField() : spO2,
        notes: editForm.notes.trim() ? editForm.notes.trim() : deleteField(),
        measurementLocation: editForm.measurementLocation || deleteField(),
        measurementSite: editForm.measurementSite || deleteField(),
        pulsePressure,
        map,
        editedAt: Timestamp.now(),
        editedBy: accessProfile?.id || 'admin',
      });
      setStatus('Reading updated.');
      setEditingReading(null);
    } catch (error: any) {
      setStatus(error.message || 'Failed to update reading.');
    } finally {
      setBusy(false);
    }
  };

  const softDeleteReading = async (readingId: string) => {
    if (!isAdmin) return;
    const confirmed = window.confirm('Move this reading to deleted items? Admins can restore it later.');
    if (!confirmed) return;
    setBusy(true);
    try {
      const deleteAfter = new Date();
      deleteAfter.setDate(deleteAfter.getDate() + 30);
      await updateDoc(doc(db, 'patients', FOCAL_PATIENT_ID, 'vitals', readingId), {
        deletedAt: Timestamp.now(),
        deletedBy: accessProfile?.id || 'admin',
        deleteAfter: Timestamp.fromDate(deleteAfter),
      });
      setStatus('Reading deleted. It can be restored from Deleted readings.');
    } catch (error: any) {
      setStatus(error.message || 'Failed to delete reading.');
    } finally {
      setBusy(false);
    }
  };

  const restoreReading = async (readingId: string) => {
    if (!isAdmin) return;
    setBusy(true);
    try {
      await updateDoc(doc(db, 'patients', FOCAL_PATIENT_ID, 'vitals', readingId), {
        deletedAt: deleteField(),
        deletedBy: deleteField(),
        deleteAfter: deleteField(),
      });
      setStatus('Reading restored.');
    } catch (error: any) {
      setStatus(error.message || 'Failed to restore reading.');
    } finally {
      setBusy(false);
    }
  };

  const saveAccessUser = async () => {
    if (!isAdmin) return;
    const accessId = normalizeAccessId(newAccessId);
    if (!accessId || !newName.trim()) {
      setStatus('Please enter an access ID and display name.');
      return;
    }

    setBusy(true);
    try {
      await setDoc(doc(db, 'authorizedUsers', accessId), {
        id: accessId,
        name: newName.trim(),
        role: newRole,
        active: true,
        updatedAt: new Date(),
      }, { merge: true });
      setStatus(`Saved access ID ${accessId}.`);
      setNewAccessId('');
      setNewName('');
      setNewRole('user');
    } catch (error: any) {
      setStatus(error.message || 'Failed to save access user.');
    } finally {
      setBusy(false);
    }
  };

  const saveCurrentWeight = async () => {
    if (!isAdmin) return;
    const value = parseFloat(currentWeightKg);
    if (Number.isNaN(value) || value <= 0) {
      setStatus('Please enter a valid weight in kg.');
      return;
    }

    setBusy(true);
    try {
      await setDoc(doc(db, 'patients', FOCAL_PATIENT_ID), {
        currentWeightKg: value,
      }, { merge: true });
      setStatus(`Saved current weight as ${value} kg.`);
    } catch (error: any) {
      setStatus(error.message || 'Failed to save current weight.');
    } finally {
      setBusy(false);
    }
  };

  const deleteAccessUser = async (accessId: string) => {
    if (!isAdmin) return;
    const confirmed = window.confirm(`Permanently delete access ID ${accessId}? This cannot be undone.`);
    if (!confirmed) return;
    setBusy(true);
    try {
      await deleteDoc(doc(db, 'authorizedUsers', accessId));
      setStatus(`Deleted access ID ${accessId}.`);
    } catch (error: any) {
      setStatus(error.message || 'Failed to delete access user.');
    } finally {
      setBusy(false);
    }
  };

  const disableAccessUser = async (accessId: string) => {
    if (!isAdmin) return;
    const confirmed = window.confirm(`Disable access ID ${accessId}?`);
    if (!confirmed) return;
    setBusy(true);
    try {
      await setDoc(doc(db, 'authorizedUsers', accessId), {
        active: false,
        updatedAt: new Date(),
      }, { merge: true });
      setStatus(`Disabled ${accessId}.`);
    } catch (error: any) {
      setStatus(error.message || 'Failed to disable access user.');
    } finally {
      setBusy(false);
    }
  };

  if (!isAdmin) {
    return (
      <div className="max-w-4xl mx-auto px-8 py-6">
        <div className="bg-surface-container-lowest rounded-2xl p-10 shadow-sm">
          <h2 className="text-3xl font-bold mb-3">Admin Access Required</h2>
          <p className="text-on-surface-variant">This section is only available to administrative users.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-8 py-6 space-y-8">
      {editingReading && (
        <div className="fixed inset-0 bg-black/45 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
          <div className="bg-surface-container-lowest rounded-[2rem] p-6 max-w-2xl w-full shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto">
            <div>
              <h3 className="text-3xl font-extrabold text-on-surface mb-1">Edit Reading</h3>
              <p className="text-on-surface-variant">Admin-only changes update the saved reading time and details.</p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <input type="date" value={editForm.date} onChange={(e) => setEditForm({ ...editForm, date: e.target.value })} className="h-12 px-4 bg-surface-container-high rounded-xl outline-none" />
              <input type="time" step="1" value={editForm.time} onChange={(e) => setEditForm({ ...editForm, time: e.target.value })} className="h-12 px-4 bg-surface-container-high rounded-xl outline-none" />
              <input type="number" placeholder="BP High" value={editForm.systolic} onChange={(e) => setEditForm({ ...editForm, systolic: e.target.value })} className="h-12 px-4 bg-surface-container-high rounded-xl outline-none" />
              <input type="number" placeholder="BP Low" value={editForm.diastolic} onChange={(e) => setEditForm({ ...editForm, diastolic: e.target.value })} className="h-12 px-4 bg-surface-container-high rounded-xl outline-none" />
              <input type="number" placeholder="Pulse optional" value={editForm.pulse} onChange={(e) => setEditForm({ ...editForm, pulse: e.target.value })} className="h-12 px-4 bg-surface-container-high rounded-xl outline-none" />
              <input type="number" placeholder="SpO2 optional" value={editForm.spO2} onChange={(e) => setEditForm({ ...editForm, spO2: e.target.value })} className="h-12 px-4 bg-surface-container-high rounded-xl outline-none" />
              <select value={editForm.measurementLocation} onChange={(e) => setEditForm({ ...editForm, measurementLocation: e.target.value })} className="h-12 px-4 bg-surface-container-high rounded-xl outline-none">
                <option value="">Location not specified</option>
                <option value="Seated">Seated</option>
                <option value="Standing">Standing</option>
                <option value="Lying">Lying</option>
              </select>
              <select value={editForm.measurementSite} onChange={(e) => setEditForm({ ...editForm, measurementSite: e.target.value })} className="h-12 px-4 bg-surface-container-high rounded-xl outline-none">
                <option value="">Site not specified</option>
                <option value="Left Arm">Left Arm</option>
                <option value="Right Arm">Right Arm</option>
              </select>
            </div>
            <textarea value={editForm.notes} onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })} placeholder="Notes optional" className="w-full h-28 p-4 bg-surface-container-high rounded-xl outline-none resize-none" />
            <div className="flex flex-col sm:flex-row gap-3 justify-end">
              <button onClick={() => setEditingReading(null)} disabled={busy} className="px-6 py-3 bg-surface-container-high rounded-full font-bold disabled:opacity-50">Cancel</button>
              <button onClick={saveEditedReading} disabled={busy} className="px-6 py-3 bg-primary text-on-primary rounded-full font-bold disabled:opacity-50">Save Changes</button>
            </div>
          </div>
        </div>
      )}

      {importSummary && (
        <div className="fixed inset-0 bg-black/45 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
          <div className="bg-surface-container-lowest rounded-[2rem] p-8 max-w-md w-full shadow-2xl text-center space-y-5">
            <div className="w-20 h-20 mx-auto rounded-full bg-green-100 text-green-700 flex items-center justify-center">
              <CheckCircle2 size={44} />
            </div>
            <div>
              <h3 className="text-3xl font-extrabold text-on-surface mb-2">Import Complete</h3>
              <p className="text-on-surface-variant">{importSummary.fileName}</p>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="bg-surface-container-low rounded-2xl p-4">
                <p className="text-4xl font-extrabold text-primary">{importSummary.imported}</p>
                <p className="text-sm font-bold text-on-surface-variant">Imported</p>
              </div>
              <div className="bg-surface-container-low rounded-2xl p-4">
                <p className="text-4xl font-extrabold text-on-surface">{importSummary.skipped}</p>
                <p className="text-sm font-bold text-on-surface-variant">Skipped</p>
              </div>
            </div>
            <p className="text-sm text-on-surface-variant">Non-essential fields were ignored. You can review imported readings in Vital History.</p>
            <button
              onClick={() => setImportSummary(null)}
              className="w-full py-4 bg-primary text-on-primary rounded-full font-bold text-lg hover:opacity-90"
            >
              Done
            </button>
          </div>
        </div>
      )}

      <section>
        <h2 className="text-5xl font-extrabold tracking-tight text-on-surface mb-2">Admin</h2>
        <p className="text-on-surface-variant text-lg">Manage test data and family access IDs.</p>
      </section>

      {status && (
        <div className="bg-primary/10 text-primary p-4 rounded-xl flex items-center gap-3">
          <CheckCircle2 size={22} />
          <span className="font-semibold">{status}</span>
        </div>
      )}

      <section className="bg-surface-container-lowest rounded-2xl p-8 shadow-sm space-y-4">
        <div className="flex items-center gap-3">
          <Users className="text-primary" size={28} />
          <div>
            <h3 className="text-2xl font-bold">Patient Baseline</h3>
            <p className="text-on-surface-variant">Set values that do not need to be re-entered with every blood pressure reading.</p>
          </div>
        </div>
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            className="h-14 px-5 bg-surface-container-high rounded-xl outline-none sm:w-64"
            placeholder="Current weight kg"
            type="number"
            step="0.1"
            value={currentWeightKg}
            onChange={(event) => setCurrentWeightKg(event.target.value)}
          />
          <button onClick={saveCurrentWeight} disabled={busy} className="px-8 py-4 bg-primary text-on-primary rounded-full font-bold disabled:opacity-50 disabled:cursor-not-allowed">
            Save Weight
          </button>
        </div>
      </section>

      <section className="bg-surface-container-lowest rounded-2xl p-8 shadow-sm space-y-4">
        <div className="flex items-center gap-3">
          <ShieldPlus className="text-primary" size={28} />
          <div>
            <h3 className="text-2xl font-bold">Import SmartBP CSV</h3>
            <p className="text-on-surface-variant">Imports Date, Systolic, Diastolic, and useful optional fields like Pulse, Weight, and Notes. Ignores non-essential fields.</p>
          </div>
        </div>
        <input
          type="file"
          accept=".csv,text/csv"
          disabled={busy}
          onChange={(event) => importSmartBpCsv(event.target.files?.[0] || null)}
          className="block w-full text-on-surface-variant file:mr-4 file:px-6 file:py-3 file:rounded-full file:border-0 file:bg-primary file:text-on-primary file:font-bold hover:file:opacity-90 disabled:opacity-50"
        />
      </section>

      <section className="bg-surface-container-lowest rounded-2xl p-8 shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-3">
            <Edit3 className="text-primary" size={28} />
            <div>
              <h3 className="text-2xl font-bold">Manage Readings</h3>
              <p className="text-on-surface-variant">Edit readings or soft-delete them. Deleted readings can be restored for 30 days before automatic cleanup.</p>
            </div>
          </div>
          <button
            onClick={() => setShowDeletedReadings(!showDeletedReadings)}
            className="px-5 py-3 bg-surface-container-high rounded-full font-bold text-sm"
          >
            {showDeletedReadings ? 'Show Active' : 'Show Deleted'}
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left min-w-[760px]">
            <thead className="text-outline uppercase text-xs tracking-widest">
              <tr>
                <th className="py-3">Date / Time</th>
                <th className="py-3">BP</th>
                <th className="py-3">Pulse</th>
                <th className="py-3">SpO2</th>
                <th className="py-3">Notes</th>
                <th className="py-3">Action</th>
              </tr>
            </thead>
            <tbody>
              {visibleReadings.length === 0 ? (
                <tr><td colSpan={6} className="py-8 text-center text-on-surface-variant">No {showDeletedReadings ? 'deleted' : 'active'} readings found.</td></tr>
              ) : visibleReadings.map((reading) => {
                const date = reading.timestamp?.toDate?.();
                return (
                  <tr key={reading.id} className="border-t border-surface-container-high">
                    <td className="py-4 pr-4">
                      <p className="font-semibold">{reading.recordedDate || date?.toLocaleDateString()}</p>
                      <p className="text-sm text-on-surface-variant">{reading.recordedAt ? `${reading.recordedAt} PKT` : date?.toLocaleTimeString()}</p>
                      {reading.deletedAt && <p className="text-xs font-bold text-orange-700 mt-1">Restorable until {reading.deleteAfter?.toDate?.().toLocaleDateString?.() || '30 days after delete'}</p>}
                    </td>
                    <td className="py-4 pr-4 font-bold">{reading.systolic || '--'}/{reading.diastolic || '--'}</td>
                    <td className="py-4 pr-4">{reading.pulse || '-'}</td>
                    <td className="py-4 pr-4">{reading.spO2 ? `${reading.spO2}%` : '-'}</td>
                    <td className="py-4 pr-4 max-w-[220px] truncate">{reading.notes || '-'}</td>
                    <td className="py-4">
                      {showDeletedReadings ? (
                        <button onClick={() => restoreReading(reading.id)} disabled={busy} className="text-primary font-bold flex items-center gap-1 disabled:opacity-50"><RotateCcw size={16} /> Restore</button>
                      ) : (
                        <div className="flex flex-wrap gap-3">
                          <button onClick={() => startEditReading(reading)} disabled={busy} className="text-primary font-bold disabled:opacity-50">Edit</button>
                          <button onClick={() => softDeleteReading(reading.id)} disabled={busy} className="text-error font-bold disabled:opacity-50">Delete</button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="bg-surface-container-lowest rounded-2xl p-8 shadow-sm space-y-4">
        <div className="flex items-center gap-3">
          <Trash2 className="text-error" size={28} />
          <div>
            <h3 className="text-2xl font-bold">Clear Vital Readings</h3>
            <p className="text-on-surface-variant">Use this between test deployments so test readings do not affect future results.</p>
          </div>
        </div>
        <button
          onClick={clearVitals}
          disabled={busy}
          className="px-8 py-4 bg-error text-white rounded-full font-bold disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Delete All Vital Readings
        </button>
      </section>

      <section className="bg-surface-container-lowest rounded-2xl p-8 shadow-sm space-y-6">
        <div className="flex items-center gap-3">
          <ShieldPlus className="text-primary" size={28} />
          <div>
            <h3 className="text-2xl font-bold">Add or Update Access ID</h3>
            <p className="text-on-surface-variant">Create family user or admin access without editing code.</p>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <input className="h-14 px-5 bg-surface-container-high rounded-xl outline-none" placeholder="Access ID" value={newAccessId} onChange={(e) => setNewAccessId(e.target.value)} />
          <input className="h-14 px-5 bg-surface-container-high rounded-xl outline-none" placeholder="Display name" value={newName} onChange={(e) => setNewName(e.target.value)} />
          <select className="h-14 px-5 bg-surface-container-high rounded-xl outline-none" value={newRole} onChange={(e) => setNewRole(e.target.value as 'admin' | 'user')}>
            <option value="user">User</option>
            <option value="admin">Admin</option>
          </select>
        </div>
        <button onClick={saveAccessUser} disabled={busy} className="px-8 py-4 bg-primary text-on-primary rounded-full font-bold disabled:opacity-50 disabled:cursor-not-allowed">
          Save Access ID
        </button>
      </section>

      <section className="bg-surface-container-lowest rounded-2xl p-8 shadow-sm space-y-4">
        <div className="flex items-center gap-3">
          <Users className="text-secondary" size={28} />
          <h3 className="text-2xl font-bold">Current Access IDs</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left min-w-[600px]">
            <thead className="text-outline uppercase text-xs tracking-widest">
              <tr>
                <th className="py-3">Access ID</th>
                <th className="py-3">Name</th>
                <th className="py-3">Role</th>
                <th className="py-3">Status</th>
                <th className="py-3">Action</th>
              </tr>
            </thead>
            <tbody>
              {authorizedUsers.map((item) => (
                <tr key={item.id} className="border-t border-surface-container-high">
                  <td className="py-4 font-semibold">{item.id}</td>
                  <td className="py-4">{item.name}</td>
                  <td className="py-4 capitalize">{item.role}</td>
                  <td className="py-4">{item.active === false ? 'Disabled' : 'Active'}</td>
                  <td className="py-4">
                    <div className="flex flex-wrap gap-3">
                      <button onClick={() => disableAccessUser(item.id)} disabled={busy || item.active === false} className="text-orange-700 font-bold disabled:opacity-40">Disable</button>
                      <button onClick={() => deleteAccessUser(item.id)} disabled={busy} className="text-error font-bold disabled:opacity-40">Delete</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
