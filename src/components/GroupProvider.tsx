"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { isPublicAuthPath, normalizeInviteCode } from "@/lib/authUtils";
import type { GroupWithRole, Profile, GroupRole } from "@/lib/types";

const ACTIVE_GROUP_STORAGE_KEY = "fuelfair_active_group_id";
const USER_GROUPS_CACHE_PREFIX = "fuelfair_user_groups_";

const LOCAL_DEFAULT_GROUP: GroupWithRole = {
  id: "local-default",
  name: "My Carpool",
  owner_id: null,
  invite_code: "LOCAL",
  role: "owner",
};

interface GroupContextValue {
  user: User | null;
  profile: Profile | null;
  groups: GroupWithRole[];
  activeGroup: GroupWithRole | null;
  activeGroupId: string | null;
  loading: boolean;
  setActiveGroupId: (groupId: string) => void;
  refreshGroups: () => Promise<GroupWithRole[]>;
  createGroup: (name: string) => Promise<GroupWithRole>;
  joinGroupByCode: (code: string) => Promise<{ id: string; name: string }>;
  signOut: () => Promise<void>;
}

const GroupContext = createContext<GroupContextValue | undefined>(undefined);

function persistActiveGroupId(groupId: string | null) {
  if (typeof window === "undefined") return;
  try {
    if (groupId) {
      localStorage.setItem(ACTIVE_GROUP_STORAGE_KEY, groupId);
      document.cookie = `${ACTIVE_GROUP_STORAGE_KEY}=${encodeURIComponent(
        groupId
      )}; path=/; max-age=31536000; samesite=lax`;
    } else {
      localStorage.removeItem(ACTIVE_GROUP_STORAGE_KEY);
      document.cookie = `${ACTIVE_GROUP_STORAGE_KEY}=; path=/; max-age=0; samesite=lax`;
    }
  } catch {}
}

function readStoredActiveGroupId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return localStorage.getItem(ACTIVE_GROUP_STORAGE_KEY);
  } catch {
    return null;
  }
}

function cacheUserGroups(userId: string, groups: GroupWithRole[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(
      `${USER_GROUPS_CACHE_PREFIX}${userId}`,
      JSON.stringify(groups)
    );
  } catch {}
}

function readCachedUserGroups(userId: string): GroupWithRole[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(`${USER_GROUPS_CACHE_PREFIX}${userId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function GroupProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const configured = isSupabaseConfigured();

  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [groups, setGroups] = useState<GroupWithRole[]>(() =>
    configured ? [] : [LOCAL_DEFAULT_GROUP]
  );
  const [activeGroupId, setActiveGroupIdState] = useState<string | null>(() =>
    configured ? null : LOCAL_DEFAULT_GROUP.id
  );
  const [loading, setLoading] = useState<boolean>(configured);

  const pickActiveGroupId = useCallback(
    (list: GroupWithRole[]): string | null => {
      if (list.length === 0) return null;
      const stored = readStoredActiveGroupId();
      if (stored && list.some((g) => g.id === stored)) {
        return stored;
      }
      return list[0].id;
    },
    []
  );

  const setActiveGroupId = useCallback((groupId: string) => {
    setActiveGroupIdState(groupId);
    persistActiveGroupId(groupId);
  }, []);

  const ensureProfile = useCallback(async (currentUser: User): Promise<Profile | null> => {
    const supabase = createClient();
    if (!supabase) return null;

    const metaName =
      (typeof currentUser.user_metadata?.full_name === "string" &&
        currentUser.user_metadata.full_name.trim()) ||
      (typeof currentUser.user_metadata?.name === "string" &&
        currentUser.user_metadata.name.trim()) ||
      currentUser.email?.split("@")[0] ||
      null;

    const metaAvatar =
      (typeof currentUser.user_metadata?.avatar_url === "string" &&
        currentUser.user_metadata.avatar_url.trim()) ||
      (typeof currentUser.user_metadata?.picture === "string" &&
        currentUser.user_metadata.picture.trim()) ||
      null;

    const { data: existing } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", currentUser.id)
      .maybeSingle();

    if (existing) {
      return existing as Profile;
    }

    const { data: inserted } = await supabase
      .from("profiles")
      .upsert(
        {
          id: currentUser.id,
          full_name: metaName,
          avatar_url: metaAvatar,
        },
        { onConflict: "id" }
      )
      .select()
      .maybeSingle();

    return (inserted as Profile | null) ?? {
      id: currentUser.id,
      full_name: metaName,
      avatar_url: metaAvatar,
    };
  }, []);

  const fetchUserGroups = useCallback(
    async (currentUser: User): Promise<GroupWithRole[]> => {
      const supabase = createClient();
      if (!supabase) return [];

      try {
        const { data, error } = await supabase
          .from("group_members")
          .select(
            "role, joined_at, groups(id, name, owner_id, invite_code, created_at)"
          )
          .eq("user_id", currentUser.id)
          .order("joined_at", { ascending: true });

        if (error) throw error;

        const mapped: GroupWithRole[] = [];
        for (const row of data ?? []) {
          const groupRaw = Array.isArray(row.groups) ? row.groups[0] : row.groups;
          if (!groupRaw) continue;
          mapped.push({
            id: groupRaw.id,
            name: groupRaw.name,
            owner_id: groupRaw.owner_id,
            invite_code: groupRaw.invite_code,
            created_at: groupRaw.created_at,
            role: row.role as GroupRole,
            joined_at: row.joined_at,
          });
        }

        cacheUserGroups(currentUser.id, mapped);
        setGroups(mapped);
        const nextId = pickActiveGroupId(mapped);
        setActiveGroupIdState(nextId);
        persistActiveGroupId(nextId);
        return mapped;
      } catch {
        // Offline / network fallback to cached group memberships
        const cached = readCachedUserGroups(currentUser.id);
        setGroups(cached);
        const nextId = pickActiveGroupId(cached);
        setActiveGroupIdState(nextId);
        return cached;
      }
    },
    [pickActiveGroupId]
  );

  const loadSessionAndGroups = useCallback(async () => {
    const supabase = createClient();
    if (!supabase) {
      setGroups([LOCAL_DEFAULT_GROUP]);
      setActiveGroupIdState(LOCAL_DEFAULT_GROUP.id);
      setLoading(false);
      return;
    }

    try {
      const {
        data: { user: currentUser },
      } = await supabase.auth.getUser();

      setUser(currentUser ?? null);

      if (!currentUser) {
        setProfile(null);
        setGroups([]);
        setActiveGroupIdState(null);
        return;
      }

      const [userProfile] = await Promise.all([
        ensureProfile(currentUser),
        fetchUserGroups(currentUser),
      ]);
      setProfile(userProfile);
    } finally {
      setLoading(false);
    }
  }, [ensureProfile, fetchUserGroups]);

  useEffect(() => {
    if (!configured) return;

    const timer = setTimeout(() => {
      void loadSessionAndGroups();
    }, 0);

    const supabase = createClient();
    if (!supabase) {
      return () => clearTimeout(timer);
    }

    const { data: authListener } = supabase.auth.onAuthStateChange(
      (event, session) => {
        if (event === "SIGNED_OUT") {
          setUser(null);
          setProfile(null);
          setGroups([]);
          setActiveGroupIdState(null);
          setLoading(false);
          return;
        }
        if (
          event === "SIGNED_IN" ||
          event === "TOKEN_REFRESHED" ||
          event === "USER_UPDATED"
        ) {
          if (session?.user) {
            void loadSessionAndGroups();
          }
        }
      }
    );

    return () => {
      clearTimeout(timer);
      authListener.subscription.unsubscribe();
    };
  }, [configured, loadSessionAndGroups]);

  // Redirect authenticated users with 0 groups to /onboarding when visiting app pages
  useEffect(() => {
    if (!configured || loading) return;
    if (isPublicAuthPath(pathname) || pathname === "/onboarding") return;

    if (!user) {
      router.replace("/login");
      return;
    }

    if (groups.length === 0) {
      router.replace("/onboarding");
    }
  }, [configured, loading, pathname, user, groups.length, router]);

  const refreshGroups = useCallback(async (): Promise<GroupWithRole[]> => {
    if (!configured) return [LOCAL_DEFAULT_GROUP];
    const supabase = createClient();
    if (!supabase) return [];
    const {
      data: { user: currentUser },
    } = await supabase.auth.getUser();
    if (!currentUser) return [];
    return fetchUserGroups(currentUser);
  }, [configured, fetchUserGroups]);

  const createGroup = useCallback(
    async (name: string): Promise<GroupWithRole> => {
      const trimmed = name.trim();
      if (!trimmed) {
        throw new Error("Group name is required.");
      }

      const supabase = createClient();
      if (!supabase || !user) {
        throw new Error("You must be signed in to create a group.");
      }

      const ensuredProfile = await ensureProfile(user);

      const { data: createdGroup, error: createError } = await supabase
        .from("groups")
        .insert({ name: trimmed, owner_id: user.id })
        .select()
        .single();

      if (createError || !createdGroup) {
        throw new Error(createError?.message || "Failed to create group.");
      }

      const memberDisplayName =
        ensuredProfile?.full_name ||
        (typeof user.user_metadata?.full_name === "string" &&
          user.user_metadata.full_name.trim()) ||
        user.email?.split("@")[0] ||
        "Owner";

      const { error: memberError } = await supabase.from("members").insert({
        group_id: createdGroup.id,
        user_id: user.id,
        name: memberDisplayName,
        is_car_owner: true,
        is_active: true,
      });

      if (memberError) {
        console.error("Failed to auto-add owner as member:", memberError.message);
      }

      const updated = await fetchUserGroups(user);
      setActiveGroupId(createdGroup.id);

      return (
        updated.find((g) => g.id === createdGroup.id) ?? {
          id: createdGroup.id,
          name: createdGroup.name,
          owner_id: createdGroup.owner_id,
          invite_code: createdGroup.invite_code,
          created_at: createdGroup.created_at,
          role: "owner",
        }
      );
    },
    [user, ensureProfile, fetchUserGroups, setActiveGroupId]
  );

  const joinGroupByCode = useCallback(
    async (code: string): Promise<{ id: string; name: string }> => {
      const normalized = normalizeInviteCode(code);
      if (!normalized) {
        throw new Error("Please enter an invite code.");
      }

      const supabase = createClient();
      if (!supabase || !user) {
        throw new Error("You must be signed in to join a group.");
      }

      await ensureProfile(user);

      const { data, error } = await supabase.rpc("join_group_by_code", {
        code: normalized,
      });

      if (error) {
        throw new Error(error.message || "Invalid invite code.");
      }

      const joined = Array.isArray(data) ? data[0] : data;
      if (!joined?.id) {
        throw new Error("Could not join group. Please verify the invite code.");
      }

      await fetchUserGroups(user);
      setActiveGroupId(joined.id);

      return { id: joined.id, name: joined.name };
    },
    [user, ensureProfile, fetchUserGroups, setActiveGroupId]
  );

  const signOut = useCallback(async () => {
    const supabase = createClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
    setUser(null);
    setProfile(null);
    setGroups([]);
    setActiveGroupIdState(null);
    persistActiveGroupId(null);
    router.push("/login");
    router.refresh();
  }, [router]);

  const activeGroup = useMemo(
    () => groups.find((g) => g.id === activeGroupId) ?? null,
    [groups, activeGroupId]
  );

  const value = useMemo<GroupContextValue>(
    () => ({
      user,
      profile,
      groups,
      activeGroup,
      activeGroupId,
      loading,
      setActiveGroupId,
      refreshGroups,
      createGroup,
      joinGroupByCode,
      signOut,
    }),
    [
      user,
      profile,
      groups,
      activeGroup,
      activeGroupId,
      loading,
      setActiveGroupId,
      refreshGroups,
      createGroup,
      joinGroupByCode,
      signOut,
    ]
  );

  return <GroupContext.Provider value={value}>{children}</GroupContext.Provider>;
}

export function useGroup(): GroupContextValue {
  const ctx = useContext(GroupContext);
  if (!ctx) {
    throw new Error("useGroup must be used within a GroupProvider");
  }
  return ctx;
}
