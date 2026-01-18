import api from '@/services/api'

export interface UserPayload {
    user_id: string;
    roles: string[];
    permissions: string[];
    groups: string[];
    token_version: number;
  }
  
export interface AuthResponse  {
    accessToken: string;
    user: UserPayload;
}


export async function loginLocal(email:string,password:string): Promise<AuthResponse> {
    try {
        const response= await api.post('/auth/login',{email,password})
        return response.data
    } catch (error) {
          console.error(error)
          throw error;
    }
    
}

// refresh
export async function refreshToken() {
    try {
        const response= await api.post('/auth/refresh',{})
        return response.data
        
    } catch (error) {
        console.error(error)
        throw error;
    }

}


//Logout endpoint call

export async function logoutApi() {
    const response=await api.post('/auth/logout',{})
    return response.status
}

//forgotten Password Reset
export async function requestPasswordReset(email: string){
    await api.post('/auth/reset-password', { email })
}


//forgotten Password change
export async function confirmReset(token: string,newPassword: string,newPasswordVerify: string) {
    await api.post('/auth/confirm-reset', { token, newPassword, newPasswordVerify })
}

// Password change for logged in users
export async function changePassword( currentPassword: string,newPassword: string,newPasswordVerify: string){
    try {
        await api.post('/auth/change-password', { currentPassword, newPassword, newPasswordVerify })
    } catch (error) {
        console.error(error)
        throw error;
    }
    
     
  }