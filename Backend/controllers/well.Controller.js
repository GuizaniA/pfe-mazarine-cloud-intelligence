import db from '../utils/db.js'
import dayjs from '../utils/time.js'


// Create a new well under a field
export async function createWell(req, res){
    
    const {fieldId,name,longitude,latitude,status,drilledAt,reservoir}=req.body
    
    if (!fieldId || !longitude  || !latitude  || !name) {
        return res.status(400).json({ error: 'fieldId, longitude, latitude and name are required.' });
    }

    try {
        const field=await db.Connection.field.findUnique({
            where:{field_id:fieldId}
        })

        if(!field){
            return res.status(400).json({ error: 'field not found!' });
        }

        const well =await db.Connection.well.create({
            data:{
                name:name,
                longitude:Number(longitude),
                latitude:Number(latitude),
                field_id:fieldId,
                status:      status || undefined,     
                drilled_at:  drilledAt ? dayjs.tz(drilledAt).hour(12).toDate() : undefined,
                ...(reservoir ? { reservoir } : {}),
            }
        })
        return res.status(201).json(well)

    } catch (error) {
        console.error('well creation error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }

}

// Get a well by ID (include forecasts, interventions, records)
export async function getWellById(req, res){
    const {wellId}=req.params
    try {
        const well= await db.Connection.well.findUnique({
            where:{well_id:wellId},
            include:{
                field: { select: { field_id: true, name: true } }, 
                forecastResults:true,
                interventions:{select:{created_at:true,scheduled_start:true,scheduled_end:true,status:true}},
                separatorStages:{select:{stage_id:true,name:true,sequence:true,well_id:true}},
                records:true
            }
        })
        if (!well) {
            return res.status(404).json({ error: 'Well not found' });
          }
        return res.status(200).json(well)
    } catch (error) {
        console.error('well fetch error:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
}

// List wells (filters: ?fieldId, ?status, ?name, ?drilled_at)
export async function listWells(req, res) {
    const { fieldId, status, name,reservoir , drilledAt } = req.query;


    let dateFilter = {};
    if (drilledAt) {
        const date = dayjs.tz(drilledAt, 'Africa/Tunis').toDate();
        if (isNaN(date)) {
            return res.status(400).json({ error: 'Invalid drilledAt date' });
        }

        const start = new Date(date);
        const end = new Date(date);
        dateFilter = {
            drilled_at: {
                gte: dayjs.tz(start, 'Africa/Tunis').startOf('day').toDate(),
                lte: dayjs.tz(end,   'Africa/Tunis').endOf('day').toDate(),
            }
        };
    }
    try {
        const wells=await db.Connection.well.findMany({
            where:{
                AND:[
                    fieldId ? {field_id:fieldId}:{},
                    status ? {status}:{},
                    name ? { name: { contains: name, mode: 'insensitive' } }:{},
                    reservoir ?{reservoir:{contains:reservoir,mode :'insensitive'}}:{},
                    drilledAt ? dateFilter : {}
                ]
            },

            include:{               
                forecastResults:true,          
                separatorStages:{select:{stage_id:true,name:true}},
                records:true
            }
        })


        return res.status(200).json(wells)
    } catch (error) {
        console.error('well fetch error:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
}

// Update well metadata (name, location coords, status, reservoir)
export async function updateWell(req, res){

    const {wellId}=req.params
    const {name,status,reservoir,longitude,latitude,drilledAt}=req.body
    try {
        const found=await db.Connection.well.findUnique({
            where:{well_id:wellId}
        })

        if(!found){
            return res.status(404).json({error: 'Well Not Found!'})
        }
        const updatedWell =await db.Connection.well.update({
            where:{well_id:wellId},
            data:{
                ...(name? {name}:{}),
                ...(status?{status}:{}),
                ...(longitude    !== undefined ? { longitude: Number(longitude) } : {}),
                ...(latitude     !== undefined ? { latitude:  Number(latitude) } : {}),
                ...(reservoir?{reservoir}:{}),
                ...(drilledAt!== undefined?{drilled_at: dayjs.tz(drilledAt).hour(12).toDate()}:{})

            },
            
        })
        return res.status(200).json(updatedWell)
    } catch (error) {
        console.error('well update error:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
}

// Delete a well (only if no active production,forecasts or interventions)
export async function deleteWell(req, res){
    const {wellId}=req.params
    console.log(wellId)
    try {
        const found=await db.Connection.well.findUnique({
            where:{well_id:wellId},
            include:{
                _count:{select:{
                    interventions:true,
                    forecastResults:true,
                    records:true
                }},
            }
            
        })

        if(!found){
            return res.status(404).json({error: 'Well Not Found!'})
        }
        if(found._count.forecastResults>0 || found._count.interventions>0 || found._count.records>0 ){
            return res.status(400).json({error:'Can not delete a well that has interventions, forecasts or production records!'})
        }

        await db.Connection.well.delete({
            where:{well_id:wellId}
        })
        return res.status(200).json({message:'Well deleted with success'})
    } catch (error) {
        console.error('well delete error:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }

}

//Returns wells  as a GeoJSON FeatureCollection
export async function getWellsGeoJson(req, res) {
    try {
      const { fieldId, status, reservoir } = req.query;
  
      // Build dynamic WHERE clause based on provided filters
      const where = {};
      if (fieldId)   where.field_id  = fieldId;
      if (status)    where.status    = status;
      if (reservoir) where.reservoir = reservoir;
  
      // Fetch only the fields needed for GeoJSON
      const wells = await db.Connection.well.findMany({
        where,
        select: {
          well_id:   true,
          name:      true,
          longitude: true,
          latitude:  true,
          status:    true,
          drilled_at: true
        }
      });
  
      // Map to GeoJSON Feature objects
      const features = wells.map(w => ({
        type: 'Feature',
        geometry: {
          type: 'Point',
          coordinates: [
            w.longitude.toNumber(),
            w.latitude.toNumber()
          ]
        },
        properties: {
          wellId:   w.well_id,
          name:     w.name,
          status:   w.status,
          drilledAt: w.drilled_at
        }
      }));

      res.set('Cache-Control', 'no-store')
  
      return res.json({ type: 'FeatureCollection',features });
      
    } catch (err) {
      console.error('getWellsGeoJson error', err);
      return res.status(500).json({ error: 'Internal server error' });
    }
  }

//Returns wells filtered with status,fieldId,reservoir
export async function wellFilter(req,res) {

    const{fieldId,status,reservoir}=req.query

    try {
        const wells=await db.Connection.well.findMany({
            where:{            
                    ...(fieldId ? {field_id:fieldId}:{}),
                    ...(status ? {status}:{}),
                    ...(reservoir ? {reservoir}:{})
            },
            select:{
                name:true,
                status:true,
                drilled_at:true,
                field:true
            }
        })
        if(wells.length===0){
            return res.status(404).json({message:'No Well corresponds!'})
        }
        
        return res.status(200).json(wells)
    } catch (error) {
        console.error('well Filter error', err);
        return res.status(500).json({ error: 'Internal server error' });
    }
    
}  

