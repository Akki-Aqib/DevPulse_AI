import { create } from "zustand";
import { mockApi } from "./mockApi";

export interface User {
  id:             string;
  fullName:       string;
  username:       string;
  email:          string | null;
  avatarUrl:      string | null;
  githubUsername:  string | null;
  githubToken:    string | null;
  createdAt:      string;
}

interface AuthState {
  user:         User | null;
  accessToken:  string | null;
  isLoading:    boolean;
  isHydrated:   boolean;

  signUp:                  (fullName: string, email: string, password: string) => Promise<User>;
  connectGitHub:           (username: string, token?: string) => Promise<User | null>;
  loginWithCredentials:    (email: string, password: string) => Promise<User | null>;
  setTokenAndFetchUser:    (token: string) => Promise<void>;
  refresh:                 () => Promise<boolean>;
  logout:                  () => Promise<void>;
  clear:                   () => void;
}

export const useAuth = create<AuthState>((set) => ({
  user:        null,
  accessToken: null,
  isLoading:   false,
  isHydrated:  false,

  signUp: async (fullName: string, email: string, password: string): Promise<User> => {
    set({ isLoading: true });
    // Simulate network delay
    await new Promise(r => setTimeout(r, 500));
    const user = mockApi.signUp(fullName, email, password);
    set({ user, accessToken: 'session_token', isLoading: false, isHydrated: true });
    return user;
  },

  connectGitHub: async (username: string, token?: string): Promise<User | null> => {
    set({ isLoading: true });
    await new Promise(r => setTimeout(r, 500));
    const user = mockApi.connectGitHub(username, token);
    if (user) {
      set({ user, isLoading: false });
    } else {
      set({ isLoading: false });
    }
    return user;
  },

  loginWithCredentials: async (email: string, password: string): Promise<User | null> => {
    set({ isLoading: true });
    await new Promise(r => setTimeout(r, 500));
    const user = mockApi.loginWithCredentials(email, password);
    if (user) {
      set({ user, accessToken: 'session_token', isLoading: false, isHydrated: true });
    } else {
      set({ isLoading: false });
    }
    return user;
  },

  setTokenAndFetchUser: async (token: string) => {
    const user = mockApi.login();
    if (user) {
      set({ user, accessToken: token || 'session_token', isLoading: false, isHydrated: true });
    } else {
      set({ user: null, accessToken: null, isLoading: false, isHydrated: true });
    }
  },

  refresh: async (): Promise<boolean> => {
    if (mockApi.isLoggedIn()) {
      const user = mockApi.getUser();
      if (user) {
        set({ user, accessToken: 'session_token', isHydrated: true });
        return true;
      }
    }
    set({ isHydrated: true });
    return false;
  },

  logout: async () => {
    mockApi.logout();
    set({ user: null, accessToken: null, isHydrated: true });
  },

  clear: () => set({ user: null, accessToken: null, isHydrated: true }),
}));