// Safety notes for readings that may need prompt attention.
// UHP never diagnoses. These notes only appear for clearly out-of-range
// readings, using widely published thresholds, and always point the user
// to a qualified professional. Everything else gets no comment at all.

import { MetricKey, toBaseUnit, Unit } from './metrics';

export type Caution = { level: 'urgent' | 'check'; title: string; text: string };

export function cautionFor(metric: MetricKey, value: number, value2: number | null, unit: Unit): Caution | null {
  const base = toBaseUnit(metric, value, unit); // glucose → mg/dL, temperature → °C

  switch (metric) {
    case 'blood_pressure': {
      const dia = value2 ?? 0;
      if (value >= 180 || dia >= 120) {
        return {
          level: 'urgent',
          title: 'Very high blood pressure reading',
          text:
            'Rest quietly for 5 minutes and measure again. If it is still this high, contact a doctor today. ' +
            'Get emergency help now if you also have chest pain, shortness of breath, back pain, numbness or weakness, ' +
            'changes in vision, or difficulty speaking.',
        };
      }
      if (value < 90 || dia < 60) {
        return {
          level: 'check',
          title: 'Low blood pressure reading',
          text: 'This is lower than usual for most adults. If you feel dizzy, faint or unwell, contact a doctor.',
        };
      }
      return null;
    }
    case 'glucose': {
      if (base < 54) {
        return {
          level: 'urgent',
          title: 'Very low blood glucose reading',
          text:
            'Follow the low-sugar plan your doctor gave you. If you feel confused, drowsy or very unwell, or it does not ' +
            'come up, get urgent medical help.',
        };
      }
      if (base < 70) {
        return {
          level: 'check',
          title: 'Low blood glucose reading',
          text: 'Follow your doctor\'s advice for low blood sugar, and recheck. Contact your doctor if this keeps happening.',
        };
      }
      if (base > 300) {
        return {
          level: 'check',
          title: 'Very high blood glucose reading',
          text:
            'Contact your doctor for advice, especially if you feel unwell, are very thirsty, are vomiting or are ' +
            'breathing fast — in that case get urgent help.',
        };
      }
      return null;
    }
    case 'spo2': {
      if (value < 90) {
        return {
          level: 'urgent',
          title: 'Low oxygen reading',
          text:
            'Check the sensor is on a warm finger without nail polish and measure again. If it stays this low, or you are ' +
            'short of breath, get urgent medical help.',
        };
      }
      if (value < 94) {
        return {
          level: 'check',
          title: 'Oxygen reading below the usual range',
          text: 'Measure again at rest. If it stays below 94% or you feel breathless, contact a doctor.',
        };
      }
      return null;
    }
    case 'temperature': {
      if (base >= 40) {
        return {
          level: 'urgent',
          title: 'Very high temperature',
          text: 'Contact a doctor promptly. Get urgent help if there is confusion, a stiff neck, a rash, or difficulty breathing.',
        };
      }
      if (base < 35) {
        return {
          level: 'urgent',
          title: 'Very low temperature',
          text: 'Check the thermometer and measure again. If it is still below 35 °C, get medical help.',
        };
      }
      return null;
    }
    case 'heart_rate': {
      if (value > 120 || value < 40) {
        return {
          level: 'check',
          title: value > 120 ? 'High heart rate reading' : 'Low heart rate reading',
          text:
            'If this is a resting reading, contact a doctor. Get urgent help if you have chest pain, fainting, or ' +
            'shortness of breath.',
        };
      }
      return null;
    }
    default:
      return null;
  }
}

export const NOT_A_DIAGNOSIS = 'UHP does not diagnose. Your doctor can tell you what your readings mean for you.';
