import {  useState } from 'react';
import type { FormEvent } from 'react';
import { useNavigate }      from 'react-router-dom';
import { useAuth }          from '@/store/useAuth';
import AuthLayout from '@/components/AuthLayout';
import JumpcloudLogo from '@/assets/jumpcloud-logo.png';

export default function LoginPage() {
  const [email, setEmail]       = useState('');
  const [password, setPassword] = useState('');
  const [error, setError]       = useState<string | null>(null);
  const [loading, setLoading]   = useState(false);
  const navigate                 = useNavigate();
  const login                     = useAuth((s) => s.login);

  const handleSubmit = async (e: FormEvent) => {

    e.preventDefault();
    setError(null);

    if (!email || !password) {
      setError('Email and password are required.');
      return;
    }

    setLoading(true);

    try {
      await login(email, password);
      navigate('/dashboard', { replace: true });
    } catch (error:any) {
     setError(error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout title="Sign in to your account using:">
      <div className="space-y-6">
        <button 
          className="w-full py-2 px-4 inline-flex justify-center items-center gap-x-2 text-sm font-medium rounded-lg border border-gray-300 bg-white text-gray-800 hover:bg-gray-50"
          onClick={() => (window.location.href = `${import.meta.env.VITE_API_URL}/auth/sso`)}
        >
          <img 
            src={JumpcloudLogo} 
            alt="JumpCloud" 
            className="h-6 w-9 " 
          />
          Login with JumpCloud
        </button>

        <div className="flex items-center">
          <hr className="flex-grow border-gray-300" />
          <span className="px-2 text-gray-500">or sign in using</span>
          <hr className="flex-grow border-gray-300" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && <p className="text-red-600 text-center">{error}</p>}
          
          <div>
            <label className="block text-sm font-medium mb-1">Email</label>
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              className="w-full border border-gray-300 rounded-md px-3 py-2 focus:ring-3 focus:ring-sky-500 focus:border-transparent"
              required
            />
          </div>
          
          <div>
            <label className="block text-sm font-medium mb-1">Password</label>
            <input
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              className="w-full border border-gray-300 rounded-md px-3 py-2 focus:ring-3 focus:ring-sky-500 focus:border-transparent"
              required
            />
            <div className="text-right mt-2">
              <button
                type="button"
                className="text-sm text-sky-600 hover:underline"
                onClick={() => navigate('/reset-password-request')}
              >
                Forgot password?
              </button>
            </div>
          </div>
          
          <button
            type="submit"
            disabled={loading}
            className="w-full py-2 px-4 bg-sky-600 text-white rounded-md hover:bg-sky-700 disabled:opacity-50 focus:ring-2 focus:ring-sky-500 focus:ring-offset-2"
          >
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>
        
        <p className="text-center text-sm text-gray-600">
          Don't have an account?{' '}
          <button
            className="text-sky-600 hover:underline"
            onClick={() => console.log('Contact admin')}
          >
            Contact administrator
          </button>
        </p>
      </div>
    </AuthLayout>
  );

}
