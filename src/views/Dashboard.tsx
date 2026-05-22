import { Activity, Plus, AlertCircle, CheckCircle2, AlertTriangle } from 'lucide-react';
import { ViewState } from '../App';
import { VITALS } from '../config/vitals';
import { useState, useEffect } from 'react';
import { db, useAuth, handleFirestoreError, OperationType, getActivePatientId } from '../firebase';
import { APP_CONFIG } from '../config/appConfig';
import { collection, query, orderBy, limit, onSnapshot } from 'firebase/firestore';
import { getBloodPressureStatus, getHeartRateStatus, getSpO2Status } from '../utils/healthGuidelines';
import VitalsLineChart from '../components/VitalsLineChart';

const getPakistanDateInput = (date: Date) => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Karachi',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
}).format(date);

const formatPointLabels = (date: Date) => ({
  short: new Intl.DateTimeFormat('en-PK', { timeZone: 'Asia/Karachi', month: 'short', day: 'numeric' }).format(date) + '\n' +
    new Intl.DateTimeFormat('en-PK', { timeZone: 'Asia/Karachi', hour: '2-digit', minute: '2-digit', hour12: true }).format(date),
  detail: new Intl.DateTimeFormat('en-PK', { timeZone: 'Asia/Karachi', month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true }).format(date),
});

const formatTableDate = (date: Date) => ({
  day: new Intl.DateTimeFormat('en-PK', { timeZone: 'Asia/Karachi', month: 'short', day: 'numeric' }).format(date),
  time: new Intl.DateTimeFormat('en-PK', { timeZone: 'Asia/Karachi', hour: '2-digit', minute: '2-digit', hour12: true }).format(date),
});

const formatLatestDate = (date: Date) =>
  new Intl.DateTimeFormat('en-PK', {
    timeZone: 'Asia/Karachi',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date);

const getDateDaysAgo = (days: number) => {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return date;
};

export default function Dashboard({ onViewChange, searchQuery }: { onViewChange: (view: ViewState) => void; searchQuery: string }) {
  const { user, userData, accessProfile } = useAuth();
  const [latestVitals, setLatestVitals] = useState<any>({});
  const [recentReadings, setRecentReadings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [trendStartDate, setTrendStartDate] = useState(getPakistanDateInput(getDateDaysAgo(7)));
  const [trendEndDate, setTrendEndDate] = useState(getPakistanDateInput(new Date()));

  useEffect(() => {
    if (!user) return;

    const patientId = getActivePatientId(accessProfile, user);

    const q = query(
      collection(db, 'patients', patientId, 'vitals'),
      orderBy('timestamp', 'desc'),
      limit(500)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const readings = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })).filter((reading: any) => !reading.deletedAt);
      const vitals: any = {};
      
      readings.forEach((data: any) => {
        const readingDate = data.timestamp?.toDate?.();
        if ((data.systolic || data.diastolic) && !vitals.blood_pressure) {
          vitals.blood_pressure = {
            value: `${data.systolic || '--'}/${data.diastolic || '--'}`,
            systolic: data.systolic,
            diastolic: data.diastolic,
            date: readingDate
          };
        }
        if (data.pulse && !vitals.heart_rate) {
          vitals.heart_rate = { value: data.pulse, date: readingDate };
        }
        if (data.spO2 && !vitals.spo2) {
          vitals.spo2 = { value: data.spO2, date: readingDate };
        }
        if (data.weight && !vitals.weight) {
          vitals.weight = { value: data.weight, date: readingDate };
        }
      });
      
      if (!vitals.weight && userData?.currentWeightKg) {
        vitals.weight = { value: userData.currentWeightKg };
      }
      setLatestVitals(vitals);
      setRecentReadings(readings);
      setLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `patients/${patientId}/vitals`);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [user, user?.uid, userData?.currentWeightKg, accessProfile?.role]);

  const getStatusDisplay = (vitalId: string, data: any) => {
    if (!data || userData?.age === undefined) return null;
    
    let statusObj = null;
    if (vitalId === 'blood_pressure' && data.systolic && data.diastolic) {
      statusObj = getBloodPressureStatus(data.systolic, data.diastolic, userData.age);
    } else if (vitalId === 'heart_rate' && data.value) {
      statusObj = getHeartRateStatus(data.value, userData.age);
    } else if (vitalId === 'spo2' && data.value) {
      statusObj = getSpO2Status(data.value);
    }

    if (!statusObj) return null;

    const statusColors = {
      normal: 'text-green-600 bg-green-100',
      warning: 'text-orange-600 bg-orange-100',
      critical: 'text-red-600 bg-red-100'
    };

    const StatusIcon = statusObj.status === 'normal' ? CheckCircle2 : 
                       statusObj.status === 'warning' ? AlertTriangle : AlertCircle;

    return (
      <div className={`hidden sm:flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${statusColors[statusObj.status]}`}>
        <StatusIcon size={14} />
        <span>{statusObj.message}</span>
      </div>
    );
  };

  const lastWeekStart = getDateDaysAgo(7);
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

  const lastWeekReadings = recentReadings
    .filter((reading: any) => {
      const date = reading.timestamp?.toDate?.();
      return date && date >= lastWeekStart && matchesSearch(reading);
    })
    .sort((a: any, b: any) => b.timestamp?.toDate?.().getTime() - a.timestamp?.toDate?.().getTime())
    .slice(0, 12);

  const rangeStart = new Date(`${trendStartDate}T00:00:00+05:00`);
  const rangeEnd = new Date(`${trendEndDate}T23:59:59+05:00`);
  const rangeReadings = recentReadings
    .filter((reading: any) => {
      const date = reading.timestamp?.toDate?.();
      return date && date >= rangeStart && date <= rangeEnd;
    })
    .sort((a: any, b: any) => a.timestamp?.toDate?.().getTime() - b.timestamp?.toDate?.().getTime());

  const bpReadings = rangeReadings.filter((reading: any) => reading.systolic || reading.diastolic);
  const bpTrend = {
    high: bpReadings.filter((reading: any) => reading.systolic).map((reading: any) => {
      const date = reading.timestamp.toDate();
      const labels = formatPointLabels(date);
      return { value: Number(reading.systolic), label: labels.short, detailLabel: labels.detail };
    }),
    low: bpReadings.filter((reading: any) => reading.diastolic).map((reading: any) => {
      const date = reading.timestamp.toDate();
      const labels = formatPointLabels(date);
      return { value: Number(reading.diastolic), label: labels.short, detailLabel: labels.detail };
    }),
  };

  const pulseTrend = rangeReadings
    .filter((reading: any) => reading.pulse)
    .map((reading: any) => {
      const date = reading.timestamp.toDate();
      const labels = formatPointLabels(date);
      return { value: Number(reading.pulse), label: labels.short, detailLabel: labels.detail };
    });

  const spo2Trend = rangeReadings
    .filter((reading: any) => reading.spO2)
    .map((reading: any) => {
      const date = reading.timestamp.toDate();
      const labels = formatPointLabels(date);
      return { value: Number(reading.spO2), label: labels.short, detailLabel: labels.detail };
    });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-8 py-6 space-y-8 sm:space-y-10">
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div>
            <h1 className="text-3xl sm:text-5xl font-extrabold text-on-surface leading-tight tracking-tight">Good morning, {userData?.displayName || APP_CONFIG.focalPerson.displayName}.</h1>
            <p className="text-base sm:text-xl text-on-surface-variant max-w-2xl">{accessProfile?.role === 'guest' ? 'Guest mode: readings are temporary and disappear when you log out.' : 'Your latest logged readings are shown below.'}</p>
          </div>
          <button
            onClick={() => onViewChange('add')}
            className="sm:hidden w-full py-4 bg-primary text-on-primary rounded-2xl font-bold text-lg flex items-center justify-center gap-3 shadow-lg"
          >
            <Plus size={24} />
            Add New Reading
          </button>
        </div>
      </section>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6">
        {VITALS.map((vital) => {
          const Icon = vital.icon;
          const vitalData = latestVitals[vital.id];
          const value = vitalData ? vitalData.value : '--';
          const statusDisplay = getStatusDisplay(vital.id, vitalData);
          
          return (
            <div key={vital.id} className="bg-surface-container-lowest rounded-2xl p-4 sm:p-6 shadow-[0_24px_35px_-15px_rgba(24,28,30,0.08)] transition-all duration-300">
              <div className="flex justify-between items-start mb-3 sm:mb-5">
                <div className={`p-2 sm:p-3 rounded-full ${vital.bgClass}`}>
                  <Icon className={vital.colorClass} size={24} />
                </div>
                {statusDisplay}
              </div>
              <div className="space-y-1">
                <span className="text-on-surface-variant font-medium text-sm sm:text-base">{vital.name}</span>
                <div className="flex items-baseline gap-1 sm:gap-2">
                  <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tighter">{value}</h2>
                  <span className="text-on-surface-variant text-sm sm:text-lg">{vital.unit}</span>
                </div>
                <p className="text-xs sm:text-sm text-on-surface-variant pt-1">
                  {value !== '--'
                    ? `Latest reading${vitalData?.date ? ` · ${formatLatestDate(vitalData.date)}` : ''}`
                    : 'No data yet'}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      <section className="bg-surface-container-lowest rounded-2xl p-4 sm:p-6 shadow-[0_24px_35px_-15px_rgba(24,28,30,0.08)]">
        <div className="flex items-center justify-between gap-4 mb-4">
          <div>
            <h3 className="text-xl sm:text-2xl font-bold">Last Week Readings</h3>
            <p className="text-sm text-on-surface-variant">{normalizedSearch ? `Matching “${searchQuery}” in the past 7 days` : 'Most recent records from the past 7 days'}</p>
          </div>
          <button onClick={() => onViewChange('history')} className="text-primary font-bold text-sm whitespace-nowrap">View all</button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left min-w-[620px]">
            <thead>
              <tr className="text-outline uppercase text-[0.65rem] tracking-[0.15em] font-bold">
                <th className="py-3 px-3">Date</th>
                <th className="py-3 px-3">Time</th>
                <th className="py-3 px-3">BP High/Low</th>
                <th className="py-3 px-3">Pulse</th>
                <th className="py-3 px-3">SpO2</th>
                <th className="py-3 px-3">Notes</th>
              </tr>
            </thead>
            <tbody>
              {lastWeekReadings.length === 0 ? (
                <tr><td colSpan={6} className="py-8 text-center text-on-surface-variant">{loading ? 'Loading readings...' : normalizedSearch ? 'No matching readings in the past week.' : 'No readings in the past week.'}</td></tr>
              ) : lastWeekReadings.map((reading: any) => {
                const date = reading.timestamp?.toDate?.();
                const labels = date ? formatTableDate(date) : { day: '-', time: '-' };
                return (
                  <tr key={reading.id} className="border-t border-surface-container-high hover:bg-surface-container-low transition-colors">
                    <td className="py-4 px-3 font-semibold">{labels.day}</td>
                    <td className="py-4 px-3 text-on-surface-variant">{labels.time}</td>
                    <td className="py-4 px-3 font-bold">{reading.systolic || '--'}/{reading.diastolic || '--'}</td>
                    <td className="py-4 px-3">{reading.pulse ? `${reading.pulse} BPM` : '-'}</td>
                    <td className="py-4 px-3">{reading.spO2 ? `${reading.spO2}%` : '-'}</td>
                    <td className="py-4 px-3 max-w-[180px] truncate text-on-surface-variant">{reading.notes || '-'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="bg-surface-container-low rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-end gap-3">
        <div>
          <label className="block text-xs font-bold text-on-surface-variant mb-1 ml-2">Trends From</label>
          <input type="date" value={trendStartDate} onChange={(event) => setTrendStartDate(event.target.value)} className="h-12 px-4 bg-surface-container-high border-none rounded-full outline-none" />
        </div>
        <div>
          <label className="block text-xs font-bold text-on-surface-variant mb-1 ml-2">Trends To</label>
          <input type="date" value={trendEndDate} onChange={(event) => setTrendEndDate(event.target.value)} className="h-12 px-4 bg-surface-container-high border-none rounded-full outline-none" />
        </div>
        <p className="text-sm text-on-surface-variant sm:pb-3">Trend lines below use this selected range.</p>
      </section>

      <section className="bg-surface-container-lowest rounded-xl p-5 sm:p-8 shadow-[0_40px_40px_-15px_rgba(24,28,30,0.06)]">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
          <div>
            <h3 className="text-2xl font-bold">Blood Pressure Trend</h3>
            <p className="text-on-surface-variant">High and low pressure by exact date and time</p>
          </div>
          <div className="flex gap-4 text-xs font-bold">
            <span className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-primary"></span>High</span>
            <span className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-primary-fixed-dim"></span>Low</span>
          </div>
        </div>
        <VitalsLineChart
          unit="mmHg"
          min={40}
          max={180}
          emptyMessage="No blood pressure readings in this date range."
          series={[
            { name: 'High', color: '#006284', points: bpTrend.high },
            { name: 'Low', color: '#8BB8C9', points: bpTrend.low },
          ]}
        />
      </section>

      <section className="grid grid-cols-1 xl:grid-cols-2 gap-8">
        <div className="bg-surface-container-lowest rounded-xl p-5 sm:p-8 shadow-[0_40px_40px_-15px_rgba(24,28,30,0.06)]">
          <div className="mb-6">
            <h3 className="text-2xl font-bold">Pulse Trend</h3>
            <p className="text-on-surface-variant">Pulse readings by exact date and time</p>
          </div>
          <VitalsLineChart
            unit="BPM"
            min={40}
            max={120}
            emptyMessage="No pulse readings in this date range."
            series={[{ name: 'Pulse', color: '#7D5260', points: pulseTrend }]}
          />
        </div>

        <div className="bg-surface-container-lowest rounded-xl p-5 sm:p-8 shadow-[0_40px_40px_-15px_rgba(24,28,30,0.06)]">
          <div className="mb-6">
            <h3 className="text-2xl font-bold">SpO2 Trend</h3>
            <p className="text-on-surface-variant">Oxygen readings by exact date and time</p>
          </div>
          <VitalsLineChart
            unit="%"
            min={80}
            max={100}
            emptyMessage="No SpO2 readings in this date range."
            series={[{ name: 'SpO2', color: '#4F6F52', points: spo2Trend }]}
          />
        </div>
      </section>
      
      <button 
        onClick={() => onViewChange('add')}
        className="hidden md:flex fixed bottom-8 right-8 w-20 h-20 bg-gradient-to-br from-primary to-primary-container text-on-primary rounded-full items-center justify-center shadow-2xl hover:scale-110 active:scale-95 transition-all z-30 cursor-pointer"
      >
        <Plus size={36} />
      </button>
    </div>
  );
}
