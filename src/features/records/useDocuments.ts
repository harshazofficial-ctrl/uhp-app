// useDocuments — loads the user's records and reloads whenever the screen
// comes back into view (e.g. after uploading or deleting a record).

import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { listDocuments } from './api';
import { HealthDocument } from './types';

export function useDocuments() {
  const [documents, setDocuments] = useState<HealthDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const result = await listDocuments();
    if (result.error !== null) setError(result.error);
    else {
      setError(null);
      setDocuments(result.data);
    }
    setLoading(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );

  return { documents, loading, error, reload };
}
