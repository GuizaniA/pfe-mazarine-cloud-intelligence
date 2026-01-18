// prisma/seed.js
import db from '../utils/db.js';

async function main() {
  await db.connect()

  //define fine‐grained permissions
  const allPermissions = [
    // Intervention
    { name: 'intervention.read',   description: 'View interventions' },
    { name: 'intervention.create', description: 'Create new interventions' },
    { name: 'intervention.update', description: 'Modify interventions' },
    { name: 'intervention.delete', description: 'Delete interventions' },
    { name: 'intervention.approve', description: 'Approve interventions' },
    { name: 'intervention.reject',  description: 'Reject interventions' },
    { name: 'intervention.cancel',  description: 'Cancel interventions' },
    { name: 'intervention.complete',description: 'Mark interventions complete' },

    // InterventionReport
    { name: 'interventionReport.read',   description: 'View intervention reports' },
    { name: 'interventionReport.create', description: 'Create new intervention reports' },
    { name: 'interventionReport.update', description: 'Modify intervention reports' },
    { name: 'interventionReport.delete', description: 'Delete intervention reports' },

    // UploadRecord
    { name: 'uploadRecord.read',   description: 'View upload records' },
    { name: 'uploadRecord.create', description: 'Upload new records' },
    { name: 'uploadRecord.update', description: 'Modify upload records' },
    { name: 'uploadRecord.delete', description: 'Delete upload records' },
    
    // Measurement
    { name: 'measurement.read',   description: 'View measurement' },
    { name: 'measurement.create', description: 'Upload new measurement' },
    { name: 'measurement.update', description: 'Modify measurements' },
    { name: 'measurement.delete', description: 'Delete measurement' },
    
    // separatorStage
    { name: 'separatorStage.read',   description: 'View separatorStage' },
    { name: 'separatorStage.create', description: 'create new separatorStage' },
    { name: 'separatorStage.update', description: 'Modify separatorStage' },
    { name: 'separatorStage.delete', description: 'Delete separatorStage' },

    // ProductionRecord (only read)
    { name: 'productionRecord.read', description: 'View production records' },

    // ForecastResult
    { name: 'forecastResult.read',   description: 'View forecast results' },
    { name: 'forecastResult.create', description: 'Create new forecast results' },
    { name: 'forecastResult.update', description: 'Modify forecast results' },
    { name: 'forecastResult.delete', description: 'Delete forecast results' },

    // ContourPoint
    { name: 'contourPoint.read',   description: 'View contour points' },
    { name: 'contourPoint.create', description: 'Create new contour points' },
    { name: 'contourPoint.update', description: 'Modify contour points' },
    { name: 'contourPoint.delete', description: 'Delete contour points' },

    // Notification (only read)
    { name: 'notification.read', description: 'View notifications' },

    // User
    { name: 'user.read',   description: 'View users' },
    { name: 'user.create', description: 'Create new users' },
    { name: 'user.update', description: 'Modify users' },
    { name: 'user.delete', description: 'Delete users' },

    // Role
    { name: 'role.read',   description: 'View roles' },
    { name: 'role.create', description: 'Create new roles' },
    { name: 'role.update', description: 'Modify roles' },
    { name: 'role.delete', description: 'Delete roles' },

    // Field
    { name: 'field.read',   description: 'View fields' },
    { name: 'field.create', description: 'Create new fields' },
    { name: 'field.update', description: 'Modify fields' },
    { name: 'field.delete', description: 'Delete fields' },

    // Well
    { name: 'well.read',   description: 'View wells' },
    { name: 'well.create', description: 'Create new wells' },
    { name: 'well.update', description: 'Modify wells' },
    { name: 'well.delete', description: 'Delete wells' },
    
    // Group 
    { name: 'group.read',   description: 'View groups' },
    { name: 'group.create', description: 'Create new groups' },
    { name: 'group.update', description: 'Modify groups' },
    { name: 'group.delete', description: 'Delete groups' },
    
    // Permission (static; only read)
    { name: 'permission.read', description: 'View permissions' },
    
  ]

  //seed the permission table
  for (const perm of allPermissions) {
    await db.Connection.permission.upsert({
      where: { name: perm.name },
      create: { name: perm.name, description: perm.description },
      update: {},
    })
  }
  console.log('inserted all permissions.')

   //create the "admin" role
   const adminRole = await db.Connection.role.upsert({
    where: { name: 'admin' },
    create: { name: 'admin', description: 'Full system access' },
    update: {},
  })
 

  //get all permissions (permission_id) from db to connect them to the admin role
  const permsFromDb = await db.Connection.permission.findMany({
    select: { permission_id: true }
  })

  //Connect every permission to the admin role 
  await db.Connection.role.update({
    where: { role_id: adminRole.role_id },
    data: {
      permissions: {
        set: permsFromDb.map(p => ({ permission_id: p.permission_id }))
      }
    }
  })
  
  console.log('created admin role with full app access')

  // 4. Create the "guest" role with minimal read-only permissions
  const guestRole = await db.Connection.role.upsert({
    where: { name: 'guest' },
    create: { name: 'guest', description: 'Read-only access to fields and wells' },
    update: {},
  });

  // Define which permissions a guest should have
  const guestPermNames = ['field.read', 'well.read'];
  const guestPerms = await db.Connection.permission.findMany({
    where: { name: { in: guestPermNames } },
    select: { permission_id: true },
  });

  await db.Connection.role.update({
    where: { role_id: guestRole.role_id },
    data: {
      permissions: {
        set: guestPerms.map(p => ({ permission_id: p.permission_id })),
      },
    },
  });
  console.log('Created guest role with minimal read-only permissions.');


  await db.disconnect()
}

main()
  .then(async () => {
    await db.disconnect();
  })
  .catch(async (error) => {
    console.error(' Seeding failed:', error);
    await db.disconnect();
    process.exit(1);
  });
