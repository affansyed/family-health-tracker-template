import { Heart, Thermometer, Calendar, ChevronDown, Download, MoreVertical, ChevronLeft, ChevronRight, LineChart, FileText, Activity, Weight, Wind, AlertCircle, CheckCircle2, AlertTriangle } from 'lucide-react';
import { useState, useEffect } from 'react';
import { db, useAuth, handleFirestoreError, OperationType, getActivePatientId } from '../firebase';
import { APP_CONFIG } from '../config/appConfig';
import { collection, doc, query, orderBy, onSnapshot, updateDoc, Timestamp } from 'firebase/firestore';
import { getBloodPressureStatus, getHeartRateStatus, getSpO2Status } from '../utils/healthGuidelines';

const getPakistanDateInput = (date: Date) => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Karachi',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
}).format(date);

const getDateDaysAgo = (days: number) => {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return date;
};

export default function VitalHistory({ searchQuery }: { searchQuery: string }) {
  const { user, userData, accessProfile } = useAuth();
  const [readings, setReadings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<string>('all');
  const [listStartDate, setListStartDate] = useState(getPakistanDateInput(getDateDaysAgo(7)));
  const [listEndDate, setListEndDate] = useState(getPakistanDateInput(new Date()));
  const [exportStartDate, setExportStartDate] = useState('');
  const [exportEndDate, setExportEndDate] = useState('');

  useEffect(() => {
    if (!user) return;

    const patientId = getActivePatientId(accessProfile, user);

    const q = query(
      collection(db, 'patients', patientId, 'vitals'),
      orderBy('timestamp', 'desc')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })).filter((reading: any) => !reading.deletedAt);
      setReadings(data);
      setLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `patients/${patientId}/vitals`);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [user, user?.uid, accessProfile?.role]);

  const getVitalDisplays = (reading: any) => {
    const age = userData?.age;
    const displays: any[] = [];

    if (reading.systolic || reading.diastolic) {
      const hasCompleteBp = reading.systolic && reading.diastolic;
      const statusObj = hasCompleteBp && age !== undefined ? getBloodPressureStatus(reading.systolic, reading.diastolic, age) : null;
      displays.push({
        type: 'Blood Pressure',
        icon: <Heart size={20} />,
        value: `${reading.systolic || '--'}/${reading.diastolic || '--'}`,
        unit: 'mmHg',
        bg: 'bg-primary-fixed text-primary',
        filterKey: 'blood_pressure',
        status: statusObj?.status,
        statusMessage: statusObj?.message
      });
    }

    if (reading.pulse) {
      const statusObj = age !== undefined ? getHeartRateStatus(reading.pulse, age) : null;
      displays.push({
        type: 'Heart Rate',
        icon: <Activity size={20} />,
        value: reading.pulse,
        unit: 'BPM',
        bg: 'bg-secondary-fixed text-secondary',
        filterKey: 'heart_rate',
        status: statusObj?.status,
        statusMessage: statusObj?.message
      });
    }

    if (reading.spO2) {
      const statusObj = getSpO2Status(reading.spO2);
      displays.push({
        type: 'Oxygen Saturation',
        icon: <Wind size={20} />,
        value: reading.spO2,
        unit: '%',
        bg: 'bg-tertiary-fixed text-tertiary',
        filterKey: 'spo2',
        status: statusObj?.status,
        statusMessage: statusObj?.message
      });
    }

    if (reading.weight) {
      displays.push({
        type: 'Weight',
        icon: <Weight size={20} />,
        value: reading.weight,
        unit: 'kg',
        bg: 'bg-surface-container-high text-on-surface',
        filterKey: 'weight',
        status: null,
        statusMessage: null
      });
    }

    return displays;
  };

  const listStart = new Date(`${listStartDate}T00:00:00+05:00`);
  const listEnd = new Date(`${listEndDate}T23:59:59+05:00`);
  const normalizedSearch = searchQuery.trim().toLowerCase();
  const matchesSearch = (reading: any) => {
    if (!normalizedSearch) return true;
    return [
      reading.notes,
      reading.measurementLocation,
      reading.measurementSite,
      reading.source,
      reading.recordedDate,
      reading.recordedAt,
      reading.systolic && reading.diastolic ? `${reading.systolic}/${reading.diastolic}` : '',
      reading.pulse ? String(reading.pulse) : '',
      reading.spO2 ? String(reading.spO2) : '',
    ].filter(Boolean).join(' ').toLowerCase().includes(normalizedSearch);
  };

  const dateFilteredReadings = readings.filter((reading) => {
    const date = reading.timestamp?.toDate?.();
    if (!date) return false;
    return date >= listStart && date <= listEnd && matchesSearch(reading);
  });

  const filteredReadings = dateFilteredReadings.flatMap(reading =>
    getVitalDisplays(reading)
      .filter(display => filter === 'all' || display.filterKey === filter)
      .map((display, index) => ({ reading, display, rowId: `${reading.id}-${display.filterKey}-${index}` }))
  );

  const isAdmin = accessProfile?.role === 'admin';

  const formatSmartBpDate = (date: Date) => {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Karachi',
      year: '2-digit',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    }).formatToParts(date);
    const get = (type: string) => parts.find(part => part.type === type)?.value || '';
    return `${get('month')}/${get('day')}/${get('year')} ${get('hour')}:${get('minute')}:${get('second')} ${get('dayPeriod')}`;
  };

  const csvEscape = (value: any) => {
    if (value === undefined || value === null) return '';
    const text = String(value);
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };

  const exportReadingsCsv = () => {
    const start = exportStartDate ? new Date(`${exportStartDate}T00:00:00+05:00`) : null;
    const end = exportEndDate ? new Date(`${exportEndDate}T23:59:59+05:00`) : null;
    const selected = readings.filter((reading) => {
      const date = reading.timestamp?.toDate?.();
      if (!date) return false;
      if (start && date < start) return false;
      if (end && date > end) return false;
      return true;
    });

    const headers = ['Date', 'Systolic(mmHg)', 'Diastolic(mmHg)', 'Pulse(BPM)', 'Weight(kgs)', 'Pulse pressure(mmHg)', 'MAP( mmHg)', 'Notes', 'Tags', 'csRecordId', 'source', 'SpO2(%)'];
    const rows = selected.map((reading) => {
      const date = reading.timestamp?.toDate?.();
      const pulsePressure = reading.pulsePressure ?? (reading.systolic && reading.diastolic ? reading.systolic - reading.diastolic : '');
      const map = reading.map ?? (reading.systolic && reading.diastolic ? Number((reading.diastolic + ((reading.systolic - reading.diastolic) / 3)).toFixed(2)) : '');
      return [
        date ? formatSmartBpDate(date) : '',
        reading.systolic ?? '',
        reading.diastolic ?? '',
        reading.pulse ?? '',
        reading.weight ?? '',
        pulsePressure,
        map,
        reading.notes ?? '',
        reading.tags ?? '',
        reading.csRecordId ?? '',
        reading.source ?? '',
        reading.spO2 ?? '',
      ];
    });

    const csv = [headers, ...rows].map(row => row.map(csvEscape).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${APP_CONFIG.focalPerson.id}-vitals-${exportStartDate || 'all'}-to-${exportEndDate || 'all'}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const deleteReading = async (readingId: string) => {
    if (!user) return;
    const confirmed = window.confirm('Delete this saved reading? It will disappear now, but an admin can restore it for 30 days.');
    if (!confirmed) return;
    try {
      const patientId = getActivePatientId(accessProfile, user);
      const deleteAfter = new Date();
      deleteAfter.setDate(deleteAfter.getDate() + 30);
      await updateDoc(doc(db, 'patients', patientId, 'vitals', readingId), {
        deletedAt: Timestamp.now(),
        deletedBy: accessProfile?.id || user.uid,
        deleteAfter: Timestamp.fromDate(deleteAfter),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `patients/${getActivePatientId(accessProfile, user)}/vitals/${readingId}`);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-8 py-6">
      <div className="mb-8 pl-4">
        <h2 className="text-4xl sm:text-[3.5rem] font-bold leading-tight text-on-surface tracking-tight">Vital History</h2>
        <p className="text-on-surface-variant text-lg max-w-xl mt-2">A table-first view of readings. It defaults to the past week, with filters and note search available.</p>
      </div>

      <div className="bg-surface-container-low rounded-[2rem] p-5 mb-6 flex flex-col sm:flex-row sm:items-end gap-3">
        <div>
          <label className="block text-xs font-bold text-on-surface-variant mb-1 ml-2">Show From</label>
          <input
            type="date"
            value={listStartDate}
            onChange={(event) => setListStartDate(event.target.value)}
            className="h-11 px-4 bg-surface-container-high border-none rounded-full outline-none text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-on-surface-variant mb-1 ml-2">Show To</label>
          <input
            type="date"
            value={listEndDate}
            onChange={(event) => setListEndDate(event.target.value)}
            className="h-11 px-4 bg-surface-container-high border-none rounded-full outline-none text-sm"
          />
        </div>
        <p className="text-sm text-on-surface-variant sm:pb-3">Showing {filteredReadings.length} row(s){normalizedSearch ? ` matching “${searchQuery}”` : ''} from the selected range.</p>
      </div>

      <div className="bg-surface-container-low rounded-[2rem] p-6 mb-10 flex flex-wrap items-center justify-between gap-6">
        <div className="flex flex-wrap gap-2">
          <button 
            onClick={() => setFilter('all')}
            className={`px-6 py-2.5 rounded-full font-medium flex items-center gap-2 transition-all ${filter === 'all' ? 'bg-secondary-fixed text-on-secondary-fixed' : 'bg-surface-container-high text-on-surface-variant hover:bg-surface-container-highest'}`}
          >
            All Vitals
          </button>
          <button 
            onClick={() => setFilter('blood_pressure')}
            className={`px-6 py-2.5 rounded-full font-medium flex items-center gap-2 transition-all ${filter === 'blood_pressure' ? 'bg-primary-fixed text-on-primary-fixed' : 'bg-surface-container-high text-on-surface-variant hover:bg-surface-container-highest'}`}
          >
            Blood Pressure
          </button>
          <button 
            onClick={() => setFilter('heart_rate')}
            className={`px-6 py-2.5 rounded-full font-medium flex items-center gap-2 transition-all ${filter === 'heart_rate' ? 'bg-secondary-fixed text-on-secondary-fixed' : 'bg-surface-container-high text-on-surface-variant hover:bg-surface-container-highest'}`}
          >
            Heart Rate
          </button>
          <button 
            onClick={() => setFilter('spo2')}
            className={`px-6 py-2.5 rounded-full font-medium flex items-center gap-2 transition-all ${filter === 'spo2' ? 'bg-tertiary-fixed text-on-tertiary-fixed' : 'bg-surface-container-high text-on-surface-variant hover:bg-surface-container-highest'}`}
          >
            SpO2
          </button>
          <button 
            onClick={() => setFilter('weight')}
            className={`px-6 py-2.5 rounded-full font-medium flex items-center gap-2 transition-all ${filter === 'weight' ? 'bg-surface-container-highest text-on-surface' : 'bg-surface-container-high text-on-surface-variant hover:bg-surface-container-highest'}`}
          >
            Weight
          </button>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-xs font-bold text-on-surface-variant mb-1 ml-2">Export From</label>
            <input
              type="date"
              value={exportStartDate}
              onChange={(event) => setExportStartDate(event.target.value)}
              className="h-11 px-4 bg-surface-container-high border-none rounded-full outline-none text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-on-surface-variant mb-1 ml-2">Export To</label>
            <input
              type="date"
              value={exportEndDate}
              onChange={(event) => setExportEndDate(event.target.value)}
              className="h-11 px-4 bg-surface-container-high border-none rounded-full outline-none text-sm"
            />
          </div>
          <button
            onClick={exportReadingsCsv}
            className="h-11 px-5 bg-primary text-on-primary rounded-full font-bold flex items-center gap-2 hover:opacity-90"
          >
            <Download size={18} />
            Export CSV
          </button>
        </div>
      </div>

      <div className="bg-surface-container-lowest rounded-[2.5rem] p-8 shadow-[0_40px_60px_-15px_rgba(24,28,30,0.06)] overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[800px]">
          <thead>
            <tr className="text-outline uppercase text-[0.65rem] tracking-[0.15em] font-bold">
              <th className="pb-8 px-4">Timestamp</th>
              <th className="pb-8 px-4">Vital Type</th>
              <th className="pb-8 px-4">Result</th>
              <th className="pb-8 px-4">Clinical Notes</th>
              <th className="pb-8 px-4">Action</th>
            </tr>
          </thead>
          <tbody className="text-on-surface">
            {filteredReadings.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-12 text-center text-on-surface-variant">
                  {loading ? 'Loading history...' : 'No readings found.'}
                </td>
              </tr>
            ) : (
              filteredReadings.map(({ reading, display, rowId }) => {
                const date = reading.timestamp?.toDate();
                
                return (
                  <tr key={rowId} className="group hover:bg-surface-container-low transition-colors rounded-2xl">
                    <td className="py-6 px-4 first:rounded-l-2xl">
                      <p className="font-semibold">{reading.recordedDate || date?.toLocaleDateString()}</p>
                      <p className="text-sm text-on-surface-variant">{reading.recordedAt ? `${reading.recordedAt} PKT` : date?.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</p>
                    </td>
                    <td className="py-6 px-4">
                      <div className="flex items-center gap-3">
                        <div className={`w-10 h-10 rounded-full flex items-center justify-center ${display.bg}`}>
                          {display.icon}
                        </div>
                        <span className="font-medium">{display.type}</span>
                      </div>
                    </td>
                    <td className="py-6 px-4">
                      <div className="flex flex-col items-start gap-1">
                        <div>
                          <span className="text-xl font-bold tracking-tight">{display.value}</span>
                          <span className="text-xs text-on-surface-variant ml-1 font-medium">{display.unit}</span>
                        </div>
                        {display.status && (
                          <div className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider
                            ${display.status === 'normal' ? 'text-green-700 bg-green-100' : 
                              display.status === 'warning' ? 'text-orange-700 bg-orange-100' : 
                              'text-red-700 bg-red-100'}`}
                          >
                            {display.status === 'normal' ? <CheckCircle2 size={10} /> : 
                             display.status === 'warning' ? <AlertTriangle size={10} /> : <AlertCircle size={10} />}
                            {display.statusMessage}
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="py-6 px-4 max-w-xs">
                      <p className="text-sm text-on-surface-variant truncate">{reading.notes || '-'}</p>
                    </td>
                    <td className="py-6 px-4 last:rounded-r-2xl">
                      <button
                        onClick={() => deleteReading(reading.id)}
                        className={`px-4 py-2 rounded-full text-xs font-bold hover:opacity-90 ${isAdmin ? 'bg-error text-white' : 'bg-surface-container-high text-on-surface-variant'}`}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
