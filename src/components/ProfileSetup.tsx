import { useState, FormEvent } from 'react';
import { useAuth, db, FOCAL_PATIENT_ID } from '../firebase';
import { APP_CONFIG } from '../config/appConfig';
import { doc, updateDoc } from 'firebase/firestore';

export default function ProfileSetup({ onComplete }: { onComplete: () => void }) {
  const { user, userData } = useAuth();
  const [age, setAge] = useState(userData?.age || '');
  const [gender, setGender] = useState(userData?.gender || 'other');
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    
    setSaving(true);
    try {
      const userRef = doc(db, 'patients', FOCAL_PATIENT_ID);
      await updateDoc(userRef, {
        age: Number(age),
        gender
      });
      onComplete();
    } catch (error) {
      console.error("Error updating profile", error);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-surface p-8 rounded-2xl shadow-xl max-w-md w-full">
        <h2 className="text-2xl font-bold text-primary mb-2">Complete {APP_CONFIG.focalPerson.nickname}'s Profile</h2>
        <p className="text-on-surface-variant mb-6 text-sm">
          This one-time setup lets the app use the right health ranges for {APP_CONFIG.focalPerson.nickname}. Once saved, everyone will use this same shared profile.
        </p>

        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-on-surface mb-1">Age</label>
            <input
              type="number"
              required
              min="0"
              max="150"
              value={age}
              onChange={(e) => setAge(e.target.value)}
              className="w-full p-3 rounded-xl border border-outline bg-surface text-on-surface focus:border-primary focus:ring-1 focus:ring-primary outline-none"
              placeholder="e.g. 35"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-on-surface mb-1">Gender</label>
            <select
              value={gender}
              onChange={(e) => setGender(e.target.value)}
              className="w-full p-3 rounded-xl border border-outline bg-surface text-on-surface focus:border-primary focus:ring-1 focus:ring-primary outline-none"
            >
              <option value="male">Male</option>
              <option value="female">Female</option>
              <option value="other">Other</option>
            </select>
          </div>

          <button
            type="submit"
            disabled={saving || !age}
            className="w-full bg-primary text-on-primary py-3 rounded-xl font-bold hover:bg-primary-hover transition-colors disabled:opacity-50 mt-6"
          >
            {saving ? 'Saving...' : 'Save Profile'}
          </button>
        </form>
      </div>
    </div>
  );
}
