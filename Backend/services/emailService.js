import nodemailer from 'nodemailer';
import ENV from '../config/environment.js'; 

const transporter = nodemailer.createTransport({
  service: 'gmail', 
  auth: {
    user: ENV.EMAIL_USER,
    pass: ENV.EMAIL_PASS,
  },
});

export async function sendEmail({ to, subject, html }) {
  try {
    const info = await transporter.sendMail({
      from: `"No Reply" <${ENV.EMAIL_USER}>`,
      to,
      subject,
      html,
    });

    console.log('Email sent:', info.messageId);
  } catch (error) {
    console.error('Email sending failed:', error);
    throw error;
  }
}
