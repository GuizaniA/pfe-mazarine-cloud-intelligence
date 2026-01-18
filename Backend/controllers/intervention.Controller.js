import db from '../utils/db.js'
import dayjs from '../utils/time.js'


//request an intervention
export async function createIntervention(req,res) {

    const requesterId = req.user.user_id;

    const {wellId,scheduledStart, scheduledEnd, costEstimate, description,affectsProduction, plannedWellStatus, type}=req.body
    const affects = (typeof affectsProduction === 'boolean')
  ? affectsProduction
  : (affectsProduction === 'true'); // coerce string to boolean if needed

    if (!wellId || !scheduledStart || !scheduledEnd || !description || !plannedWellStatus ||typeof affects !== 'boolean') {
        return res.status(400).json({ error: 'Some fields missing!'});
    }

    if(dayjs.tz(scheduledStart).valueOf() >= dayjs.tz(scheduledEnd).valueOf()){
        return res.status(400).json({ error: 'scheduled End can not be before scheduled Start!'});
    }

    try {

        //check well status
        const well=await db.Connection.well.findUnique({
            where:{well_id:wellId},
            select:{status:true}
        })

        if(!well){
            return res.status(400).json({error:'Well not found' })
        }

        if(well.status==='ABANDONED' ){
            return res.status(400).json({error:'Well is ABANDONED' })
        }

        //check for scheduling conflicts if any

        const conflict=await db.Connection.intervention.findMany({
            where:{
                well_id:wellId,
                scheduled_start: { lt: dayjs.tz(scheduledEnd,'Africa/Tunis').toDate() },
                scheduled_end:{gt: dayjs.tz(scheduledStart, 'Africa/Tunis').toDate()}
                
            }
        })

        if(conflict.length > 0){
            return res.status(400).json({error:'Scheduling conflict: another intervention overlaps these times' })
        }


        const intervention=await db.Connection.intervention.create({
            data:{
                scheduled_start:dayjs.tz(scheduledStart).toDate(),
                scheduled_end:dayjs.tz(scheduledEnd).toDate(),
                description:description,
                cost_estimate:costEstimate ? parseFloat(costEstimate) : null,
                status:'PENDING',
                requested_by:requesterId,
                well_id:wellId,
                planned_well_status:plannedWellStatus,
                affects_production: affects ,
                
                ...(type ? { type } : {})
            }
        })

        return res.status(200).json({intervention})


    } catch (error) {
        console.error('intervention creation error:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
    
}

//get intervention by Id
export async function getInterventionById(req,res) {
    const {interventionId}=req.params

    try {
        const intervention=await db.Connection.intervention.findUnique({
            where:{intervention_id:interventionId}
        })
        return res.status(200).json(intervention)
    } catch (error) {
        console.error('intervention ftech by Id:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
    
}

// List interventions (filters: ?status, ?wellId, ?requestedBy, ?approvedBy,?scheduled_start,?scheduled_end)
export async function listInterventions(req, res){

    const {status,wellId,start,end,requesterId,processorId,affectsProduction, plannedWellStatus, type,page,pageSize}=req.query
    //Pagination:dynamic
    const pageParsed = parseInt(page) || 1;
    const take = Math.min(parseInt(pageSize) || 50, 100);
    const skip = (pageParsed - 1) * take;


    try {

        const filter ={
            AND:[
                ...(status ? [{status:status}]:[]),
                ...( wellId ? [{well_id:wellId}]:[]),
                ...(start ? [{scheduled_start:{gte: dayjs.tz(start).toDate() }}]:[]),
                ...(end ?[{scheduled_end:{lte:dayjs.tz(end).toDate()}}]:[]),
                ...(processorId ? [{processed_by:processorId}]:[]),
                ...(requesterId ? [{requested_by:requesterId}]:[]),
                ...(affectsProduction !== undefined ? [{ affects_production: String(affectsProduction).toLowerCase() === 'true' }]: []),
                ...(plannedWellStatus ? [{ planned_well_status: plannedWellStatus }] : []),
                ...(type ? [{ type: { contains: type, mode: 'insensitive' } }] : [])
                ]

        }
        const intervention =await db.Connection.intervention.findMany({
            where:filter,

            include:{
                well:{select:{well_id:true,name:true,status:true}},
                requester:{select:{user_id:true,email:true}},
                processor:{select:{user_id:true,email:true}},
                interventionReport:{select:{report_id:true}}

            },
            orderBy:{scheduled_start:'desc'},
            take:take,
            skip:skip

        })



        const total=await db.Connection.intervention.count({where:filter})
        res.set('X-Total-Count', total)
        res.set('Access-Control-Expose-Headers', 'X-Total-Count')
        console.log(`number of interventions: ${total}`)

        return res.status(200).json(intervention);

    } catch (error) {
        console.error('intervention search error', error);
        return res.status(500).json({ error: 'Internal server error' });
        
    }

}

// Update an intervention’s (only when PENDING)
export async function updateIntervention(req, res){

    const{interventionId}=req.params
    const {scheduledStart,scheduledEnd,costEstimate,affectsProduction,description, plannedWellStatus, type}=req.body

    if (!interventionId ||!scheduledStart || !scheduledEnd ) {
        return res.status(400).json({ error: 'Some fields missing'});
    }

    if (dayjs.tz(scheduledStart).valueOf() >= dayjs.tz(scheduledEnd).valueOf()) {
        return res.status(400).json({  error: 'scheduled End can not be before scheduled Start!'});
    }

    try {

        const found=await db.Connection.intervention.findUnique({
            where:{intervention_id:interventionId},
            select:{status:true,well_id:true,scheduled_start:true,scheduled_end:true,processed_at:true,processed_by:true,requested_by:true}           
        })

        if(!found){
            return res.status(404).json({error:'Intervention Not Found '})
        }

        if(found.status!=='PENDING'){
            return res.status(400).json({error:'Intervention Must Be in PENDING status '})
        }
        
        // If dates are being changed, ensure no overlap with other interventions on the same well
        const newStart = scheduledStart ? dayjs.tz(scheduledStart).toDate()  : found.scheduled_start;
        const newEnd   = scheduledEnd   ? dayjs.tz(scheduledEnd).toDate()   : found.scheduled_end;
        if (scheduledStart || scheduledEnd) {
            const conflict = await db.Connection.intervention.findFirst({
                where:{
                    well_id: found.well_id,
                    intervention_id: { not: interventionId },
                    scheduled_start: { lt: newEnd },
                    scheduled_end:   { gt: newStart }
                }
            })
            if (conflict) {
                return res.status(400).json({ error:'Scheduling conflict: overlaps another intervention' })
            }
    }

        const intervention=await db.Connection.intervention.update({
            where:{intervention_id:interventionId},
            data:{
                ...(scheduledStart?{scheduled_start:dayjs.tz(scheduledStart).toDate()}:{}),
                ...(scheduledEnd?{scheduled_end:dayjs.tz(scheduledEnd).toDate()}:{}),
                ...(costEstimate !== undefined ? { cost_estimate: parseFloat(costEstimate) } : {}),
                ...(description!==undefined ? {description:description}:{}),
                ...(typeof affectsProduction === 'boolean' ? { affects_production: affectsProduction } : {}),
                ...(plannedWellStatus !== undefined ? { planned_well_status: plannedWellStatus || null } : {}),
                ...(type !== undefined ? { type: type || null } : {}),

            }
        })

       return res.status(200).json(intervention)
        
    } catch (error) {
        console.error('intervention search error', error);
        return res.status(500).json({ error: 'Internal server error' });
        
    }

}

// Approve an intervention (sets status=APPROVED)
export async function approveIntervention(req, res){

    const userId= req.user.user_id;
    const {interventionId}=req.params

    if (!interventionId){
        return res.status(400).json({error:'Some fields missing!'})
    }

    try {
        const found=await db.Connection.intervention.findUnique({
            where:{intervention_id:interventionId},
            select:{status:true,requested_by:true}
        })
        if(!found){
            return res.status(404).json({error:'Intervention not found!'})
        }
        if(found.status!=='PENDING'){
            return res.status(400).json({ error: `Cannot approve intervention with status ${found.status}` })
        }
        if(found.requested_by===userId){
            return res.status(400).json({ error: `Approver cannot be the requester!` }) 
        }


        const approvedIntervention=await db.Connection.intervention.update({ 
            where:{intervention_id:interventionId},
            data:{
                processed_by:userId,
                status:'APPROVED',
                processed_at:dayjs().toDate()
            }
        })

        return res.status(200).json(approvedIntervention)

    } catch (error) {
        console.error('intervention approval error', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
}


// Reject an intervention (sets status=REJECTED)
export async function rejectIntervention(req, res){

    const userId= req.user.user_id;
    const {interventionId}=req.params

    if (!interventionId){
        return res.status(400).json({error:'Intervention Id missing!'})
    }

    try {
        const found=await db.Connection.intervention.findUnique({
            where:{intervention_id:interventionId},
            select:{status:true,requested_by:true}
        })

        if(!found){
            return res.status(404).json({error:'Intervention not found!'})
        }

        if(found.status!=='PENDING' ){
            return res.status(400).json({ error: `Cannot reject intervention with status ${found.status}` })
        }

        if(found.requested_by===userId){
            return res.status(400).json({ error: `Cannot reject intervention by the requester!` }) 
        }

        const rejectedIntervention=await db.Connection.intervention.update({ 
            where:{intervention_id:interventionId},
            data:{
                processed_by:userId,
                status:'REJECTED',  
                processed_at:dayjs().toDate()
            }
        })

        return res.status(200).json(rejectedIntervention)

    } catch (error) {
        console.error('intervention rejection error', error);
        return res.status(500).json({ error: 'Internal server error' });
    }

}

// Cancel an intervention (only if still PENDING)
export async function cancelIntervention(req, res){
    const userId= req.user.user_id;
    const {interventionId}=req.params

    if (!interventionId){
        return res.status(400).json({error:'Intervention Id missing!'})
    }

    try {
        const found=await db.Connection.intervention.findUnique({
            where:{intervention_id:interventionId},
            select:{status:true}
        })

        if(!found){
            return res.status(404).json({error:'Intervention not found!'})
        }

        if(found.status!=='PENDING' ){
            return res.status(400).json({ error: `Cannot cancel intervention with status ${found.status}` })
        }


        const cancelledIntervention=await db.Connection.intervention.update({ 
            where:{intervention_id:interventionId},
            data:{
                processed_by:userId,
                status:'CANCELLED',  
                processed_at:dayjs().toDate()
            }
        })

        return res.status(200).json(cancelledIntervention)

    } catch (error) {
        console.error('intervention cancellation error', error);
        return res.status(500).json({ error: 'Internal server error' });
    }

}

// Mark an intervention COMPLETE (only if status=APPROVED and contains an Intervention Report)
export async function completeIntervention(req, res){
    const userId= req.user.user_id;
    const {interventionId}=req.params

    if (!interventionId){
        return res.status(400).json({error:'Intervention Id missing!'})
    }

    try {
        const found=await db.Connection.intervention.findUnique({
            where:{intervention_id:interventionId},
            select:{status:true,interventionReport:true}
        })

        if(!found){
            return res.status(404).json({error:'Intervention not found!'})
        }

        if(found.status!=='APPROVED' ){
            return res.status(400).json({ error: `Cannot Mark intervention Completed with status ${found.status}` })
        }

        if(!found.interventionReport){
            return res.status(400).json({error:'Create Intervention Report first to mark COMPLETED !'})
        }


        const completeIntervention=await db.Connection.intervention.update({ 
            where:{intervention_id:interventionId},
            data:{
                processed_by:userId,
                status:'COMPLETED',  
                processed_at:dayjs.tz().toDate(), 
                
            }
        })

        return res.status(200).json(completeIntervention)

    } catch (error) {
        console.error('intervention completion error', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
}

export async function getInterventionStats(req, res) {
    try {
      // 1) Counts by status
      const byStatus = await db.Connection.intervention.groupBy({
        by: ['status'],
        _count: { status: true },
      });
  
      const countsByStatus = {
        PENDING:   0,
        APPROVED:  0,
        COMPLETED: 0,
        CANCELLED: 0,
        REJECTED:  0,
      };
      byStatus.forEach(r => { countsByStatus[r.status] = r._count.status; });
  
      
      const now = dayjs.tz().toDate();
  

  
      const overdueApproved = await db.Connection.intervention.count({
        where: {
          status: 'APPROVED',
          scheduled_end: { lt: now },
          interventionReport: null,
        },
      });
  
      const pendingPastStart = await db.Connection.intervention.count({
        where: {
          status: 'PENDING',
          scheduled_start: { lt: now },
        },
      });
  
      return res.json({...countsByStatus,overdueApproved,pendingPastStart});
    } catch (error) {
      console.error('Error fetching intervention stats:', error);
      return res.status(500).json({ error: 'Unable to fetch stats' });
    }
  }
