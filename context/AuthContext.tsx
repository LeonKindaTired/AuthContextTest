"use client";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  useRef,
  useCallback,
} from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase";
import { Session, User } from "@supabase/supabase-js";

type UserType = "intern" | "company" | null;
type ExperienceLevel = "beginner" | "intermediate" | "advanced" | "expert";

interface UserProfile {
  id: string;
  email: string;
  userType: UserType;
  firstName?: string;
  lastName?: string;
  fullName?: string;
  companyName?: string;
  experienceLevel?: ExperienceLevel;
  totalXp?: number;
  currentLevel?: number;
  xpToNextLevel?: number;
  currentStreak?: number;
  longestStreak?: number;
  lastLoginDate?: string;
  profile_image_url?: string;
}

interface AuthContextType {
  user: User | null;
  session: Session | null;
  userProfile: UserProfile | null;
  loading: boolean;
  signOut: () => Promise<void>;
  refreshSession: () => Promise<void>;
  refreshUser: () => Promise<void>;
  updateStreak: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  session: null,
  userProfile: null,
  loading: true,
  signOut: async () => {},
  refreshSession: async () => {},
  refreshUser: async () => {},
  updateStreak: async () => {},
});

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};

const PROFILE_CACHE_TTL_MS = 5 * 60 * 1000;

const getCachedProfile = (userId: string): UserProfile | null => {
  try {
    const raw = localStorage.getItem(`profile_${userId}`);
    if (!raw) return null;
    const { profile, cachedAt } = JSON.parse(raw) as {
      profile: UserProfile;
      cachedAt: number;
    };
    if (Date.now() - cachedAt > PROFILE_CACHE_TTL_MS) {
      localStorage.removeItem(`profile_${userId}`);
      return null;
    }
    return profile;
  } catch {
    return null;
  }
};

const setCachedProfile = (userId: string, profile: UserProfile) => {
  try {
    localStorage.setItem(
      `profile_${userId}`,
      JSON.stringify({ profile, cachedAt: Date.now() })
    );
  } catch {}
};

const clearCachedProfile = (userId: string) => {
  try {
    localStorage.removeItem(`profile_${userId}`);
  } catch {}
};

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  const routerRef = useRef(router);
  useEffect(() => {
    routerRef.current = router;
  }, [router]);

  const initializedRef = useRef(false);

  const fetchUserProfile = useCallback(
    async (
      userId: string,
      userType?: UserType,
      retryCount = 0
    ): Promise<UserProfile | null> => {
      try {
        if (userType === "company") {
          const { data, error } = await supabaseBrowser
            .from("companies")
            .select("id, company_name, email")
            .eq("id", userId);
          if (error) console.error("Error fetching company profile:", error);

          if (data?.length) {
            return {
              id: data[0].id,
              email: data[0].email,
              userType: "company",
              companyName: data[0].company_name,
            };
          }

          if (retryCount < 3) {
            await new Promise((r) =>
              setTimeout(r, Math.min(1000 * 2 ** retryCount, 4000))
            );
            return await fetchUserProfile(userId, userType, retryCount + 1);
          }
          return null;
        }

        if (userType === "intern") {
          const { data, error } = await supabaseBrowser
            .from("users")
            .select(
              "id, first_name, last_name, email, full_name, experience_level, total_xp, current_level, xp_to_next_level, current_streak, longest_streak, last_login_date, profile_image_url"
            )
            .eq("id", userId)
            .maybeSingle();

          if (error) console.error("Error fetching intern profile:", error);

          if (data) {
            return mapInternProfile(data);
          }
          return null;
        }

        const [companyRes, userRes] = await Promise.all([
          supabaseBrowser
            .from("companies")
            .select("id, company_name, email")
            .eq("id", userId)
            .maybeSingle(),
          supabaseBrowser
            .from("users")
            .select(
              "id, first_name, last_name, email, full_name, experience_level, total_xp, current_level, xp_to_next_level, current_streak, longest_streak, last_login_date, profile_image_url"
            )
            .eq("id", userId)
            .maybeSingle(),
        ]);

        if (companyRes.data) {
          return {
            id: companyRes.data.id,
            email: companyRes.data.email,
            userType: "company",
            companyName: companyRes.data.company_name,
          };
        }

        if (userRes.data) {
          return mapInternProfile(userRes.data);
        }

        console.warn(`No profile found for user ${userId}`);
        return null;
      } catch (error) {
        console.error("Error in fetchUserProfile:", error);
        return null;
      }
    },
    []
  );

  const updateStreakForUser = useCallback(
    async (userId: string, profileUserType: UserType) => {
      if (profileUserType !== "intern") return;
      try {
        const { data, error } = await supabaseBrowser.rpc(
          "update_user_streak",
          { user_id_param: userId }
        );
        if (error) throw error;

        if (data?.[0]?.is_new_record) console.log("New streak record!");

        if (data?.[0]) {
          setUserProfile((prev) =>
            prev
              ? {
                  ...prev,
                  currentStreak: data[0].current_streak ?? prev.currentStreak,
                  longestStreak: data[0].longest_streak ?? prev.longestStreak,
                }
              : prev
          );
        }
      } catch (error) {
        console.error("Error updating streak:", error);
        clearCachedProfile(userId);
        const profile = await fetchUserProfile(userId, profileUserType);
        if (profile) setUserProfile(profile);
      }
    },
    [fetchUserProfile]
  );

  const updateStreak = useCallback(async () => {
    if (!user || !userProfile || userProfile.userType !== "intern") return;
    await updateStreakForUser(user.id, userProfile.userType);
  }, [user, userProfile, updateStreakForUser]);

  const refreshUser = useCallback(async () => {
    if (!user) return;
    const userType = (user.user_metadata?.user_type as UserType) || undefined;
    clearCachedProfile(user.id);
    const profile = await fetchUserProfile(user.id, userType);
    if (profile) {
      setUserProfile(profile);
      setCachedProfile(user.id, profile);
    }
  }, [user, fetchUserProfile]);

  const signOut = useCallback(async () => {
    try {
      setLoading(true);
      if (user) clearCachedProfile(user.id);
      await supabaseBrowser.auth.signOut();
    } catch (error) {
      console.error("Error signing out:", error);
      if (user) clearCachedProfile(user.id);
      setUser(null);
      setSession(null);
      setUserProfile(null);
      setLoading(false);
    }
  }, [user]);

  const refreshSession = useCallback(async () => {
    try {
      const {
        data: { session: refreshedSession },
        error,
      } = await supabaseBrowser.auth.refreshSession();

      if (error) throw error;

      if (refreshedSession) {
        setSession(refreshedSession);
        setUser(refreshedSession.user);
        const userType =
          (refreshedSession.user.user_metadata?.user_type as UserType) ||
          undefined;
        const profile = await fetchUserProfile(
          refreshedSession.user.id,
          userType
        );
        if (profile) {
          setUserProfile(profile);
          setCachedProfile(refreshedSession.user.id, profile);
        }
      }
    } catch (error) {
      console.error("Error refreshing session:", error);
    }
  }, [fetchUserProfile]);

  useEffect(() => {
    const {
      data: { subscription },
    } = supabaseBrowser.auth.onAuthStateChange(
      async (event, currentSession) => {
        console.log(`[auth] ${event}`, currentSession?.user?.id);

        if (event === "PASSWORD_RECOVERY") {
          setSession(currentSession);
          setUser(currentSession?.user ?? null);
          setLoading(false);
          initializedRef.current = true;
          return;
        }

        if (event === "SIGNED_OUT") {
          setUserProfile(null);
          setUser(null);
          setSession(null);
          setLoading(false);
          initializedRef.current = false;
          routerRef.current.push("/");
          return;
        }

        if (event === "TOKEN_REFRESHED") {
          setSession(currentSession);
          return;
        }

        if (currentSession?.user) {
          const currentUserId = currentSession.user.id;

          setSession(currentSession);
          setUser(currentSession.user);

          const cached = getCachedProfile(currentUserId);
          if (cached) setUserProfile(cached);

          const userType =
            (currentSession.user.user_metadata?.user_type as UserType) ||
            undefined;

          const profile = await fetchUserProfile(currentUserId, userType);

          if (profile) {
            setUserProfile(profile);
            setCachedProfile(currentUserId, profile);

            if (profile.userType === "intern") {
              updateStreakForUser(currentUserId, profile.userType).catch(
                console.error
              );
            }
          } else {
            console.warn("[auth] No profile found for user:", currentUserId);
          }

          initializedRef.current = true;
        } else {
          setSession(null);
          setUser(null);
          setUserProfile(null);
          initializedRef.current = false;
        }

        setLoading(false);
      }
    );

    return () => subscription.unsubscribe();
  }, [fetchUserProfile, updateStreakForUser]);

  const value: AuthContextType = {
    user,
    session,
    userProfile,
    loading,
    signOut,
    refreshSession,
    refreshUser,
    updateStreak,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

function mapInternProfile(data: any): UserProfile {
  return {
    id: data.id,
    email: data.email,
    userType: "intern",
    firstName: data.first_name,
    lastName: data.last_name,
    fullName: data.full_name,
    experienceLevel: data.experience_level as ExperienceLevel,
    totalXp: data.total_xp || 0,
    currentLevel: data.current_level || 1,
    xpToNextLevel: data.xp_to_next_level || 1000,
    currentStreak: data.current_streak || 0,
    longestStreak: data.longest_streak || 0,
    lastLoginDate: data.last_login_date,
    profile_image_url: data.profile_image_url ?? undefined,
  };
}
