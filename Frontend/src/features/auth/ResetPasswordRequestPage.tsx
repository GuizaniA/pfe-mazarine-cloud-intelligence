import type { FormEvent } from "react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {requestPasswordReset} from '@/services/auth'
import AuthLayout from '@/components/AuthLayout';

export default function ResetPasswordRequestPage(){

    const [email,setEmail]=useState('');
    const [error,setError]=useState<string | null> (null);
    const [sent, setSent]       = useState(false);
    const [loading, setLoading] = useState(false);
    const navigate               = useNavigate();

    const handleSubmit =async (e:FormEvent)=>{
        e.preventDefault();
        setError(null);
        
        if (!email) {
            setError('Please enter your email address.');
            return;
        }

        setLoading(true);
        try {
            await requestPasswordReset(email)
            setSent(true)
        } catch (error) {
            setError(error.response?.data?.error ||'Unable to send reset email. Please try again.' );
        }finally{
            setLoading(false)
        }

    }

    return sent ? (
      
      <AuthLayout showImage={true}>
        <div className="flex flex-1 items-center justify-center">
          <div className="w-full max-w-md bg-white rounded-xl shadow-lg p-8 text-center space-y-6">
            <div className="mx-auto bg-sky-100 text-sky-600 rounded-full p-4 w-16 h-16 flex items-center justify-center">
              <svg 
                xmlns="http://www.w3.org/2000/svg" 
                className="h-8 w-8" 
                fill="none" 
                viewBox="0 0 24 24" 
                stroke="currentColor"
              >
                <path 
                  strokeLinecap="round" 
                  strokeLinejoin="round" 
                  strokeWidth={2} 
                  d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" 
                />
              </svg>
            </div>
    
            <h2 className="text-2xl font-bold text-gray-800">
              Check Your Inbox
            </h2>
            
            <p className="text-gray-600">
              We've sent password reset instructions to your email.
              <br />
              If you don't see it, check your spam folder.
            </p>
    
            <div className="pt-4">
              <button
                onClick={() => navigate('/login')}
                className="w-full py-3 px-4 bg-sky-600 text-white rounded-lg hover:bg-sky-700 transition-colors"
              >
                Return to Login
              </button>
              
              <button
                onClick={() => setSent(false)}
                className="mt-3 text-sm text-sky-600 hover:underline"
              >
                Didn't receive email? Try again
              </button>
            </div>
          </div>
        </div>
      </AuthLayout>
    ) : (
      
      <AuthLayout showImage={true} title="Reset your password">
        <div className="w-full space-y-6">
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && <p className="text-red-600 text-center">{error}</p>}
            <div>
              <label className="block text-sm font-medium mb-1">
                Email address
              </label>
              <input 
                type="email" 
                value={email} 
                onChange={e => setEmail(e.target.value)} 
                className="w-full border border-gray-300 rounded-md px-3 py-2 focus:ring-3 focus:ring-sky-500 focus:border-transparent" 
                required
              />
            </div>
            <button 
              type="submit" 
              disabled={loading}
              className="w-full py-2 px-4 bg-sky-600 text-white rounded-md hover:bg-sky-700 disabled:opacity-50 focus:ring-3 focus:ring-sky-500 focus:ring-offset-2"
            >
              {loading ? 'Sending...' : 'Send reset link'}
            </button>
          </form>
          <p className="text-sm text-center">
            <button 
              className="text-sky-600 hover:underline"
              onClick={() => navigate('/login')}
            >
              Back to login
            </button>
          </p>
        </div>
      </AuthLayout>
    );

} 