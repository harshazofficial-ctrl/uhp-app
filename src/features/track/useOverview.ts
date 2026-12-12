// useOverview — latest reading per metric and today's totals; reloads when
// the screen comes into view. addWater() logs a glass in one tap.

import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { addMeasurement, overview, Overview } from './api';

export function useOverview() {
  const [data, setData] = useState<Overview>({ latest: {}, today: {} });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const r = await overview();
    if (r.error !== null) setError(r.error);
    else {
      setError(null);
      setData(r.data);
    }
    setLoading(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );

  const addWater = useCallback(
    async (ml: number): Promise<string | null> => {
      setData((d) => ({ ...d, today: { ...d.today, water: (d.today.water ?? 0) + ml } }));
      const r = await addMeasurement({ metric: 'water', value: ml, unit: 'ml' });
      if (r.error !== null) {
        setData((d) => ({ ...d, today: { ...d.today, water: Math.max(0, (d.today.water ?? 0) - ml) } }));
        return r.error;
      }
      return null;
    },
    [],
  );

  return { ...data, loading, error, reload, addWater };
}

// "Today, 8:05 am" · "Yesterday, 9:10 pm" · "3 Dec"
export function formatWhen(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const time = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  const startOf = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((startOf(now) - startOf(d)) / 86400000);
  if (days === 0) return `Today, ${time}`;
  if (days === 1) return `Yesterday, ${time}`;
  return d.toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric',
  });
}
