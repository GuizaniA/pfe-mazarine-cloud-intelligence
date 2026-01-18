import db from '../utils/db.js'
import dayjs from '../utils/time.js'

import PDFDocument from 'pdfkit'

import ENV from '../config/environment.js'
 import { S3Client, DeleteObjectCommand } from '@aws-sdk/client-s3'
const s3 = new S3Client({ region: ENV.AWS_REGION })

async function tryDeleteS3(key) {
  if (!key) return
  // Works once you uncomment the SDK above:
   if (typeof s3 === 'undefined' || typeof DeleteObjectCommand === 'undefined') return
   if (!ENV.S3_BUCKET_NAME) return
   try {
     await s3.send(new DeleteObjectCommand({ Bucket: ENV.S3_BUCKET_NAME, Key: key }))
   } catch (e) {
     console.error('S3 delete failed:', e)
   }
}



//create an intervention report
//TODO: Notify users with `intervention.complete` permission that a report is ready 
export async function createReport(req, res) {

    const{ interventionId, actualStart, actualEnd, actualCost, photoBefore, photoAfter, summary }=req.body

    if (!interventionId || !summary) {
        return res.status(400).json({ error: 'missing required fields' });
      }
      
      if (actualStart && actualEnd && dayjs.tz(actualStart,'Africa/Tunis').isSameOrAfter(dayjs.tz(actualEnd,'Africa/Tunis'))) {
        return res.status(400).json({ error: 'actualStart must be before actualEnd' });
      }

    try {
        const intervention=await db.Connection.intervention.findUnique({
            where:{intervention_id:interventionId},
            select:{status:true}
        })

        if(!intervention){
            return res.status(400).json({error:'Intervention not found!'})

        }

        const allowed= new Set (['APPROVED','CANCELLED','REJECTED'])

        if(!allowed.has(intervention.status)){
            return res.status(400).json({error:'Create Report Only for APPROVED,CANCELLED or REJECTED Intervention status!'})
        }

        const existing = await db.Connection.interventionReport.findUnique({
            where: { intervention_id: interventionId }
          });

          if (existing) {
            return res.status(409).json({ error: 'A report already exists for this intervention' });
          }
      

        const report=await db.Connection.interventionReport.create({
            data:{
                intervention_id:interventionId,
                ...(actualStart ? { actual_start: dayjs.tz(actualStart, 'Africa/Tunis').toDate()  } : {}),
                ...(actualEnd   ? { actual_end:   dayjs.tz(actualEnd,   'Africa/Tunis').toDate()   } : {}),
                summary:summary,
                ...(actualCost?{actual_cost:actualCost}:{}),
                ...(photoBefore?{photo_before:photoBefore}:{}),
                ...(photoAfter?{photo_after:photoAfter}:{})

            }
        })
        return res.status(200).json(report)
    } catch (error) {
        console.error('Create Report error', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
    
} 

//get intervention report by intervention 
export async function getReportByIntervention(req, res) {
  
    const {interventionId}=req.params

    try {

        const report=await db.Connection.interventionReport.findUnique({
            where:{intervention_id:interventionId},
            include: { intervention: true }
        })

        if(!report){
            return res.status(404).json({ error: ' report not found for this intervention'});
        }

        return res.status(200).json(report)

    } catch (error) {
        console.error('fetch Intervention Report error', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
}


//update Intervention report
export async function updateReport(req, res) {
    const {reportId}=req.params
    const {actualStart, actualEnd, actualCost, photoBefore, photoAfter, summary}=req.body
    
    if (!reportId || !summary) {
        return res.status(400).json({ error: 'missing required fields' });
      }
      
      if (actualStart && actualEnd && dayjs.tz(actualStart,'Africa/Tunis').valueOf() >= dayjs.tz(actualEnd,'Africa/Tunis').valueOf()) {
        return res.status(400).json({ error: 'actualStart must be before actualEnd' });
      }

    try {

        const existing = await db.Connection.interventionReport.findUnique({
            where: {report_id:reportId },
            select:{intervention:{select:{status:true}}}
       
          });


          if (!existing) {
            return res.status(404).json({ error: 'Intervention report not found!' });
          }
          const allowed= new Set (['APPROVED','CANCELLED','REJECTED'])

          if(!allowed.has(existing.intervention.status)){
              return res.status(400).json({error:'Create Report Only for APPROVED,CANCELLED or REJECTED Intervention status!'})
          }

        const report=await db.Connection.interventionReport.update({
            where:{report_id:reportId},

            data:{             
                ...(actualStart?{actual_start:dayjs.tz(actualStart, 'Africa/Tunis').toDate()}:{}),
                ...(actualEnd? {actual_end:dayjs.tz(actualEnd, 'Africa/Tunis').toDate()}:{}),
                ...(summary? {summary}:{}),
                ...(actualCost?{actual_cost:actualCost}:{}),
                ...(photoBefore?{photo_before:photoBefore}:{}),
                ...(photoAfter?{photo_after:photoAfter}:{})
            }
        })

        return res.status(200).json(report)
        
    } catch (error) {
        console.error('update Intervention Report error', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
}

//delete an intervention report
export async function deleteReport(req, res) {
    const {reportId}=req.params

      try {
        const existing= await db.Connection.interventionReport.findUnique({
            where: {report_id:reportId }, 
            include:{intervention:{select:{status:true}}}
     
          });
          
          if (existing.intervention?.status === 'COMPLETED') {
            return res.status(409).json({ error: 'Cannot delete a report of a COMPLETED intervention' })
          }
          
          await tryDeleteS3(existing.photo_before)
          await tryDeleteS3(existing.photo_after)

          await db.Connection.interventionReport.delete({
            where: {report_id:reportId },       
          });

          return res.status(200).json({ message: 'report deleted successfully' });
 
      } catch (error) {
        console.error('Delete Intervention Report error', error);
        return res.status(500).json({ error: 'Internal server error' });
      }
}


// --- PDF Export ---

function kv(doc, label, value) {
  if (value === undefined || value === null || value === '') return
  doc.font('Helvetica-Bold').text(`${label}: `, { continued: true })
  doc.font('Helvetica').text(String(value))
}

export async function exportReportPdf(req, res) {
  try {
    const { reportId } = req.params

    const report = await db.Connection.interventionReport.findUnique({
      where: { report_id: reportId },
      include: {
        intervention: {
          include: {
            well: { select: { well_id: true, name: true, status: true, latitude: true, longitude: true } },
            requester: { select: { user_id: true, email: true } },
            processor: { select: { user_id: true, email: true } },

          },
        },
      },
    })

    if (!report) {
      return res.status(404).json({ error: 'Intervention report not found' })
    }

    // Prepare response headers for streaming PDF
    const filename = `intervention-report-${report.report_id}.pdf`
    res.setHeader('Content-Type', 'application/pdf')
    res.setHeader('Content-Disposition', `inline; filename="${filename}"`)

    const doc = new PDFDocument({ size: 'A4', margin: 48 })
    doc.pipe(res)

    //  Header
    doc.fontSize(20).font('Helvetica-Bold').text('Intervention Report', { align: 'center' })
    doc.moveDown(0.5)
    doc.fontSize(10).font('Helvetica').text(`Report ID: ${report.report_id}  •  Generated: ${new Date().toISOString()}`, { align: 'center' })
    doc.moveDown(1)

    //  Well details
    doc.moveTo(48, doc.y).lineTo(547, doc.y).stroke()
    doc.moveDown(0.6)
    doc.fontSize(12).font('Helvetica-Bold').text('Well')
    doc.moveDown(0.25)
    kv(doc, 'Name', report.intervention?.well?.name)
    kv(doc, 'Status', report.intervention?.well?.status)
    kv(doc, 'Coordinates', report.intervention?.well?.latitude != null && report.intervention?.well?.longitude != null
      ? `${report.intervention.well.latitude}, ${report.intervention.well.longitude}`
      : undefined)
    doc.moveDown(0.6)

    // Intervention details
    doc.moveTo(48, doc.y).lineTo(547, doc.y).stroke()
    doc.moveDown(0.6)
    doc.fontSize(12).font('Helvetica-Bold').text('Intervention')
    doc.moveDown(0.25)
    kv(doc, 'Status', report.intervention?.status)
    kv(doc, 'Planned Scheduled Window',
      report.intervention?.scheduled_start && report.intervention?.scheduled_end
        ? `${dayjs(report.intervention.scheduled_start).tz('Africa/Tunis').format('YYYY-MM-DDTHH:mm:ssZ')} → ${dayjs(report.intervention.scheduled_end).tz('Africa/Tunis').format('YYYY-MM-DDTHH:mm:ssZ')}`
        : undefined
    )
    kv(doc, 'Type', report.intervention?.type)
    kv(doc, 'Affects Production', report.intervention?.affects_production ? 'Yes' : 'No')
    kv(doc, 'Planned Well Status', report.intervention?.planned_well_status)
    kv(doc, 'Cost Estimate', report.intervention?.cost_estimate != null ? String(report.intervention.cost_estimate) : undefined)
    kv(doc, 'Requester', report.intervention?.requester?.email)
    kv(doc, 'Processor', report.intervention?.processor?.email)
    doc.moveDown(0.6)

    // Report details
    doc.moveTo(48, doc.y).lineTo(547, doc.y).stroke()
    doc.moveDown(0.6)
    doc.fontSize(12).font('Helvetica-Bold').text('Report')
    doc.moveDown(0.25)
    kv(doc, 'Summary', report.summary)
   
   // CANCELLED and REJECTED interventions not showing actualStart,actualEnd and actualCost
   const status = report.intervention?.status
   if (status === 'CANCELLED' || status === 'REJECTED') {
       doc.moveDown(0.4)
       doc.font('Helvetica-Bold').text('Outcome:')
       doc.font('Helvetica').text(status)
      }else{
        kv(doc, 'Actual Start', report.actual_start ? dayjs(report.actual_start).tz('Africa/Tunis').format('YYYY-MM-DDTHH:mm:ssZ'): undefined)
        kv(doc, 'Actual End',     report.actual_end ? dayjs(report.actual_end).tz('Africa/Tunis').format('YYYY-MM-DDTHH:mm:ssZ')  : undefined)
        kv(doc, 'Actual Cost', report.actual_cost != null ? String(report.actual_cost) : undefined)
      }

    doc.moveDown(0.6)

    if(status==='COMPLETED'){
    //  Photos
    const beforeKey = report.photo_before
    const afterKey  = report.photo_after

    doc.moveTo(48, doc.y).lineTo(547, doc.y).stroke()
    doc.moveDown(0.6)
    doc.fontSize(12).font('Helvetica-Bold').text('Photos')
    doc.moveDown(0.4)

    // Simple text fallback (works even without S3 enabled)
    if (!beforeKey && !afterKey) {
      doc.font('Helvetica').text('No photos attached.')
    } else {
      if (beforeKey) doc.font('Helvetica').text(`Before: ${beforeKey}`)
      if (afterKey)  doc.font('Helvetica').text(`After:  ${afterKey}`)
    }

    }

    //  Footer
    doc.moveDown(1)
    doc.fontSize(10).font('Helvetica').text('Signatures:', { underline: true })
    doc.moveDown(1)
    doc.text('Requester: _____________________________')
    doc.moveDown(0.8)
    doc.text('Approver:  _____________________________')

    doc.end()

  } catch (err) {
    console.error('exportReportPdf error', err)
    return res.status(500).json({ error: 'Failed to export PDF' })
  }
}

