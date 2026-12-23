"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import {
  fetchProfile,
  needsOnboarding,
  profileStore,
} from "../services/profile-service";
import type { UserProfile } from "../types/api-client";
import { useWalletStatus } from "./useWalletStatus";

export interface UseProfileResult {
  profile: UserProfile | null;
  isLoading: boolean;
  /** The connected wallet has no profile yet and must complete onboarding. */
  needsOnboarding: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}

/**
 * Live view of the connected wallet's profile.
 *
 * Subscribes to the shared profileStore, so any surface that saves a profile
 * updates every other surface at once — the sidebar name changes the moment
 * the profile page saves, with no reload and no per-component fetching.
 */
export function useProfile(): UseProfileResult {
  const wallet = useWalletStatus();
  const [storedProfile, setStoredProfile] = useState<UserProfile | null>(() =>
    profileStore.selectProfile() ?? null,
  );
  const [fetchedProfile, setFetchedProfile] = useState<{
    walletAddress: string;
    profile: UserProfile;
  } | null>(null);
  const [loadingAddress, setLoadingAddress] = useState<string | null>(null);
  const [completedAddress, setCompletedAddress] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<{
    address: string;
    message: string;
  } | null>(null);
  const requestGeneration = useRef(0);

  // One subscription to the shared store keeps this in sync with writes made
  // anywhere else in the app.
  useEffect(() => {
    return profileStore.subscribe(() => {
      setStoredProfile(profileStore.selectProfile() ?? null);
    });
  }, []);

  const address = wallet.address;
  const isConnected = wallet.capabilities.isConnected;
  const activeWallet = useRef({ address, isConnected });
  activeWallet.current = { address, isConnected };

  useEffect(
    () => () => {
      requestGeneration.current += 1;
    },
    [],
  );

  const load = useCallback(async () => {
    const requestId = ++requestGeneration.current;
    if (!isConnected || !address) {
      profileStore.dispatch({ type: "PROFILE_CLEAR" });
      setFetchedProfile(null);
      setLoadingAddress(null);
      setCompletedAddress(null);
      setLoadError(null);
      return;
    }

    if (profileStore.selectProfile()?.address !== address) {
      profileStore.dispatch({ type: "PROFILE_CLEAR" });
    }
    setLoadingAddress(address);
    setLoadError(null);

    const isCurrent = () =>
      requestGeneration.current === requestId &&
      activeWallet.current.isConnected &&
      activeWallet.current.address === address;
    const lookup = await fetchProfile(address, isCurrent);
    if (!isCurrent()) return;

    if (lookup.status === "found") {
      setFetchedProfile({ walletAddress: address, profile: lookup.profile });
    } else if (lookup.status === "not-found") {
      setFetchedProfile(null);
    } else {
      setLoadError({ address, message: lookup.message });
    }
    setLoadingAddress(null);
    setCompletedAddress(address);
  }, [isConnected, address]);

  useEffect(() => {
    void load();
  }, [load]);

  const profile = !isConnected
    ? null
    : storedProfile?.address === address
      ? storedProfile
      : fetchedProfile?.walletAddress === address
        ? fetchedProfile.profile
        : null;
  const isLoading =
    isConnected &&
    !!address &&
    (loadingAddress === address || completedAddress !== address);
  const error =
    isConnected && loadError?.address === address ? loadError.message : null;

  return {
    profile,
    isLoading,
    // Only meaningful once a wallet is actually connected — a disconnected
    // visitor is not "un-onboarded", they simply have no wallet yet.
    needsOnboarding:
      isConnected && !isLoading && !error && needsOnboarding(profile),
    error,
    refresh: load,
  };
}

export default useProfile;
