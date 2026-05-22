import { Activity } from 'lucide-react';
import { useState, useEffect } from 'react';
import { db, useAuth, handleFirestoreError, OperationType, getActivePatientId } from '../firebase';
import { collection, query, orderBy, where, onSnapshot, Timestamp } from 'firebase/firestore';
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

const getStartDateForDays = (days: number) => {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return getPakistanDateInput(date);
};

export default function Trends() {
  const { user, accessProfile } = useAuth();
  const [loading, setLoading] = useState(true);
  const [vitalsData, setVitalsData] = useState<any[]>([]);
  const [startDate, setStartDate] = useState(getStartDateForDays(30));
  const [endDate, setEndDate] = useState(getPakistanDateInput(new Date()));

  useEffect(() => {
    if (!user) return;

    setLoading(true);
    const start = new Date(`${startDate}T00:00:00+05:00`);
    const end = new Date(`${endDate}T23:59:59+05:00`);

    const patientId = getActivePatientId(accessProfile, user);

    const q = query(
      collection(db, 'patients', patientId, 'vitals'),
      where('timestamp', '>=', Timestamp.fromDate(start)),
      where('timestamp', '<=', Timestamp.fromDate(end)),
      orderBy('timestamp', 'asc')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })).filter((reading: any) => !reading.deletedAt);
      setVitalsData(data);
      setLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `patients/${patientId}/vitals`);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [user, user?.uid, accessProfile?.role, startDate, endDate]);

  const setRangeDays = (days: number) => {
    setStartDate(getStartDateForDays(days));
    setEndDate(getPakistanDateInput(new Date()));
  };

  const hasData = vitalsData.length > 0;
  const bpReadings = vitalsData.filter(d => d.systolic || d.diastolic);
  const spo2Readings = vitalsData.filter(d => d.spO2);
  const avgSpo2 = spo2Readings.length ? Number((spo2Readings.reduce((sum, reading) => sum + Number(reading.spO2), 0) / spo2Readings.length).toFixed(1)) : 0;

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

  const spo2Trend = spo2Readings.map((reading: any) => {
    const date = reading.timestamp.toDate();
    const labels = formatPointLabels(date);
    return { value: Number(reading.spO2), label: labels.short, detailLabel: labels.detail };
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-8 py-6 pb-24">
      <section className="mb-8 space-y-6">
        <div>
          <h2 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-on-surface mb-2">Vitals Trends</h2>
          <p className="text-on-surface-variant text-lg max-w-2xl">Select a date range up to one year. Each point shows the reading date and time in Pakistan time.</p>
        </div>

        <div className="bg-surface-container-low rounded-2xl p-4 flex flex-col gap-4">
          <div className="flex flex-wrap gap-2">
            <button onClick={() => setRangeDays(30)} className="px-4 py-2 rounded-full bg-surface-container-high font-bold text-sm">30 days</button>
            <button onClick={() => setRangeDays(90)} className="px-4 py-2 rounded-full bg-surface-container-high font-bold text-sm">90 days</button>
            <button onClick={() => setRangeDays(180)} className="px-4 py-2 rounded-full bg-surface-container-high font-bold text-sm">6 months</button>
            <button onClick={() => setRangeDays(365)} className="px-4 py-2 rounded-full bg-surface-container-high font-bold text-sm">1 year</button>
          </div>
          <div className="flex flex-col sm:flex-row sm:items-end gap-3">
            <div>
              <label className="block text-xs font-bold text-on-surface-variant mb-1 ml-2">From</label>
              <input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} className="h-12 px-4 bg-surface-container-high border-none rounded-full outline-none" />
            </div>
            <div>
              <label className="block text-xs font-bold text-on-surface-variant mb-1 ml-2">To</label>
              <input type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} className="h-12 px-4 bg-surface-container-high border-none rounded-full outline-none" />
            </div>
            <p className="text-sm text-on-surface-variant sm:pb-3">Showing {vitalsData.length} reading record(s) in the selected range.</p>
          </div>
        </div>
      </section>

      {loading ? (
        <div className="max-w-7xl mx-auto px-8 py-6 pb-20 flex justify-center items-center min-h-[400px]">
          <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
        </div>
      ) : !hasData ? (
        <div className="bg-surface-container-lowest p-12 rounded-xl flex flex-col items-center justify-center text-center shadow-sm border border-dashed border-outline-variant min-h-[400px]">
          <div className="w-20 h-20 bg-surface-container-high rounded-full flex items-center justify-center text-on-surface-variant mb-6">
            <Activity size={40} />
          </div>
          <h3 className="text-2xl font-bold mb-2 text-on-surface">No readings in this date range</h3>
          <p className="text-on-surface-variant max-w-md mb-6">Try expanding the range or add a new blood pressure reading.</p>
        </div>
      ) : (
        <section className="grid grid-cols-1 gap-8">
          <div className="bg-surface-container-lowest p-5 sm:p-8 rounded-xl shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
              <div>
                <h4 className="text-xl font-bold">Blood Pressure</h4>
                <p className="text-sm text-on-surface-variant">High and low pressure plotted by reading date and time</p>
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
              emptyMessage="No blood pressure data in this range."
              series={[
                { name: 'High', color: '#006284', points: bpTrend.high },
                { name: 'Low', color: '#8BB8C9', points: bpTrend.low },
              ]}
            />
          </div>

          <div className="bg-surface-container-lowest p-5 sm:p-8 rounded-xl shadow-sm overflow-hidden relative">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
              <div>
                <h4 className="text-xl font-bold">Oxygen Saturation</h4>
                <p className="text-sm text-on-surface-variant">SpO2 percentage plotted by reading date and time</p>
              </div>
              <div className="bg-secondary-container px-3 py-1 rounded-full text-on-secondary-container text-sm font-bold w-fit">
                Avg: {avgSpo2 > 0 ? `${avgSpo2}%` : '--'}
              </div>
            </div>
            <VitalsLineChart
              unit="%"
              min={80}
              max={100}
              emptyMessage="No oxygen saturation data in this range."
              series={[{ name: 'SpO2', color: '#7D5260', points: spo2Trend }]}
            />
          </div>
        </section>
      )}
    </div>
  );
}
