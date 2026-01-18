import { create } from 'zustand';
import type { AuthResponse,UserPayload } from '@/services/auth';
import { loginLocal,refreshToken,logoutApi } from '@/services/auth';
import api from '@/services/api';
import {getCurrentUser} from '@/services/user'
import type {UserProfile} from '@/services/user'


interface AuthState {
  accessToken: string | null;
  user: AuthResponse['user'] | null;
  profile:     UserProfile   | null
}

interface AuthActions {
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  tryRefresh:()=>Promise <boolean>
  setSession: (token: string, user: UserPayload) => void;
  setProfile:  (profile: UserProfile) => void
}

export const useAuth = create<AuthState & AuthActions>((set,get) => ({
  accessToken: null,
  user: null,
  profile:     null,

  setSession:async (accessToken,user)=>{
    set({accessToken,user});
    api.defaults.headers.common.Authorization = `Bearer ${accessToken}`;
  },

   setProfile: (profile) => {
       set({ profile })
     },

  login: async (email, password) => {

    try {
      const { accessToken, user } = await loginLocal(email, password);
      get().setSession(accessToken, user);
      const profile = await getCurrentUser()
      get().setProfile(profile)
   
      
    } catch (error:any) {
      const msg = error.response?.data?.error || 'Login failed';
      console.error('Login failed:', msg);
      throw new Error(msg);
      
    }
  },

  tryRefresh: async () => {
    try {
      const { accessToken, user } = await refreshToken();
      get().setSession(accessToken, user);
      const profile = await getCurrentUser()
      get().setProfile(profile)
    
      return true;
    } catch {
      return false;
    }
  },

  logout: () => {
    logoutApi().finally(() => {
      set({ accessToken: null, user: null, profile:null });
      delete api.defaults.headers.common.Authorization;
      window.location.href = '/login';
    });
  },

}));
