
import type { ReactNode } from "react";

import MazarineLogo from "@/assets/mazarine-logo.png";
import AuthBg from "@/assets/auth-bg.jpg";

interface AuthLayoutProps {
  children: ReactNode;
  title?: string;
  showImage?: boolean;
}

export default function AuthLayout({ 
  children, 
  title,
  showImage = true 
}: AuthLayoutProps) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      {/* Left Column - Form */}
      <div className="flex flex-col p-6 md:p-10">
        {/* Centered Logo & Title - Always centered */}
        <div className="flex flex-col items-center py-4">
          <div className="flex flex-col items-center gap-2">
            <img 
              src={MazarineLogo} 
              alt="Mazarine Energy" 
              className="h-14 w-auto" 
            />
 
          </div>
        </div>
        
        
        <div className="flex flex-1 items-center justify-center">
          {showImage ? (
            <div className="w-full max-w-md bg-white rounded-xl shadow-lg p-6 md:p-8">
              {title && (
                <h1 className="text-3xl font-bold text-center text-sky-600 mb-6">
                  {title}
                </h1>
              )}
              {children}
            </div>
          ) : (
            <div className="w-full max-w-md">
              {title && (
                <h1 className="text-3xl font-bold text-center text-sky-600 mb-8">
                  {title}
                </h1>
              )}
              {children}
            </div>
          )}
        </div>
      </div>
      
      {/* Right Column - Image */}
      {showImage && (
        <div className="relative hidden lg:block">
          <img
            src={AuthBg}
            alt="Oil and Gas Operations"
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-900/90 to-slate-500/50" />
        </div>
      )}
    </div>
  );
}