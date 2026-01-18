import db from '../utils/db.js'
import dayjs from '../utils/time.js'

// Create a new field
export async function createField(req, res){
    
    const {name,grantDate,area,location}=req.body
    
    if (!name) {
        return res.status(400).json({ error: 'field name is required.' });
    }
    console.log(`grantdate sent by FE:${grantDate}`)

    try {

        const field =await db.Connection.field.create({
            data:{
                name:name,
                ...(grantDate?{grant_date:dayjs.tz(grantDate, 'Africa/Tunis').hour(12).toDate() }:{}),
                ...(area?{area}:{}),
                ...(location?{location}:{})

            }
        })
        return res.status(201).json(field)
        
    } catch (error) {
        console.error('field creation error:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }

}

//fetch field by Id
export async function getFieldById(req, res){

    const {fieldId}=req.params
    if (!fieldId) {
        return res.status(400).json({ error: 'field Id is required.' });
    }

    try {
        const field= await db.Connection.field.findUnique({
            where:{field_id:fieldId},
            include:{
                contourPoints:true,
                wells:true,
                _count:{select:{wells:true}}

                
            }
        })
        

        return res.status(200).json(field)
    } catch (error) {
        console.error('field fetch error:', error);

        return res.status(500).json({ error: 'Internal server error' });
    }

}

//fetch all fields
export async function listFields(req,res) {

    try {
        const fields=await db.Connection.field.findMany({
            select:{field_id:true,name:true,grant_date:true,area:true,location:true,_count:{select:{wells:true}}},
            orderBy:{grant_date:'asc'}
            
        })
        

        return res.status(200).json(fields)
        
    } catch (error) {
        console.error('list field error:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
    
}


// update a new field
export async function updateField(req, res){

    const {fieldId}=req.params
    const {name,grantDate,area,location}=req.body
    
    if (!fieldId) {
        return res.status(400).json({ error: 'field Id  is required.' });
    }

    try {

        const field =await db.Connection.field.update({
            where:{field_id:fieldId},

            data:{
                ...(name? {name}:{}),
                ...(grantDate?{grant_date:dayjs.tz(grantDate, 'Africa/Tunis').hour(12).toDate()}:{}),
                ...(area?{area}:{}),
                ...(location?{location}:{})

            }
        })
        return res.status(201).json(field)
        
    } catch (error) {
        console.error('field update error:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }

}

// Delete a field (only if no wells exist)
export async function deleteField(req, res){

    const {fieldId}=req.params
    
    if (!fieldId) {
        return res.status(400).json({ error: 'field Id  is required.' });
    }

    try {
        const found=await db.Connection.field.findUnique({
            where:{field_id:fieldId},
            select:{wells:true}

        })
        if(!found){
            return res.status(404).json({error:'field not found!'})

        }

        if(found.wells.length>0){
            return res.status(409).json({error:'you can not delete a field that contains wells'})

        }

        await db.Connection.field.delete({
            where:{field_id:fieldId}
        })

        return res.status(200).json({message:'field deleted successfully'})

    } catch (error) {
        console.error('field deletion error:', error);
        return res.status(500).json({ error: 'Internal server error' });
        
    }
}


// route: GET /fields/:fieldId/geojson
export async function getFieldGeoJson(req, res) {
    const { fieldId } = req.params;
  
    // 1) Fetch only the contour points (ordered) and the field’s name
    try {
        const field = await db.Connection.field.findUnique({
            where: { field_id: fieldId },
            select: {
              name: true,
              contourPoints: {
                select: { longitude: true, latitude: true }
              }
            }
          });
          if (!field) {
            return res.status(404).json({ error: 'Field not found' });
          }
        
  
    const raw = field.contourPoints.map(pt => [
        pt.longitude.toNumber(),
        pt.latitude.toNumber(),
      ]);
  
      // ensure we have at least 3 *unique* points before making a polygon
      const unique = [];
      const seen = new Set();
      for (const [lon, lat] of raw) {
        const key = `${lon},${lat}`;
        if (!seen.has(key)) {
          seen.add(key);
          unique.push([lon, lat]);
        }
      }
  
      //  if we don't have a valid polygon, return an *empty FeatureCollection*
      if (unique.length < 3) {
        
        res.set('Cache-Control', 'no-store'); //avoid stale 304s
        return res.json({ type: 'FeatureCollection', features: [] });
      }
  
      //close the ring (first === last) safely
      const coords = [...unique];
      const [fLon, fLat] = coords[0];
      const [lLon, lLat] = coords[coords.length - 1];
      if (fLon !== lLon || fLat !== lLat) coords.push([fLon, fLat]);
  
      // Build a single Feature
      const feature = {
        type: 'Feature',
        geometry: { type: 'Polygon', coordinates: [coords] },
        properties: { fieldId, name: field.name },
      };
  
      // return a FeatureCollection 
      res.set('Cache-Control', 'no-store'); //avoid 304 cache sticking
      return res.json({ type: 'FeatureCollection', features: [feature] });
        
    } catch (error) {
        console.error('field geoJson error:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }

  }


// get users by field
export async function getFieldPersonnel(req,res) {

    const {fieldId}=req.params

    if (!fieldId) {
        return res.status(400).json({ error: 'field Id is required.' });
    }

    try {
        const users = await db.Connection.user.findMany({
            where: { field_id: fieldId, is_active: true },

            select: {
              user_id:    true,
              email:      true,
              phone:      true,
              first_name: true,
              last_name:  true,
              job_title:  true,
             
            },

          })

        return res.status(200).json(users);

    } catch (error) {
        console.error('get users by field error:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
    
}