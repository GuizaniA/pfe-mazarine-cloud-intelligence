import db from '../utils/db.js'


export async function getPermissionById(req,res) {

    const {permissionId}=req.params

    if (!permissionId){
        res.status(400).json({error:'Permission Id required!'})
    }

    try {
        const permission=await db.Connection.permission.findUnique({
            where:{permission_id:permissionId}           
        })

        res.status(200).json(permission)
    } catch (error) {
        console.error('permission fetch error:', error);
        return res.status(500).json({ error: 'Internal server error' });       
    }
    
}


export async function getAllPermissions(req,res) {
    try {
        const permissions=await db.Connection.permission.findMany({
            orderBy:{name:'asc'}
        })
        res.status(200).json(permissions)
    } catch (error) {
        console.error('permission fetch error:', error);
        return res.status(500).json({ error: 'Internal server error' });   
    }
    
}