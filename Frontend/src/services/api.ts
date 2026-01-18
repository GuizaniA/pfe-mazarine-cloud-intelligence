import axios,{AxiosError} from 'axios' 
import type {InternalAxiosRequestConfig} from 'axios'
import { refreshToken } from '@/services/auth';
import { useAuth } from '@/store/useAuth';
import { toast } from "sonner"

 

const api=axios.create({
    baseURL:import.meta.env.VITE_API_URL,
    withCredentials:true
})





function forceLogout() {
  
  useAuth.setState({ accessToken: null, user: null, profile: null });
  delete api.defaults.headers.common.Authorization;
  window.location.replace('/login');
}

let isRefreshing = false;
let subscribers: Array<(token: string) => void> = [];

function onRefreshed(token: string) {
  subscribers.forEach((callback) => callback(token));
  subscribers = [];
}

function addSubscriber(callback: (token: string) => void) {
  subscribers.push(callback);
}

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {

    const originalRequest = error.config as InternalAxiosRequestConfig & {_retry?: boolean;};
    const url = originalRequest.url || '';

    // DON'T try to refresh if this was a login , refresh , logout or change-password call  
    if (url.includes('/auth/login') || url.includes('/auth/refresh') ||  url.includes('/auth/logout') || url.includes('/auth/change-password') ) {
      if (error.response?.status === 403) {
        const msg =(error.response.data as any)?.error ||"You don’t have permission to perform this action."
        toast.error(msg)
      }
      return Promise.reject(error);
    }


    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;

      if (!isRefreshing) {
        isRefreshing = true;
        try {
          const { accessToken, user } = await refreshToken();
          useAuth.getState().setSession(accessToken, user);
          api.defaults.headers.common.Authorization = `Bearer ${accessToken}`;
          onRefreshed(accessToken);
        } catch {
          forceLogout();
          return Promise.reject(error);
        } finally {
          isRefreshing = false;
        }
      }

      return new Promise((resolve) => {
        addSubscriber((token: string) => {
          if (originalRequest.headers) {
            originalRequest.headers.Authorization = `Bearer ${token}`;
          }
          resolve(api(originalRequest));
        });
      });
    }

    if (error.response?.status === 403) {
       const msg = ((error.response.data as any)?.error || "").toString();
      // If backend reports an inactive/revoked account, force logout silently
      if (/disabled|inactive|deactivated|revoked/i.test(msg)) {
        forceLogout();
        return Promise.reject(error);
      }
      const suppressed =originalRequest?.headers?.["x-suppress-global-toast"] === "1"
      if (!suppressed) {
        let msg = (error.response.data as any)?.error || "You don’t have permission to perform this action."
          toast.error(msg)
      }
    }

    if (error.response) {
      const suppressed = originalRequest?.headers?.["x-suppress-global-toast"] === "1"
      if (!suppressed) {
        const status = error.response.status
        const msg =
          (error.response.data as any)?.error ||
          (status === 400 && "Bad request.") ||
          (status === 404 && "Not found.") ||
          (status === 409 && "Conflict.") ||
          (status === 422 && "Validation failed.") ||
          (status === 429 && "Too many requests.") ||
          "Something went wrong."
        toast.error(msg)
      }
    } else {
      //(network error / CORS / server down)
      const suppressed = originalRequest?.headers?.["x-suppress-global-toast"] === "1"
      if (!suppressed) toast.error("Network error. Please try again.")
    }

    return Promise.reject(error);
  }
);

export default api;
