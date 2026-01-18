import dotenv from 'dotenv';
dotenv.config();


const env = {

  DATABASE_URL: process.env.DATABASE_URL,

  APP_PORT: process.env.APP_PORT || 9090,
  APP_HOST: process.env.APP_HOST || 'localhost',
  APP_PROTOCOL: process.env.APP_PROTOCOL || 'http',

  JWT_SECRET: process.env.JWT_SECRET,
  JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET,

  ADMIN_EMAIL: process.env.ADMIN_EMAIL,
  EMAIL_USER: process.env.EMAIL_USER,
  EMAIL_PASS: process.env.EMAIL_PASS,

  CORS_ORIGINS: process.env.CORS_ORIGINS,
  EMAIL_PROVIDER: process.env.EMAIL_PROVIDER,     // 'SMTP' (later AWS 'SES')
  SMTP_HOST: process.env.SMTP_HOST,
  SMTP_PORT: Number(process.env.SMTP_PORT || 587),
  SMTP_SECURE: String(process.env.SMTP_SECURE || 'false') === 'true',
  SMTP_USER: process.env.SMTP_USER,
  SMTP_PASS: process.env.SMTP_PASS,
  EMAIL_FROM: process.env.EMAIL_FROM,

  
  
  
  FRONTEND_URL: process.env.FRONTEND_URL,




  SAML_ENTRY_POINT: process.env.SAML_ENTRY_POINT,
  SAML_ISSUER: process.env.SAML_ISSUER,
  SAML_CALLBACK_URL: process.env.SAML_CALLBACK_URL,
  SAML_CERT: process.env.SAML_CERT,
  SAML_SP_PRIVATE_KEY: process.env.SAML_SP_PRIVATE_KEY,


  //AWS Config Vars
  AWS_ACCESS_KEY_ID: process.env.AWS_ACCESS_KEY_ID,
  AWS_SECRET_ACCESS_KEY: process.env.AWS_SECRET_ACCESS_KEY,
  AWS_REGION: process.env.AWS_REGION,

  S3_BUCKET_NAME: process.env.S3_BUCKET_NAME || 'tn-hydrocarbon-accounting',
  S3_PHOTOS_PREFIX: process.env.S3_PHOTOS_PREFIX || 'report_photo/',
  S3_MEASUREMENTS_PREFIX: process.env.S3_MEASUREMENTS_PREFIX || 'measurements/',
  S3_PRESIGN_PUT_TTL: Number(process.env.S3_PRESIGN_PUT_TTL || 300),
  S3_PRESIGN_GET_TTL: Number(process.env.S3_PRESIGN_GET_TTL || 180),
  S3_ALLOWED_IMAGE_TYPES: process.env.S3_ALLOWED_IMAGE_TYPES || 'image/jpeg,image/png,image/webp',

  USE_S3_UPLOADS: process.env.USE_S3_UPLOADS,
  USE_SQS_INGEST: process.env.USE_SQS_INGEST,
  USE_SQS_AGGREGATE: process.env.USE_SQS_AGGREGATE,

  // Internal callbacks & queues
  BACKEND_BASE_URL: process.env.BACKEND_BASE_URL ?? 'http://localhost:9090',
  INTERNAL_TASK_TOKEN: process.env.INTERNAL_TASK_TOKEN,
  INGEST_WEBHOOK_SECRET: process.env.INGEST_WEBHOOK_SECRET,
  INGEST_QUEUE_URL: process.env.INGEST_QUEUE_URL,
  AGGREGATE_FIFO_URL: process.env.AGGREGATE_FIFO_URL,

  // ---- Forecast / SageMaker ----
  USE_S3_FOR_FORECAST: process.env.USE_S3_FOR_FORECAST,               // write JSONL to S3
  FORECAST_S3_PREFIX: process.env.FORECAST_S3_PREFIX || 'forecast-jsonl/',
  ENABLE_SAGEMAKER: process.env.ENABLE_SAGEMAKER,                     // submit SM jobs
  SAGEMAKER_ROLE_ARN: process.env.SAGEMAKER_ROLE_ARN,                 // exec role for SM jobs
  SM_IMAGE_URI: process.env.SM_IMAGE_URI || '',                       // container image (ECR or AWS-provided)
  SM_INSTANCE_TYPE: process.env.SM_INSTANCE_TYPE || 'ml.m5.large',
  SM_VOLUME_GB: Number(process.env.SM_VOLUME_GB || 20),
  SM_OUTPUT_PREFIX: process.env.SM_OUTPUT_PREFIX || 'forecast-output/', // where job writes artifacts




}

export default env