import db from "../utils/db.js";
import {parseAndStoreMeasurements,parseAndStoreMeasurementsFromS3} from '../services/measurement.service.js'
import crypto from 'crypto'
import ENV from '../config/environment.js'
import { S3Client, PutObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";
import { SQSClient, SendMessageCommand } from "@aws-sdk/client-sqs";

// import AWS from 'aws-sdk'
const s3  = new S3Client({
   region: ENV.AWS_REGION 
  });
const sqs = new SQSClient({ 
  region: ENV.AWS_REGION
 });





function sanitizeName(name) {
  return String(name || "file").replace(/[^\w.\-]/g, "_");
}

function buildUploadsKey(prefix, checksum, originalName, now = new Date()) {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${prefix}${y}/${m}/${d}/${checksum}_${sanitizeName(originalName)}`;
}

async function queueIngest({ uploadId, s3Key, checksum, userId }) {
  if (!ENV.INGEST_QUEUE_URL) throw new Error("INGEST_QUEUE_URL is not set");
  const message = {
    uploadId,
    s3Key,   
    checksum,
    userId,
    enqueuedAt: new Date().toISOString(),
  };
  const cmd = new SendMessageCommand({
    QueueUrl: ENV.INGEST_QUEUE_URL,
    MessageBody: JSON.stringify(message),
  });
  await sqs.send(cmd);
}




//upload single file :upload->parse->UI visaulization+update->persist and send file to S3
export async function uploadFile(req, res, next){

    try {

      /* Synchronized upload file :No queu     

        if(!req.file || !req.file.buffer){
            return res.status(400).json({ error: 'No file provided.' })
        }
        const { buffer, mimetype, originalname } = req.file
        const userId = req.user.user_id
    
        const checksum=crypto.createHash('sha256').update(buffer).digest('hex')
        const prefix = ENV.S3_MEASUREMENTS_PREFIX || "uploads/"
    
        //upload to S3
        const key = buildUploadsKey(prefix, checksum, originalname);
        await s3.send(
          new PutObjectCommand({
            Bucket: ENV.S3_BUCKET_NAME,
            Key: key,
            Body: buffer,
            ContentType: mimetype,
          })
        );

       let upload
       try {
         upload=await db.Connection.uploadRecord.create({
          data:{
              user_id:userId,
              file_name:originalname,
              s3_key:key,
              checksum:checksum
          }
      })
    
       } catch (error) {
       
        if (error.code === 'P2002' && Array.isArray(error.meta?.target) && error.meta.target.includes('checksum')) {
          const existing = await db.Connection.uploadRecord.findUnique({
          where: { checksum },
          include: { _count: { select: { measurements: true } } }
        })
        const { insertedCount, measurementIds }= await parseAndStoreMeasurements(buffer,existing.upload_id,userId)
        //console.log(insertedCount)
        return res.status(201).json({uploadId: existing.upload_id,checksum,measurementCount: insertedCount,measurementIds})
       } 
       throw error
      
      }

    const { insertedCount, measurementIds }= await parseAndStoreMeasurements(buffer,upload.upload_id,userId)

    return res.status(201).json({uploadId: upload.upload_id,checksum,measurementCount: insertedCount,measurementIds})

  */

  
    /* async upload with SQS and Prisma   */
    
    const file = req.file;

    if (!file) return res.status(400).json({ error: "No file provided!" });

    const { buffer, mimetype, originalname } = file;
    const userId = req.user.user_id;

    //  checksum 
    const checksum = crypto.createHash("sha256").update(buffer).digest("hex");
    const prefix = ENV.S3_MEASUREMENTS_PREFIX || "uploads/";

    // Check if file checksum already in DB
    const existing = await db.Connection.uploadRecord.findUnique({ where: { checksum } });
    if (existing) {
      // Re-queue processing and return 202
      await queueIngest({
        uploadId: existing.upload_id,
        s3Key: existing.s3_key,
        checksum,
        userId,
      });
      return res.status(202).json({
        uploadId: existing.upload_id,
        checksum,
        status: "QUEUED_RETRY",
      });
    }

    
    //  Upload csv file to S3
    const key = buildUploadsKey(prefix, checksum, originalname);
    await s3.send(
      new PutObjectCommand({
        Bucket: ENV.S3_BUCKET_NAME,
        Key: key,
        Body: buffer,
        ContentType: mimetype,
      })
    );

    // 3) create UploadRecord 
    const upload = await db.Connection.uploadRecord.create({
      data: {
        user:{connect:{user_id:userId}},
     
        file_name: originalname,
        checksum,
        s3_key: key,
        
      },
      select: { upload_id: true, s3_key: true, checksum: true },
    });

    // 4) queue ingest & return 202 
    await queueIngest({
      uploadId: upload.upload_id,
      s3Key: upload.s3_key,    
      checksum,
      userId,
    });
    return res.status(202).json({
      uploadId: upload.upload_id,
      checksum,
      status: "QUEUED",
    });



    } catch (error) {
        console.error('uploadFile error:', error)
        return next(error)  
    }
      

}

//upload multiple files :Immediately parse & persist measurements
export async function uploadFiles(req, res, next) {
  try {

    /* Synchronized upload file :No queu  
    if (!Array.isArray(req.files) || req.files.length === 0) {
      return res.status(400).json({ error: 'No files provided.' });
    }

    const results = [];
    for (const file of req.files) {
      const { buffer, mimetype, originalname } = file;
      const checksum = crypto.createHash('sha256').update(buffer).digest('hex');

        //upload to S3
        let s3Key = ''
        
        if (ENV.S3_BUCKET_NAME && ENV.AWS_ACCESS_KEY_ID) {
          // const key = `uploads/${Date.now()}_${originalname}`
          // await s3.putObject({
          //   Bucket: env.S3_BUCKET_NAME,
          //   Key: key,
          //   Body: buffer,
          // }).promise()
          // s3Key = key
          
        }

      // Create the UploadRecord
      const upload = await db.Connection.uploadRecord.create({
        data: {
          user_id:   req.user.user_id,
          file_name: originalname,
          s3_key: s3Key,      
          checksum:checksum,
        },
      });

      //  Immediately parse & persist measurements (ambient_temp will be null)
      const { insertedCount, measurementIds }  = await parseAndStoreMeasurements(buffer, upload.upload_id,req.user.user_id);

      results.push({
        uploadId:         upload.upload_id,
        fileName:         originalname,
        measurementCount: insertedCount,
        measurementIds
      });


    }

    return res.status(201).json(results);
   */


    /*async upload with SQS and Prisma*/
    const files = req.files || [];
    const userId = req.user.user_id;
    const prefix = ENV.S3_MEASUREMENTS_PREFIX || "uploads/";
    const results = [];

    for (const f of files) {
      const checksum = crypto.createHash("sha256").update(f.buffer).digest("hex");
      const existing = await db.Connection.uploadRecord.findUnique({ where: { checksum } });
      if (existing) {
        await queueIngest({
          uploadId: existing.upload_id,
          s3Key: existing.s3_key,
          checksum,
          userId,
        });
        results.push({ uploadId: existing.upload_id, checksum, status: "QUEUED_RETRY" });
        continue;
      }

      const key = buildUploadsKey(prefix, checksum, f.originalname);
      await s3.send(
        new PutObjectCommand({
          Bucket: ENV.S3_BUCKET_NAME,
          Key: key,
          Body: f.buffer,
          ContentType: f.mimetype,
        })
      );
      const upload = await db.Connection.uploadRecord.create({
        data: {
          user:{connect:{user_id:userId}},
          file_name: f.originalname,
          checksum,
          s3_key: key,
          
        },
        select: { upload_id: true, s3_key: true, checksum: true },
      });
      await queueIngest({
        uploadId: upload.upload_id,
        s3Key: upload.s3_key,
        checksum,
        userId,
      });
      results.push({ uploadId: upload.upload_id, checksum, status: "QUEUED" });
    }
    return res.status(202).json({ results });



  } catch (error) {
    console.error('uploadFile error:', error)
    return next(error)  
  }
}



//get all uploads
export async function listUploads(req,res) {

    try {

        const uploads = await db.Connection.uploadRecord.findMany({
            orderBy:{upload_at:"desc"},
            select:{
                file_name:true,
                upload_at:true,
                checksum:true

            }
        })

        return res.json(uploads)
        
    } catch (error) {
        console.error('listUploads error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
    
}

//get upload by id
export async function getUpload(req,res) {

    const{uploadId}=req.params

    try {
        const upload = await db.Connection.uploadRecord.findUnique({
            where: { upload_id: uploadId },
            include: {
              measurements: {
                orderBy: { timestamp: 'asc' },
                select: {
                  measurement_id: true,
                  stage_id:       true,
                  timestamp:      true,
                  pressure:       true,
                  temperature:    true,
                  oil_flow:       true,
                  water_flow:     true,
                  gas_rate_Sm3:   true,
                  gas_rate_SCF:   true,
                  pressure_psig:  true,
                  temp_f:         true,
                  oil_rate:       true,
                  water_rate:     true,
                  ambient_temp_f: true,
                }
              }
            }
          })
          if (!upload) {
            return res.status(404).json({ error: 'Upload not found' })
          }
    
          return res.json(upload)
            
    } catch (error) {
        console.error('getUpload error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
    
}

//single upload delete from DB+delete From S3
export async function deleteUpload(req, res, next) {
    try {
      const { uploadId } = req.params
  
      // first, fetch to get s3_key and owner
      const upload = await db.Connection.uploadRecord.findUnique({
        where: { upload_id: uploadId },
        select: { user_id: true, s3_key: true },
      })
      if (!upload) {
        return res.status(404).json({ error: 'Upload not found' })
      }

      // delete DB record (cascade on measurements)
      await db.Connection.uploadRecord.delete({
        where: { upload_id: uploadId }
      })
  
      // delete from S3 :
      // if (upload.s3_key) {
      //   await s3.deleteObject({
      //     Bucket: env.S3_BUCKET_NAME,
      //     Key: upload.s3_key
      //   }).promise()
      // }
  
      return res.status(204).end()
    } catch (error) {
      console.error('deleteUpload error:', error)
      res.status(500).json({ error: 'Internal server error' });
    }
  }




  //Lambda calls this function to digest the CSV freeing the FE
  export async function processUpload(req, res) {
    try {
      const { uploadId } = req.params;
      const upload = await db.Connection.uploadRecord.findUnique({
        where: { upload_id: uploadId },
        select: { upload_id: true, s3_key: true, user_id: true },
      });
      if (!upload || !upload.s3_key) {
        return res.status(404).json({ error: "Upload not found or missing s3_key" });
      }
      // old code that crushed whith nodejs heap error
      //this is using parse csv file entirely from memory
      //will be replace by a stream from S3
      /*
      const obj = await s3.send(new GetObjectCommand({Bucket: ENV.S3_BUCKET_NAME,Key: upload.s3_key,}));
      const bytes = await obj.Body.transformToByteArray();
      const buffer = Buffer.from(bytes);
  
      // parse   store measurements (this already enqueues async aggregation)
      const parsed = await parseAndStoreMeasurements(buffer, upload.upload_id, upload.user_id);
      */
      const parsed = await parseAndStoreMeasurementsFromS3(upload, upload.user_id)

      return res.json({ uploadId, ...parsed, status: "DONE" });
    } catch (err) {
      console.error("processUpload error", err);
      return res.status(500).json({ error: "Internal server error" });
    }
  }

