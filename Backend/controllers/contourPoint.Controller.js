import db from '../utils/db.js'


// Bulk-create contour points for a field
export async function createContourPoints(req, res){
    const { fieldId, points } = req.body;
    if (!fieldId || !Array.isArray(points) || points.length === 0) {
      return res.status(400).json({ error: 'fieldId and non-empty points[] required' });
    }


    try {
        const field= await db.Connection.field.findUnique({
            where:{field_id:fieldId}
        })

        if (!field){

            return res.status(404).json({ error: 'field not found' }); 
        }

        const count=await db.Connection.contourPoint.createMany({
            data: points.map(p => ({
                field_id: fieldId,
                longitude: Number(p.longitude),
                latitude: Number(p.latitude),
                ...(p.z !== undefined ? { z: Number (p.z) } : {})
              }))
        })

        return res.status(200).json({count}); 
        
    } catch (error) {

        console.error('contour points creation error:', error);
        return res.status(500).json({ error: 'Internal server error' });
        
    }

}

//update contour point
export async function updateContourPoint(req, res) {
    const{pointId}=req.params
    const {longitude,latitude,z}=req.body
    
    if(!pointId){
        return res.status(400).json({ error: 'pointId  required' });
    }

    try {
        const point=await db.Connection.contourPoint.update({
            where:{point_id:pointId},
            data:{
                ...(longitude    !== undefined ? { longitude: Number(longitude) } : {}),
                ...(latitude     !== undefined ? { latitude:  Number(latitude) } : {}),
                ...(z !== undefined ? { z:Number(z) } : {})
            }
        })

        return res.status(200).json(point)

    } catch (error) {
        if (error.code === 'P2025' ) {
            return res.status(404).json({ error: 'Contour point not found' });
          }

        console.error('contour point update  error:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
    
  } 

//delete a contour point
  export async function deleteContourPoint(req,res) {

    const{pointId}=req.params

    if(!pointId){
        return res.status(400).json({ error: 'pointId  required' });
    }

    try {
        await db.Connection.contourPoint.delete({
            where:{point_id:pointId}
        })

        return res.status(200).json({message:'point deleted!'})

    } catch (error) {
            
    if (error.code === 'P2025') {
        // P2025: Record to delete does not exist.
        return res.status(404).json({ error: 'Contour point not found' });
      }
        console.error('contour point update  error:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }  

  }

//list contour points by field
export async function listContourPointsByField(req, res, next) {
    const { field_id } = req.params;

    try {

        // Verify the field exists 
    const field = await db.Connection.field.findUnique({
        where: { field_id },
        select: { field_id: true }
      });
      if (!field) {
        return res.status(404).json({ error: 'Field not found' });
      }
    
      // 2) Fetch contour points for that field
      const points = await db.Connection.contourPoint.findMany({
        where: { field_id },
        select: {
          point_id: true,
          latitude: true,
          longitude: true,
          z: true,
          field_id: true
        },
        orderBy: { longitude: 'asc' }   // or by another criteria if you prefer
      }); 
      
      return res.json(points);
        
    } catch (error) {
        console.error('contour point fetch error:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
    
  }

  export async function listAllContourPoints(req, res) {

    try {

        const points = await db.Connection.contourPoint.findMany({
            select: {
              point_id: true,
              field_id: true,
              latitude: true,
              longitude: true,
              z: true,
            },
            orderBy: { longitude: 'asc' },
          });
        
          return res.json(points);
        
    } catch (error) {
        console.error('All contour point fetch error:', error);
        return res.status(500).json({ error: 'Internal server error' })
    }

  }