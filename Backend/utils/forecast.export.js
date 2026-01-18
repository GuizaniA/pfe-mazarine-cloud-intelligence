
import fs from 'fs'
import path from 'path'
import env from '../config/environment.js'
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3'

// Save 3 JSONL files (oil/gas/water) under /forecast-jsonl/<runId>/<wellId>/
// for chronus  we store one series per well per file.
export async function writeDeepARJSONL({wellId,runId,mode,start,targetOil,targetGas,targetWater,dynamic }) {
  
  


  const oilObj = {
    start,
    target: targetOil,
    dynamic_feat: [
      dynamic.hours_ratio,
      dynamic.in_intervention,
    ],
    cat: [wellId], // optional categorical id
  }
  const gasObj = { ...oilObj, target: targetGas }
  const waterObj = { ...oilObj, target: targetWater }

     // upload JSON to S3; else write to local tmp/
     if (String(env.USE_S3_FOR_FORECAST).toLowerCase() === 'true') {
      const s3 = new S3Client({ region: env.AWS_REGION })
      const prefix = `${env.FORECAST_S3_PREFIX.replace(/\/?$/, '/')}${runId}/${String(wellId)}/`
      const oilKey   = `${prefix}oil.jsonl`
      const gasKey   = `${prefix}gas.jsonl`
      const waterKey = `${prefix}water.jsonl`
      await s3.send(new PutObjectCommand({ Bucket: env.S3_BUCKET_NAME, Key: oilKey,   Body: JSON.stringify(oilObj)   + '\n' }))
      await s3.send(new PutObjectCommand({ Bucket: env.S3_BUCKET_NAME, Key: gasKey,   Body: JSON.stringify(gasObj)   + '\n' }))
      await s3.send(new PutObjectCommand({ Bucket: env.S3_BUCKET_NAME, Key: waterKey, Body: JSON.stringify(waterObj) + '\n' }))
      return { storage: 's3', oilKey, gasKey, waterKey }
    }
   
  const outDir = path.resolve(process.cwd(), 'tmp', 'forecast-jsonl', runId, String(wellId))
  await fs.promises.mkdir(outDir, { recursive: true })

    const oilPath   = path.join(outDir, 'oil.jsonl')
    const gasPath   = path.join(outDir, 'gas.jsonl')
    const waterPath = path.join(outDir, 'water.jsonl')
    await fs.promises.writeFile(oilPath,   JSON.stringify(oilObj)   + '\n', { flag: 'w' })
    await fs.promises.writeFile(gasPath,   JSON.stringify(gasObj)   + '\n', { flag: 'w' })
    await fs.promises.writeFile(waterPath, JSON.stringify(waterObj) + '\n', { flag: 'w' })
  return {  storage: 'local',oilPath, gasPath, waterPath }
}
