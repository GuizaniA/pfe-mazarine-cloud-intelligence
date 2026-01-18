import React,{ useEffect,useState } from "react"
import { Outlet,useNavigate,Navigate } from "react-router-dom"
import {useAuth} from '@/store/useAuth'
import {SidebarProvider, SidebarInset, SidebarTrigger,} from "@/components/ui/sidebar"
import { AppSidebar } from "@/components/app-sidebar"
import {TopBar} from "@/components/TopBar"
import { Toaster } from '@/components/ui/sonner' 

type Module = { path: string; anyOf: string[] };

const modules:Module[] = [
  { path: '/dashboard', anyOf: ['field.read', 'well.read'] },
  { path: '/fields',    anyOf: ['field.read'] },
  { path: '/wells',     anyOf: ['well.read'] },
  { path: '/measurements', anyOf: ['measurement.read','uploadRecord.read'] },
  
  { path: '/production', anyOf: ['productionRecord.read','forecastResult.read'] },
  { path: '/forecasts', anyOf: ['productionRecord.read','forecastResult.read'] },
  { path: '/interventions', anyOf: ['intervention.read'] },
  { path: '/separator-stages', anyOf: ['separatorStage.read'] },
  { path: "/users",         anyOf: ["user.read"] },
  { path: "/roles",         anyOf: ["role.read"] },
  { path: "/groups",        anyOf: ["group.read"] },
  { path: "/permissions",   anyOf: ["permission.read"] },

];

 // Helper to pick first permitted route
function pickLanding(permissions: string[]): string {
  for (const m of modules) {
    if (m.anyOf.some((p) => permissions.includes(p))) {
      return m.path;
    }
  }
  return '/no-access';
}

export default function ProtectedLayout() {
    const navigate = useNavigate();
    const { accessToken, user, tryRefresh } = useAuth();
    const [loading, setLoading] = useState(true);


    useEffect(() => {
      let mounted = true;
      async function init() {

        const publicRoutes = ['/login', '/reset-password', '/reset-password-request'];
        if (publicRoutes.includes(location.pathname)) {
          setLoading(false);
          return;
        }

        if (!accessToken) {
          const ok = await tryRefresh();
          if (!ok) {
            if(mounted){
              setLoading(false);
              navigate('/login', { replace: true });
            }
           
            return;
          }
        }
        setLoading(false);
      }
      init();
    }, [accessToken, tryRefresh, navigate, location.pathname]);
    
    if (loading) {
      return (
        <div className="h-screen flex items-center justify-center">
          Loading…
        </div>
      );
    }

    if (!accessToken) {
      return <Navigate to="/login" replace />;
    }
  

    if (window.location.pathname === '/') {
        const landing = pickLanding(user!.permissions);
        return <Navigate to={landing} replace />;
      }
    
      return (                                                                  
        <SidebarProvider>
          <AppSidebar />                                       
    
          <SidebarInset>
            <header className="flex h-16 items-center px-4  gap-2 bg-[var(--header-bg)] border-b border-[var(--header-border)] transition-colors duration-200">
              
                <SidebarTrigger className="-ml-1" />
                <TopBar />
             
            </header>
    
            <main className="relative flex-1 min-h-[100svh] overflow-visible p-4">
              <Outlet />                                                      
            </main>
            <Toaster richColors position="top-center" closeButton />
          </SidebarInset>
        </SidebarProvider>
      )
    

}

