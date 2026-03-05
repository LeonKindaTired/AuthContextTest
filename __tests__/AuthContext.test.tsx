import { renderHook, waitFor, act } from "@testing-library/react";
import { AuthProvider, useAuth } from "../context/AuthContext";
import { supabaseBrowser } from "../lib/supabase";

jest.mock("../lib/supabase", () => ({
  supabaseBrowser: {
    auth: {
      onAuthStateChange: jest.fn(),
      signOut: jest.fn(),
    },
    from: jest.fn(),
  },
}));

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

const mockInternUser = {
  id: "user-123",
  email: "intern@test.com",
  user_metadata: { user_type: "intern" },
};

const mockCompanyUser = {
  id: "company-123",
  email: "company@test.com",
  user_metadata: { user_type: "company" },
};

const mockInternProfile = {
  id: "user-123",
  email: "intern@test.com",
  first_name: "John",
  last_name: "Doe",
  full_name: "John Doe",
  experience_level: "beginner",
  total_xp: 0,
  current_level: 1,
  xp_to_next_level: 1000,
  current_streak: 0,
  longest_streak: 0,
  last_login_date: null,
  profile_image_url: null,
};

const mockCompanyProfile = {
  id: "company-123",
  email: "company@test.com",
  company_name: "Test Corp",
};

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <AuthProvider>{children}</AuthProvider>
);

describe("AuthContext", () => {
  beforeEach(() => jest.clearAllMocks());

  it("exposes user, session, userProfile, loading, signOut, refreshUser", async () => {
    (supabaseBrowser.auth.onAuthStateChange as jest.Mock).mockImplementation(
      (cb: Function) => {
        cb("INITIAL_SESSION", null);
        return { data: { subscription: { unsubscribe: jest.fn() } } };
      }
    );

    const { result } = renderHook(() => useAuth(), { wrapper });

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current).toHaveProperty("user");
    expect(result.current).toHaveProperty("session");
    expect(result.current).toHaveProperty("userProfile");
    expect(result.current).toHaveProperty("loading");
    expect(result.current).toHaveProperty("signOut");
    expect(result.current).toHaveProperty("refreshUser");
  });

  it("starts with loading true and resolves to false", async () => {
    let triggerAuth: Function;

    (supabaseBrowser.auth.onAuthStateChange as jest.Mock).mockImplementation(
      (cb: Function) => {
        triggerAuth = cb;
        return { data: { subscription: { unsubscribe: jest.fn() } } };
      }
    );

    const { result } = renderHook(() => useAuth(), { wrapper });

    expect(result.current.loading).toBe(true);

    act(() => {
      triggerAuth("INITIAL_SESSION", null);
    });

    await waitFor(() => expect(result.current.loading).toBe(false));
  });

  it("fetches and maps intern userProfile correctly", async () => {
    (supabaseBrowser.auth.onAuthStateChange as jest.Mock).mockImplementation(
      (cb: Function) => {
        cb("SIGNED_IN", { user: mockInternUser });
        return { data: { subscription: { unsubscribe: jest.fn() } } };
      }
    );

    (supabaseBrowser.from as jest.Mock).mockReturnValue({
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      maybeSingle: jest.fn().mockResolvedValue({ data: mockInternProfile }),
    });

    const { result } = renderHook(() => useAuth(), { wrapper });

    await waitFor(() => expect(result.current.userProfile).not.toBeNull());

    expect(result.current.userProfile?.userType).toBe("intern");
    expect(result.current.userProfile?.firstName).toBe("John");
    expect(result.current.userProfile?.email).toBe("intern@test.com");
  });

  it("fetches and maps company userProfile correctly", async () => {
    (supabaseBrowser.auth.onAuthStateChange as jest.Mock).mockImplementation(
      (cb: Function) => {
        cb("SIGNED_IN", { user: mockCompanyUser });
        return { data: { subscription: { unsubscribe: jest.fn() } } };
      }
    );

    (supabaseBrowser.from as jest.Mock).mockReturnValue({
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      maybeSingle: jest.fn().mockResolvedValue({ data: mockCompanyProfile }),
    });

    const { result } = renderHook(() => useAuth(), { wrapper });

    await waitFor(() => expect(result.current.userProfile).not.toBeNull());

    expect(result.current.userProfile?.userType).toBe("company");
    expect(result.current.userProfile?.companyName).toBe("Test Corp");
  });

  it("clears user, session and userProfile on SIGNED_OUT", async () => {
    (supabaseBrowser.auth.onAuthStateChange as jest.Mock).mockImplementation(
      (cb: Function) => {
        cb("SIGNED_OUT", null);
        return { data: { subscription: { unsubscribe: jest.fn() } } };
      }
    );

    const { result } = renderHook(() => useAuth(), { wrapper });

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.user).toBeNull();
    expect(result.current.session).toBeNull();
    expect(result.current.userProfile).toBeNull();
  });

  it("does not use localStorage", async () => {
    const getSpy = jest.spyOn(Storage.prototype, "getItem");
    const setSpy = jest.spyOn(Storage.prototype, "setItem");

    (supabaseBrowser.auth.onAuthStateChange as jest.Mock).mockImplementation(
      (cb: Function) => {
        cb("SIGNED_IN", { user: mockInternUser });
        return { data: { subscription: { unsubscribe: jest.fn() } } };
      }
    );

    (supabaseBrowser.from as jest.Mock).mockReturnValue({
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      maybeSingle: jest.fn().mockResolvedValue({ data: mockInternProfile }),
    });

    renderHook(() => useAuth(), { wrapper });

    await waitFor(() => expect(getSpy).not.toHaveBeenCalled());
    expect(setSpy).not.toHaveBeenCalled();
  });

  it("refreshUser re-fetches the profile", async () => {
    const maybeSingle = jest
      .fn()
      .mockResolvedValue({ data: mockInternProfile });

    (supabaseBrowser.auth.onAuthStateChange as jest.Mock).mockImplementation(
      (cb: Function) => {
        cb("SIGNED_IN", { user: mockInternUser });
        return { data: { subscription: { unsubscribe: jest.fn() } } };
      }
    );

    (supabaseBrowser.from as jest.Mock).mockReturnValue({
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      maybeSingle,
    });

    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.userProfile).not.toBeNull());

    const callsBefore = maybeSingle.mock.calls.length;
    await act(async () => await result.current.refreshUser());

    expect(maybeSingle.mock.calls.length).toBeGreaterThan(callsBefore);
  });
});
