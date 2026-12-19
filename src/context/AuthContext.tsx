import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  deleteUser,
  linkWithPopup,
  onAuthStateChanged,
  reauthenticateWithPopup,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { auth, gmailProvider, googleProvider } from '../lib/firebase';
import {
  createUserProfile,
  getUserProfile,
  updateUserProfileRecord,
} from '../lib/firestoreService';
import type { UserProfile, UserType } from '../types/rentsafe';

interface RegisterPayload {
  fullName: string;
  email: string;
  password: string;
  phone?: string;
  userType: UserType;
  city: string;
  state?: string;
}

interface AuthContextValue {
  user: User | null;
  userProfile: UserProfile | null;
  authReady: boolean;
  profileLoading: boolean;
  needsProfileCompletion: boolean;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (payload: RegisterPayload) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  completeUserProfile: (data: {
    fullName: string;
    phone?: string;
    userType: UserType;
    city: string;
    state?: string;
  }) => Promise<void>;
  updateProfileData: (data: {
    fullName: string;
    phone?: string;
    userType: UserType;
    city: string;
    state?: string;
  }) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  logout: () => Promise<void>;
  getIdToken: () => Promise<string | null>;
  gmailConnected: boolean;
  connectGmailSender: () => Promise<string>;
  getGmailAccessToken: () => string | null;
  clearGmailAccessToken: () => void;
}

let cachedGmailAccessToken: string | null = null;

const AuthContext = createContext<AuthContextValue | null>(null);

export function formatAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code: string }).code)
      : '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email address or password. Please check your credentials and try again.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Please sign in instead.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters long.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is not yet enabled in the Firebase Console (Authentication -> Sign-in method). You can enable it there or sign in with Google.';
    case 'auth/popup-closed-by-user':
      return 'Google Sign-In window was closed before completing authentication.';
    case 'auth/popup-blocked':
      return 'Popup was blocked by your browser. Please allow popups for this site and try again.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment before trying again.';
    default:
      return error instanceof Error ? error.message : 'Authentication request failed.';
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profileLoading, setProfileLoading] = useState(false);
  const [gmailConnected, setGmailConnected] = useState(false);
  const registeringRef = useRef(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        if (registeringRef.current) {
          setAuthReady(true);
          return;
        }
        setProfileLoading(true);
        try {
          const profile = await getUserProfile(firebaseUser.uid);
          if (!registeringRef.current) {
            setUserProfile(profile);
          }
        } catch (err) {
          console.error('Failed to fetch user profile:', err);
          if (!registeringRef.current) {
            setUserProfile(null);
          }
        } finally {
          setProfileLoading(false);
        }
      } else {
        cachedGmailAccessToken = null;
        setGmailConnected(false);
        setUserProfile(null);
        setProfileLoading(false);
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  const loginWithEmail = async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email.trim(), password);
  };

  const registerWithEmail = async (payload: RegisterPayload) => {
    const cleanEmail = payload.email.trim();
    registeringRef.current = true;
    try {
      let authUser: User;
      let createdFreshAuthUser = false;

      try {
        const credential = await createUserWithEmailAndPassword(
          auth,
          cleanEmail,
          payload.password
        );
        authUser = credential.user;
        createdFreshAuthUser = true;
      } catch (createErr) {
        const code =
          typeof createErr === 'object' && createErr !== null && 'code' in createErr
            ? String((createErr as { code: string }).code)
            : '';

        if (code !== 'auth/email-already-in-use') {
          throw createErr;
        }

        // Check if this is an incomplete registration from an earlier failed attempt (no Firestore profile yet)
        let recoveredUser: User | null = null;
        try {
          const signInCred = await signInWithEmailAndPassword(
            auth,
            cleanEmail,
            payload.password
          );
          const existingProfile = await getUserProfile(signInCred.user.uid);
          if (!existingProfile) {
            recoveredUser = signInCred.user;
          } else {
            await signOut(auth);
          }
        } catch {
          // Wrong password or different provider; fall through to standard email-already-in-use error
        }

        if (!recoveredUser) {
          throw new Error(
            `An account with "${cleanEmail}" already exists. Please sign in instead or reset your password.`
          );
        }
        authUser = recoveredUser;
      }

      try {
        await updateProfile(authUser, { displayName: payload.fullName.trim() });
        await createUserProfile({
          uid: authUser.uid,
          fullName: payload.fullName.trim(),
          email: cleanEmail,
          phone: payload.phone?.trim() || undefined,
          userType: payload.userType,
          city: payload.city.trim(),
          state: payload.state?.trim() || undefined,
        });
        const saved = await getUserProfile(authUser.uid);
        setUser(authUser);
        setUserProfile(saved);
      } catch (profileErr) {
        if (createdFreshAuthUser) {
          await deleteUser(authUser).catch(() => {});
        }
        throw profileErr;
      }
    } finally {
      registeringRef.current = false;
      setProfileLoading(false);
    }
  };

  const loginWithGoogle = async () => {
    const result = await signInWithPopup(auth, googleProvider);
    const existing = await getUserProfile(result.user.uid);
    setUserProfile(existing);
  };

  const completeUserProfile = async (data: {
    fullName: string;
    phone?: string;
    userType: UserType;
    city: string;
    state?: string;
  }) => {
    if (!user) throw new Error('You must be signed in to save your profile.');
    await updateProfile(user, { displayName: data.fullName.trim() });
    await createUserProfile({
      uid: user.uid,
      fullName: data.fullName.trim(),
      email: user.email || '',
      phone: data.phone?.trim() || undefined,
      userType: data.userType,
      city: data.city.trim(),
      state: data.state?.trim() || undefined,
    });
    const saved = await getUserProfile(user.uid);
    setUserProfile(saved);
  };

  const updateProfileData = async (data: {
    fullName: string;
    phone?: string;
    userType: UserType;
    city: string;
    state?: string;
  }) => {
    if (!user) throw new Error('You must be signed in.');
    await updateProfile(user, { displayName: data.fullName.trim() });
    if (!userProfile) {
      await completeUserProfile(data);
      return;
    }
    await updateUserProfileRecord(user.uid, {
      fullName: data.fullName.trim(),
      email: user.email || userProfile.email,
      phone: data.phone?.trim() || '',
      userType: data.userType,
      city: data.city.trim(),
      state: data.state?.trim() || '',
    });
    const refreshed = await getUserProfile(user.uid);
    setUserProfile(refreshed);
  };

  const resetPassword = async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  };

  const resendVerificationEmail = async () => {
    if (!user) throw new Error('No authenticated user found.');
    await sendEmailVerification(user);
  };

  const logout = async () => {
    cachedGmailAccessToken = null;
    setGmailConnected(false);
    await signOut(auth);
    setUserProfile(null);
  };

  const getIdToken = async () => {
    if (!auth.currentUser) return null;
    return auth.currentUser.getIdToken();
  };

  const clearGmailAccessToken = () => {
    cachedGmailAccessToken = null;
    setGmailConnected(false);
  };

  const connectGmailSender = async (): Promise<string> => {
    const currentUser = auth.currentUser;
    if (!currentUser) {
      throw new Error('Please sign in before connecting Gmail.');
    }

    const hasGoogleProvider = currentUser.providerData.some(
      (provider) => provider.providerId === 'google.com'
    );

    try {
      const result = hasGoogleProvider
        ? await reauthenticateWithPopup(currentUser, gmailProvider)
        : await linkWithPopup(currentUser, gmailProvider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      if (!credential?.accessToken) {
        throw new Error('Google did not return a Gmail authorization token.');
      }
      cachedGmailAccessToken = credential.accessToken;
      setGmailConnected(true);
      return credential.accessToken;
    } catch (error) {
      const code =
        typeof error === 'object' && error !== null && 'code' in error
          ? String((error as { code: string }).code)
          : '';
      if (code === 'auth/user-mismatch') {
        throw new Error(
          `Please select your signed-in Google account (${currentUser.email || 'matching account'}) to connect Gmail.`
        );
      }
      if (code === 'auth/credential-already-in-use') {
        throw new Error(
          'That Google account is already linked to another login. Sign in with Google on the Login page to send Gmail notifications from that account.'
        );
      }
      throw new Error(formatAuthError(error));
    }
  };

  const getGmailAccessToken = () => cachedGmailAccessToken;

  const needsProfileCompletion = Boolean(authReady && user && !profileLoading && !userProfile);

  return (
    <AuthContext.Provider
      value={{
        user,
        userProfile,
        authReady,
        profileLoading,
        needsProfileCompletion,
        loginWithEmail,
        registerWithEmail,
        loginWithGoogle,
        completeUserProfile,
        updateProfileData,
        resetPassword,
        resendVerificationEmail,
        logout,
        getIdToken,
        gmailConnected,
        connectGmailSender,
        getGmailAccessToken,
        clearGmailAccessToken,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
