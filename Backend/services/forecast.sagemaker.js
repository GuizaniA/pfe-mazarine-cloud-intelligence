
import env from '../config/environment.js'
import { SageMakerClient, CreateProcessingJobCommand } from '@aws-sdk/client-sagemaker'

export async function submitProcessingJob({ runId , horizonDays}) {

  if (String(env.ENABLE_SAGEMAKER).toLowerCase() !== 'true') {
    return { submitted: false, reason: 'ENABLE_SAGEMAKER is not true' }
  }
  if (!env.SAGEMAKER_ROLE_ARN || !env.SM_IMAGE_URI) {
    throw new Error('Missing SAGEMAKER_ROLE_ARN or SM_IMAGE_URI')
  }

  const client = new SageMakerClient({ region: env.AWS_REGION })
  const inputPrefix  = `${env.FORECAST_S3_PREFIX.replace(/\/?$/, '/')}${runId}/`
  const outputPrefix = `${env.SM_OUTPUT_PREFIX.replace(/\/?$/, '/')}${runId}/`

  const jobName = `forecast-proc-${runId}`

  const params = {
    ProcessingJobName: jobName,
    RoleArn: env.SAGEMAKER_ROLE_ARN,
    ProcessingResources: {
      ClusterConfig: {
        InstanceCount: 1,
        InstanceType: env.SM_INSTANCE_TYPE,
        VolumeSizeInGB: Math.max(Number(env.SM_VOLUME_GB || 40), 80),
      },
    },
    AppSpecification: {
      ImageUri: env.SM_IMAGE_URI, 
      ContainerEntrypoint: ['bash','-lc'],
      ContainerArguments: ['bash /opt/ml/processing/input/code/run.sh']
    },
    ProcessingInputs: [
      {
        InputName: 'jsonl',
        S3Input: {
          S3Uri: `s3://${env.S3_BUCKET_NAME}/${inputPrefix}`, 
          LocalPath: `/opt/ml/processing/input/${runId}`, 
          S3DataType: 'S3Prefix',
          S3InputMode: 'File',
        },
      },
      {
        InputName: 'code',
        S3Input: {
          S3Uri: `s3://${env.S3_BUCKET_NAME}/forecast-code/latest/`,  
          LocalPath: '/opt/ml/processing/input/code',
          S3DataType: 'S3Prefix',
          S3InputMode: 'File'
        },
      },

    ],

    ProcessingOutputConfig: {
      Outputs: [
        {
          OutputName: 'results',
          S3Output: {
            S3Uri: `s3://${env.S3_BUCKET_NAME}/${outputPrefix}`,
            LocalPath: '/opt/ml/processing/output',
            S3UploadMode: 'EndOfJob',
          },
        },
      ],
    },
    Environment: {
      RUN_ID: runId,
      HORIZON_DAYS: String(horizonDays),
      TIMEZONE: 'Africa/Tunis'
    },
  }

  await client.send(new CreateProcessingJobCommand(params))
  return { submitted: true, jobName, inputPrefix, outputPrefix }
}
