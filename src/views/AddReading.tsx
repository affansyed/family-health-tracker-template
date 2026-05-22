import { useEffect, useState } from 'react';
import { Calendar, CheckCircle2 } from 'lucide-react';
import { ViewState } from '../App';
import { db, useAuth, handleFirestoreError, OperationType, getActivePatientId } from '../firebase';
import { APP_CONFIG } from '../config/appConfig';
import { collection, addDoc, doc, setDoc, Timestamp } from 'firebase/firestore';

const getPakistanParts = (date = new Date()) => ({
  dateInput: new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Karachi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date),
  timeInput: new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Karachi',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date),
  displayDate: new Intl.DateTimeFormat('en-PK', {
    timeZone: 'Asia/Karachi',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(date),
  displayTime: new Intl.DateTimeFormat('en-PK', {
    timeZone: 'Asia/Karachi',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).format(date),
});

const toPakistanTimestamp = (dateInput: string, timeInput: string) => {
  const timeWithSeconds = timeInput.length === 5 ? `${timeInput}:00` : timeInput;
  return new Date(`${dateInput}T${timeWithSeconds}+05:00`);
};

export default function AddReading({ onViewChange }: { onViewChange: (view: ViewState) => void }) {
  const { user, accessProfile } = useAuth();
  const initialPakistan = getPakistanParts();
  const [date, setDate] = useState(initialPakistan.dateInput);
  const [time, setTime] = useState(initialPakistan.timeInput);
  const [useCurrentTime, setUseCurrentTime] = useState(true);
  const [systolic, setSystolic] = useState('');
  const [diastolic, setDiastolic] = useState('');
  const [pulseRate, setPulseRate] = useState('');
  const [spo2, setSpo2] = useState('');
  const [measurementLocation, setMeasurementLocation] = useState('Seated');
  const [measurementSite, setMeasurementSite] = useState('');
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [lastSavedMessage, setLastSavedMessage] = useState('');
  const [captureTime, setCaptureTime] = useState(getPakistanParts());

  useEffect(() => {
    const timer = window.setInterval(() => {
      const parts = getPakistanParts();
      setCaptureTime(parts);
      if (!success && useCurrentTime) {
        setDate(parts.dateInput);
        setTime(parts.timeInput);
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [success, useCurrentTime]);

  const handleSave = async () => {
    if (!user) return;
    
    if (!systolic || !diastolic) {
      alert('Please enter both BP values: systolic/high and diastolic/low. Pulse and SpO2 are optional.');
      return;
    }
    
    setIsSubmitting(true);
    setSuccess(false);
    
    try {
      const capturedDate = toPakistanTimestamp(date, time);
      const savedCaptureTime = getPakistanParts(capturedDate);
      const sys = systolic ? parseInt(systolic, 10) : null;
      const dia = diastolic ? parseInt(diastolic, 10) : null;
      const pulse = pulseRate ? parseInt(pulseRate, 10) : null;
      const patientId = getActivePatientId(accessProfile, user);
      const readingData: any = {
        patientId,
        enteredBy: accessProfile?.id || user.uid,
        timestamp: Timestamp.fromDate(capturedDate),
        recordedAt: savedCaptureTime.displayTime,
        recordedDate: savedCaptureTime.displayDate,
        recordedTimezone: 'Asia/Karachi GMT+5',
        source: 'manual'
      };

      if (sys !== null) readingData.systolic = sys;
      if (dia !== null) readingData.diastolic = dia;
      if (pulse !== null) readingData.pulse = pulse;
      if (spo2) readingData.spO2 = parseInt(spo2, 10);
      if (sys !== null && dia !== null) {
        readingData.pulsePressure = sys - dia;
        readingData.map = Number((dia + ((sys - dia) / 3)).toFixed(2));
      }
      if (notes.trim()) readingData.notes = notes.trim();
      if (measurementLocation) readingData.measurementLocation = measurementLocation;
      if (measurementSite) readingData.measurementSite = measurementSite;

      await setDoc(doc(db, 'patients', patientId), {
        id: patientId,
        displayName: accessProfile?.role === 'guest' ? 'Guest Demo' : APP_CONFIG.focalPerson.displayName,
        role: accessProfile?.role === 'guest' ? 'guest' : 'patient'
      }, { merge: true });

      await addDoc(collection(db, 'patients', patientId, 'vitals'), readingData);
      
      const savedParts = [
        sys !== null || dia !== null ? `BP ${sys ?? '--'}/${dia ?? '--'}` : null,
        pulse !== null ? `Pulse ${pulse} bpm` : null,
        spo2 ? `SpO2 ${spo2}%` : null,
      ].filter(Boolean).join(' · ');

      setSuccess(true);
      setLastSavedMessage(`Saved ${savedParts} at ${savedCaptureTime.displayTime} PKT on ${savedCaptureTime.displayDate}. Returning to dashboard...`);
      setSystolic('');
      setDiastolic('');
      setPulseRate('');
      setSpo2('');
      setMeasurementLocation('Seated');
      setMeasurementSite('');
      setNotes('');
      setUseCurrentTime(true);
      setTimeout(() => {
        setSuccess(false);
        onViewChange('dashboard');
      }, 1500);
    } catch (error) {
      const patientId = getActivePatientId(accessProfile, user);
      handleFirestoreError(error, OperationType.CREATE, `patients/${patientId}/vitals`);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="pt-8 pb-20 px-8 md:px-12 max-w-4xl mx-auto">
      <div className="mb-12">
        <h2 className="text-[3.5rem] font-extrabold text-on-surface leading-tight tracking-tight mb-4">Capture Your Vitals.</h2>
        <p className="text-on-surface-variant text-lg max-w-lg">Enter blood pressure readings. Pulse and SpO2 are optional extras.</p>
      </div>

      <div className="bg-surface-container-lowest rounded-[2rem] p-10 shadow-[0_40px_60px_-15px_rgba(24,28,30,0.06)] space-y-8 relative z-10">
        {success && (
          <div className="bg-primary/10 text-primary p-4 rounded-xl flex items-center gap-3 mb-6">
            <CheckCircle2 size={24} />
            <span className="font-bold">{lastSavedMessage || 'Reading saved successfully. Returning to dashboard...'}</span>
          </div>
        )}
        
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <div className="space-y-3">
            <label className="block text-sm font-semibold text-primary ml-2">Reading Date</label>
            <div className="relative">
              <input 
                className="w-full h-16 px-6 bg-surface-container-high border-none rounded-full text-on-surface focus:ring-2 focus:ring-surface-tint focus:bg-surface-container-lowest transition-all appearance-none outline-none" 
                type="date" 
                value={date}
                onChange={(e) => {
                  setDate(e.target.value);
                  setUseCurrentTime(false);
                }}
              />
              <Calendar className="absolute right-6 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none" size={24} />
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3 ml-2">
              <label className="block text-sm font-semibold text-primary">Reading Time (Pakistan)</label>
              <button
                type="button"
                onClick={() => {
                  const parts = getPakistanParts();
                  setDate(parts.dateInput);
                  setTime(parts.timeInput);
                  setUseCurrentTime(true);
                }}
                className={`text-xs font-bold px-3 py-1 rounded-full ${useCurrentTime ? 'bg-primary text-on-primary' : 'bg-surface-container-high text-primary'}`}
              >
                Use current time
              </button>
            </div>
            <input 
              className="w-full h-16 px-6 bg-surface-container-high border-none rounded-full text-on-surface focus:ring-2 focus:ring-surface-tint focus:bg-surface-container-lowest transition-all appearance-none outline-none" 
              type="time"
              step="1"
              value={time}
              onChange={(e) => {
                setTime(e.target.value);
                setUseCurrentTime(false);
              }}
            />
            {!useCurrentTime && (
              <p className="text-xs text-on-surface-variant ml-2">Manual time is locked for this reading. Click “Use current time” to resume live time.</p>
            )}
          </div>
        </div>

        <div className="bg-surface-container-low rounded-2xl p-5 border border-outline/10">
          <p className="text-sm font-semibold text-primary mb-1">Current Pakistan Time</p>
          <p className="text-2xl font-bold text-on-surface">{captureTime.displayTime} PKT</p>
          <p className="text-on-surface-variant">{captureTime.displayDate} · Pakistan time (GMT+5)</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-3">
            <label className="block text-sm font-semibold text-primary ml-2">Systolic (mmHg)</label>
            <input className="w-full h-14 px-5 bg-surface-container-high border-none rounded-xl text-on-surface focus:ring-2 focus:ring-surface-tint focus:bg-surface-container-lowest transition-all text-lg font-medium outline-none" placeholder="e.g. 120" type="number" value={systolic} onChange={(e) => setSystolic(e.target.value)} />
          </div>

          <div className="space-y-3">
            <label className="block text-sm font-semibold text-primary ml-2">Diastolic (mmHg)</label>
            <input className="w-full h-14 px-5 bg-surface-container-high border-none rounded-xl text-on-surface focus:ring-2 focus:ring-surface-tint focus:bg-surface-container-lowest transition-all text-lg font-medium outline-none" placeholder="e.g. 80" type="number" value={diastolic} onChange={(e) => setDiastolic(e.target.value)} />
          </div>

          <div className="space-y-3">
            <label className="block text-sm font-semibold text-primary ml-2">Pulse (BPM)</label>
            <input className="w-full h-14 px-5 bg-surface-container-high border-none rounded-xl text-on-surface focus:ring-2 focus:ring-surface-tint focus:bg-surface-container-lowest transition-all text-lg font-medium outline-none" placeholder="e.g. 72" type="number" value={pulseRate} onChange={(e) => setPulseRate(e.target.value)} />
          </div>

          <div className="space-y-3">
            <label className="block text-sm font-semibold text-primary ml-2">SpO2 (%) Optional</label>
            <input className="w-full h-14 px-5 bg-surface-container-high border-none rounded-xl text-on-surface focus:ring-2 focus:ring-surface-tint focus:bg-surface-container-lowest transition-all text-lg font-medium outline-none" placeholder="e.g. 98" type="number" value={spo2} onChange={(e) => setSpo2(e.target.value)} />
          </div>

          <div className="space-y-3">
            <label className="block text-sm font-semibold text-primary ml-2">Measurement Location</label>
            <select className="w-full h-14 px-5 bg-surface-container-high border-none rounded-xl text-on-surface focus:ring-2 focus:ring-surface-tint focus:bg-surface-container-lowest transition-all text-lg font-medium outline-none" value={measurementLocation} onChange={(e) => setMeasurementLocation(e.target.value)}>
              <option value="">Not specified</option>
              <option value="Seated">Seated</option>
              <option value="Standing">Standing</option>
              <option value="Lying">Lying</option>
            </select>
          </div>

          <div className="space-y-3">
            <label className="block text-sm font-semibold text-primary ml-2">Measurement Site</label>
            <select className="w-full h-14 px-5 bg-surface-container-high border-none rounded-xl text-on-surface focus:ring-2 focus:ring-surface-tint focus:bg-surface-container-lowest transition-all text-lg font-medium outline-none" value={measurementSite} onChange={(e) => setMeasurementSite(e.target.value)}>
              <option value="">Not specified</option>
              <option value="Left Arm">Left Arm</option>
              <option value="Right Arm">Right Arm</option>
            </select>
          </div>
        </div>

        <div className="space-y-3">
          <label className="block text-sm font-semibold text-primary ml-2">Notes (Optional)</label>
          <textarea 
            className="w-full h-32 p-6 bg-surface-container-high border-none rounded-[2rem] text-on-surface focus:ring-2 focus:ring-surface-tint focus:bg-surface-container-lowest transition-all resize-none outline-none" 
            placeholder="e.g. no bp med, dizziness, fatigue"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          ></textarea>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row gap-4 justify-end">
          <button 
            onClick={() => { const parts = getPakistanParts(); setDate(parts.dateInput); setTime(parts.timeInput); setUseCurrentTime(true); setSystolic(''); setDiastolic(''); setPulseRate(''); setSpo2(''); setMeasurementLocation('Seated'); setMeasurementSite(''); setNotes(''); }}
            className="px-10 py-5 bg-surface-container-high text-on-surface-variant rounded-full font-bold text-lg hover:bg-surface-container-highest transition-all cursor-pointer"
          >
            Clear
          </button>
          <button 
            onClick={handleSave}
            disabled={isSubmitting || !systolic || !diastolic}
            className="px-10 py-5 bg-gradient-to-r from-primary to-primary-container text-on-primary rounded-full font-bold text-lg flex items-center justify-center gap-3 shadow-xl hover:scale-105 active:scale-95 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <CheckCircle2 size={24} />
            {isSubmitting ? 'Saving...' : 'Save Reading'}
          </button>
        </div>
      </div>
    </div>
  );
}
