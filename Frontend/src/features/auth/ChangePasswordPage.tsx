import type { FormEvent } from "react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {changePassword} from '@/services/auth'
import AuthLayout from '@/components/AuthLayout';
import PasswordStrength from '@/components/PasswordStrength';

// ⭐ NEW: same rules as PasswordStrength
function meetsAllRequirements(p: string) {
  return (
    p.length >= 8 &&
    /[a-z]/.test(p) &&
    /[A-Z]/.test(p) &&
    /[0-9]/.test(p) &&
    /[^A-Za-z0-9]/.test(p)
  )
}

export default function ChangePasswordPage(){

    const navigate = useNavigate();
    const [currentPassword, setCurrentPassword]   = useState('');
    const [newPassword, setNewPassword]           = useState('');
    const [newPasswordVerify, setNewPasswordVerify] = useState('');
    const [error, setError]                       = useState<string | null>(null);
    const [loading, setLoading]                   = useState(false);
    const [success, setSuccess]                   = useState(false);

  
    const isStrong = meetsAllRequirements(newPassword)
    const isMatch  = newPassword && newPassword === newPasswordVerify

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        setError(null);
        if (!currentPassword || !newPassword || !newPasswordVerify) {
          setError('All fields are required.');
          return;
        }
        if (!isMatch) {
          setError('New passwords do not match.');
          return;
        }
        
        if (!isStrong) {
          setError('Password must be at least 8 characters and include lowercase, uppercase, number, and special character.');
          return;
        }

        setLoading(true);
        try {
          await changePassword(currentPassword, newPassword, newPasswordVerify);
          setSuccess(true);
        } catch (err: any) {
          setError(err?.response?.data?.error || 'Could not change password.');
        } finally {
          setLoading(false);
        }
      };

      if (success) {
        return (
          <AuthLayout showImage={true}>
            <div className="max-w-md text-center space-y-4">
              <h2 className="text-2xl font-semibold">Password Changed</h2>
              <p className="text-gray-600">Your password has been updated successfully.</p>
              <button
                className="mt-2 text-sky-600 hover:underline"
                onClick={() => navigate('/')}
              >
                Return to Dashboard
              </button>
            </div>
          </AuthLayout>
        );
      }

      return (
        <AuthLayout title="Change Password">
          <div className="w-full space-y-6">
            {error && <p className="text-red-600 text-center">{error}</p>}
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">Current Password</label>
                <input
                  type="password"
                  value={currentPassword}
                  onChange={e => setCurrentPassword(e.target.value)}
                  className="w-full border border-gray-300 rounded-md px-3 py-2 focus:ring-3 focus:ring-sky-500 focus:border-transparent"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">New Password</label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={e => setNewPassword(e.target.value)}
                  className="w-full border border-gray-300 rounded-md px-3 py-2 focus:ring-3 focus:ring-sky-500 focus:border-transparent"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">
                  Confirm New Password
                </label>
                <input
                  type="password"
                  value={newPasswordVerify}
                  onChange={e => setNewPasswordVerify(e.target.value)}
                  className="w-full border border-gray-300 rounded-md px-3 py-2 focus:ring-3 focus:ring-sky-500 focus:border-transparent"
                  required
                />
              </div>

              <PasswordStrength password={newPassword} />

              <button
                type="submit"
               
                disabled={loading || !isStrong || !isMatch}
                className="w-full py-2 px-4 bg-sky-600 text-white rounded-md hover:bg-sky-700 disabled:opacity-50 focus:ring-3 focus:ring-sky-500 focus:ring-offset-2"
              >
                {loading ? 'Saving...' : 'Change Password'}
              </button>
            </form>
          </div>
        </AuthLayout>
      );

}
