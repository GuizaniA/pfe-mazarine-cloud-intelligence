
export function inviteUserTemplate({ resetLink, displayName }) {                
    return {
      subject: 'Set up your new account',
      html: `
        <p>Hi ${displayName},</p>
        <p>An account has been created for you on the Mazarine Energy platform.</p>
        <p>Please click <a href="${resetLink}">this link</a> to set your password and get started.</p>
        <p><em>This link will expire in 15 minutes.</em></p>
        <br/>
        <p>If you were not expecting this, you can ignore this email.</p>
        <br/>
        <p>Best regards,<br/>Mazarine Energy Team</p>
      `
    };
  }


  export function passwordResetTemplate({ resetLink,displayName }) {
    return {
      subject: 'Reset Password',
      html: `
        <p>Hello, ${displayName}</p>
        <p>We received a request to reset your password. Click the link below to set a new one:</p>
        <p><a href="${resetLink}">Reset your password</a></p>
        <p>This link will expire in 15 minutes.</p>
        <br/>
        <p>If you didn’t request a reset, you can safely ignore this email.</p>
        <br/>
        <p>Thanks,
      `
    };
  }