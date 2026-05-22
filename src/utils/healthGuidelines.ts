export type AgeGroup = 'child' | 'adult' | 'geriatric';

export function getAgeGroup(age: number): AgeGroup {
  if (age < 18) return 'child';
  if (age >= 65) return 'geriatric';
  return 'adult';
}

export interface VitalRange {
  min: number;
  max: number;
  label: string;
  status: 'normal' | 'warning' | 'critical';
}

// Simplified NHS guidelines for demonstration with added buffer for home readings
export function getBloodPressureStatus(systolic: number, diastolic: number, age: number): { status: 'normal' | 'warning' | 'critical', message: string } {
  const ageGroup = getAgeGroup(age);
  
  // Geriatric (65+)
  if (ageGroup === 'geriatric') {
    if (systolic < 90 || diastolic < 60) return { status: 'warning', message: 'Low (Hypotension)' };
    // Allow up to 149/89 as normal for 65+ (buffer added)
    if (systolic <= 149 && diastolic <= 89) return { status: 'normal', message: 'Normal for age 65+' };
    // Warning up to 179/119
    if (systolic > 180 || diastolic > 120) return { status: 'critical', message: 'Severe Hypertension' };
    return { status: 'warning', message: 'High (Hypertension)' };
  }
  
  // Adult (18-64)
  if (systolic < 90 || diastolic < 60) return { status: 'warning', message: 'Low (Hypotension)' };
  // Allow up to 129/84 as normal (buffer added for 120/80 target)
  if (systolic <= 129 && diastolic <= 84) return { status: 'normal', message: 'Ideal/Normal' };
  // Pre-high / Warning up to 139/89
  if (systolic <= 139 && diastolic <= 89) return { status: 'warning', message: 'Slightly Elevated' };
  if (systolic > 180 || diastolic > 120) return { status: 'critical', message: 'Severe Hypertension' };
  return { status: 'warning', message: 'High (Hypertension)' };
}

export function getHeartRateStatus(pulse: number, age: number): { status: 'normal' | 'warning' | 'critical', message: string } {
  const ageGroup = getAgeGroup(age);
  
  if (ageGroup === 'child') {
    // Children have higher resting heart rates
    if (pulse < 70) return { status: 'warning', message: 'Low' };
    if (pulse <= 100) return { status: 'normal', message: 'Normal' };
    return { status: 'warning', message: 'High' };
  }
  
  // Adults & Geriatric
  if (pulse < 60) return { status: 'warning', message: 'Low (Bradycardia)' };
  if (pulse <= 100) return { status: 'normal', message: 'Normal' };
  return { status: 'warning', message: 'High (Tachycardia)' };
}

export function getSpO2Status(spo2: number): { status: 'normal' | 'warning' | 'critical', message: string } {
  if (spo2 >= 95) return { status: 'normal', message: 'Normal' };
  if (spo2 >= 92) return { status: 'warning', message: 'Borderline' };
  return { status: 'critical', message: 'Low (Hypoxemia)' };
}
