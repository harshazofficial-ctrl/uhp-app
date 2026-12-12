// ProfileProvider — loads the signed-in user's profile, consents and
// medical history from the database, and offers functions to change them.
// Row-Level Security in the database guarantees these queries can only
// ever return the signed-in user's own rows.

import { User } from '@supabase/supabase-js';
import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { useAuth, displayName } from './auth';
import { friendlyDbError } from './friendlyError';
import { supabase } from './supabase';
import {
  CONSENT_VERSION,
  ConsentType,
  MedicalCondition,
  NewCondition,
  Profile,
  ProfilePatch,
} from './types';

type Consents = Record<ConsentType, boolean>;

type ProfileContextValue = {
  profile: Profile | null;
  conditions: MedicalCondition[];
  consents: Consents;
  termsAccepted: boolean;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  saveProfile: (patch: ProfilePatch) => Promise<string | null>;
  addCondition: (input: NewCondition) => Promise<string | null>;
  deleteCondition: (id: string) => Promise<string | null>;
  saveConsents: (values: Partial<Consents>) => Promise<string | null>;
};

const NO_CONSENTS: Consents = { terms_privacy: false, ai_processing: false, reminders: false, gallery_scan: false };

const ProfileContext = createContext<ProfileContextValue | undefined>(undefined);

export function ProfileProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [conditions, setConditions] = useState<MedicalCondition[]>([]);
  const [consents, setConsents] = useState<Consents>(NO_CONSENTS);
  // Which user's data is currently loaded. "loading" is derived from it, so
  // there is never a moment where a new user looks loaded with stale data
  // (that caused a brief wrong redirect to the consent screen).
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const loading = (!!user && loadedFor !== user.id) || refreshing;

  const load = useCallback(async (u: User) => {
    setError(null);

    const [p, c, k] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', u.id).maybeSingle(),
      supabase.from('medical_conditions').select('*').order('created_at', { ascending: true }),
      supabase.from('consents').select('consent_type, granted').eq('version', CONSENT_VERSION),
    ]);

    const firstError = p.error ?? c.error ?? k.error;
    if (firstError) {
      setError(friendlyDbError(firstError));
      return;
    }

    let prof = p.data as Profile | null;
    if (!prof) {
      // Safety net: the sign-up trigger normally creates this row.
      const created = await supabase
        .from('profiles')
        .insert({ id: u.id, full_name: displayName(u) === 'there' ? '' : displayName(u) })
        .select('*')
        .single();
      if (created.error) {
        setError(friendlyDbError(created.error));
        return;
      }
      prof = created.data as Profile;
    }

    const nextConsents: Consents = { ...NO_CONSENTS };
    for (const row of (k.data ?? []) as { consent_type: ConsentType; granted: boolean }[]) {
      nextConsents[row.consent_type] = row.granted;
    }

    setProfile(prof);
    setConditions((c.data ?? []) as MedicalCondition[]);
    setConsents(nextConsents);
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (!user) {
      setProfile(null);
      setConditions([]);
      setConsents(NO_CONSENTS);
      setError(null);
      setLoadedFor(null);
      return;
    }
    const id = user.id;
    load(user).finally(() => {
      if (!cancelled) setLoadedFor(id);
    });
    return () => {
      cancelled = true;
    };
  }, [user?.id, load]); // eslint-disable-line react-hooks/exhaustive-deps

  const refresh = useCallback(async () => {
    if (!user) return;
    setRefreshing(true);
    await load(user);
    setRefreshing(false);
  }, [user, load]);

  const saveProfile = async (patch: ProfilePatch) => {
    if (!user) return 'Please sign in again.';
    const { data, error: e } = await supabase
      .from('profiles')
      .update(patch)
      .eq('id', user.id)
      .select('*')
      .single();
    if (e) return friendlyDbError(e);
    setProfile(data as Profile);
    return null;
  };

  const addCondition = async (input: NewCondition) => {
    const { data, error: e } = await supabase.from('medical_conditions').insert(input).select('*').single();
    if (e) return friendlyDbError(e);
    setConditions((prev) => [...prev, data as MedicalCondition]);
    return null;
  };

  const deleteCondition = async (id: string) => {
    const { error: e } = await supabase.from('medical_conditions').delete().eq('id', id);
    if (e) return friendlyDbError(e);
    setConditions((prev) => prev.filter((c) => c.id !== id));
    return null;
  };

  const saveConsents = async (values: Partial<Consents>) => {
    if (!user) return 'Please sign in again.';
    const rows = (Object.keys(values) as ConsentType[]).map((type) => ({
      user_id: user.id,
      consent_type: type,
      version: CONSENT_VERSION,
      granted: !!values[type],
      decided_at: new Date().toISOString(),
    }));
    const { error: e } = await supabase
      .from('consents')
      .upsert(rows, { onConflict: 'user_id,consent_type,version' });
    if (e) return friendlyDbError(e);
    setConsents((prev) => ({ ...prev, ...values }));
    return null;
  };

  return (
    <ProfileContext.Provider
      value={{
        profile,
        conditions,
        consents,
        termsAccepted: consents.terms_privacy,
        loading,
        error,
        refresh,
        saveProfile,
        addCondition,
        deleteCondition,
        saveConsents,
      }}
    >
      {children}
    </ProfileContext.Provider>
  );
}

export function useProfile() {
  const ctx = useContext(ProfileContext);
  if (!ctx) throw new Error('useProfile must be used inside <ProfileProvider>');
  return ctx;
}

// Best name to show: the profile's name, else the sign-up name.
export function nameFor(profile: Profile | null, user: User | null): string {
  const n = profile?.full_name?.trim();
  return n ? n : displayName(user);
}

export function initialsFor(profile: Profile | null, user: User | null): string {
  const name = nameFor(profile, user);
  if (name === 'there') return (user?.email?.[0] ?? '?').toUpperCase();
  const parts = name.split(/\s+/);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}
