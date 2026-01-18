import db from '../utils/db.js'

//List / Filter Separator Stages
export async function listSeparatorStages(req, res, next) {
    const { well_id, facility } = req.query;

    try {

        const stages = await db.Connection.separatorStage.findMany({
            where: {
              
              ...(well_id && { sequence: 1, well_id }),
             
              ...(!well_id && facility === 'true' && { sequence: { gt: 1 } })
             
            }
          });
        
          return res.json(stages);
        
    } catch (error) {
        console.error('Separator Stage Filter  error:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }

  }


//Get One Separator Stage by ID
  export async function getSeparatorStage(req, res, next) {

    const { stage_id } = req.params
    try {

        const stage = await db.Connection.separatorStage.findUnique({ where: { stage_id } });
        if (!stage){
            return res.status(404).json({ error: 'Stage not found' });
        } 

        return res.json(stage);
        
    } catch (error) {
        console.error('Separator Stage fetch  error:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }

  }

//Create Separator Stage
  export async function createSeparatorStage(req, res, next) {
    try {
      const { name, sequence, description, well_id } = req.body;
  
      // Validate sequence
      if (!Number.isInteger(sequence) || sequence < 1) {
        return res.status(400).json({ error: 'sequence must be an integer greater than or equal to 1' });
      }
  
      //  If sequence = 1, validate well_id
      let finalWellId = null;
      if (sequence === 1) {
        if (!well_id) {
          return res.status(400).json({ error: 'sequence 1 requires a valid well_id in the request body' });
        }
        const well = await db.Connection.well.findUnique({ where: { well_id } });
        if (!well) {
          return res.status(400).json({ error: 'no well found with the provided well_id' });
        }
        finalWellId = well_id;
      }
  
      //  Create the stage 
      const stage = await db.Connection.separatorStage.create({
        data: {
          name,
          sequence,
          description: description || null,
          well_id: finalWellId,
        },
      });
  
      return res.status(201).json(stage);

    } catch (error) {
      // handle unique-constraint or other DB errors
      if (error.code === 'P2002') {
        return res.status(409).json({ error: 'A separator stage with that name or sequence already exists' });
      }
      console.error('Separator Stage creation  error:', error);
      return res.status(500).json({ error: 'Internal server error' });
    }
  }



  //Update Separator Stage

  export async function updateSeparatorStage(req, res, next) {
    const { stage_id } = req.params;
    const { name, sequence, description, well_id } = req.body;

    try {

            //Fetch existing
    const existing = await db.Connection.separatorStage.findUnique({
        where: { stage_id }
      });
      if (!existing) {
        return res.status(404).json({ error: 'Stage not found' });
      }
    
      // Determine new sequence or keep old
      const newSequence = sequence !== undefined ? sequence : existing.sequence;
    
      // 3) Enforce well mapping rule:
      //    - If newSequence === 1 ⇒ must have a valid well_id 
      //    - Else ⇒ stage.well_id must be null
      let finalWellId = null;
      if (newSequence === 1) {
        const candidateWellId = well_id ?? existing.well_id;
        if (!candidateWellId) {
          return res.status(400).json({ error: 'Sequence 1 stages require a well_id' });
        }
        const well = await db.Connection.well.findUnique({
          where: { well_id: candidateWellId }
        });

        if (!well) {
          return res.status(400).json({ error: 'Invalid well_id provided' });
        }
        finalWellId = candidateWellId;
      }
    
      //  Perform update
      const updated = await db.Connection.separatorStage.update({
        where: { stage_id },
        data: {
          ...(name !== undefined && { name }),
          ...(sequence !== undefined && { sequence: newSequence }),
          ...(description !== undefined && { description }),
          well_id: finalWellId
        }
      });
    
      return res.json(updated);
        
    } catch (error) {
        console.error('Separator Stage update  error:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
  
  }


  export async function deleteSeparatorStage(req, res, next) {
    const { stage_id } = req.params;
    // Check for linked measurements
    const count = await db.Connection.measurement.count({ where: { stage_id } });
    if (count > 0) {
      return res.status(409).json({error: 'Cannot delete stage with existing measurements'});
    }
    //  Delete
    await db.Connection.separatorStage.delete({ where: { stage_id } });
    return res.status(204).send();
  }