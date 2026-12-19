import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  subscribeUserInspections,
  subscribeUserPhotos,
  subscribeUserProperties,
  subscribeUserReports,
} from '../lib/firestoreService';
import type {
  InspectionRecord,
  PhotoEvidenceRecord,
  PropertyRecord,
  ReportRecord,
} from '../types/rentsafe';
import { useAuth } from './AuthContext';

interface DataContextValue {
  properties: PropertyRecord[];
  inspections: InspectionRecord[];
  photos: PhotoEvidenceRecord[];
  reports: ReportRecord[];
  loading: boolean;
  dataError: string | null;
}

const DataContext = createContext<DataContextValue | null>(null);

export function DataProvider({ children }: { children: React.ReactNode }) {
  const { user, authReady } = useAuth();
  const [properties, setProperties] = useState<PropertyRecord[]>([]);
  const [inspections, setInspections] = useState<InspectionRecord[]>([]);
  const [photos, setPhotos] = useState<PhotoEvidenceRecord[]>([]);
  const [reports, setReports] = useState<ReportRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [dataError, setDataError] = useState<string | null>(null);

  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      setProperties([]);
      setInspections([]);
      setPhotos([]);
      setReports([]);
      setLoading(false);
      setDataError(null);
      return;
    }

    setLoading(true);
    setDataError(null);
    let loadedFlags = { p: false, i: false, ph: false, r: false };
    const markLoaded = (key: keyof typeof loadedFlags) => {
      loadedFlags[key] = true;
      if (loadedFlags.p && loadedFlags.i && loadedFlags.ph && loadedFlags.r) {
        setLoading(false);
      }
    };

    const handleErr = (err: Error) => {
      setDataError(err.message);
      setLoading(false);
    };

    const unsubProps = subscribeUserProperties(
      user.uid,
      (items) => {
        setProperties(items);
        markLoaded('p');
      },
      handleErr
    );
    const unsubInsps = subscribeUserInspections(
      user.uid,
      (items) => {
        setInspections(items);
        markLoaded('i');
      },
      handleErr
    );
    const unsubPhotos = subscribeUserPhotos(
      user.uid,
      (items) => {
        setPhotos(items);
        markLoaded('ph');
      },
      handleErr
    );
    const unsubReports = subscribeUserReports(
      user.uid,
      (items) => {
        setReports(items);
        markLoaded('r');
      },
      handleErr
    );

    return () => {
      unsubProps();
      unsubInsps();
      unsubPhotos();
      unsubReports();
    };
  }, [authReady, user]);

  return (
    <DataContext.Provider
      value={{
        properties,
        inspections,
        photos,
        reports,
        loading,
        dataError,
      }}
    >
      {children}
    </DataContext.Provider>
  );
}

export function useRentSafeData(): DataContextValue {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useRentSafeData must be used inside DataProvider');
  return ctx;
}
