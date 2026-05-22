import { Heart, Wind, Activity, Thermometer, LucideIcon, Weight } from 'lucide-react';

export interface VitalConfig {
  id: string;
  name: string;
  unit: string;
  icon: LucideIcon;
  colorClass: string;
  bgClass: string;
  statusText: string;
  statusMessage: string;
  currentValue: string;
}

// You can easily add or remove vitals here!
// The Dashboard and Add Reading forms will automatically update.
export const VITALS: VitalConfig[] = [
  {
    id: 'blood_pressure',
    name: 'Blood Pressure',
    unit: 'mmHg',
    icon: Heart,
    colorClass: 'text-primary',
    bgClass: 'bg-primary-fixed',
    statusText: 'Stable',
    statusMessage: '"Perfectly within your target range today."',
    currentValue: '120/80'
  },
  {
    id: 'spo2',
    name: 'Oxygen (SpO2)',
    unit: '%',
    icon: Wind,
    colorClass: 'text-secondary',
    bgClass: 'bg-secondary-fixed',
    statusText: 'Optimal',
    statusMessage: '"Deep breaths are working well for you."',
    currentValue: '98'
  },
  {
    id: 'heart_rate',
    name: 'Pulse',
    unit: 'BPM',
    icon: Activity,
    colorClass: 'text-tertiary',
    bgClass: 'bg-tertiary-fixed',
    statusText: 'Active',
    statusMessage: '"A bit higher than resting, likely post-breakfast."',
    currentValue: '72'
  },
  {
    id: 'weight',
    name: 'Weight',
    unit: 'kg',
    icon: Weight,
    colorClass: 'text-on-surface',
    bgClass: 'bg-surface-container-high',
    statusText: 'Stable',
    statusMessage: '"Consistent with last week."',
    currentValue: '70'
  }
];
