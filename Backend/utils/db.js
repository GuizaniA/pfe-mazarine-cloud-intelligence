import { PrismaClient } from '@prisma/client';
import ENV from '../config/environment.js';

class DBClient{

    constructor(){
      this.prisma=new PrismaClient({
        datasources: { db: { url: ENV.DATABASE_URL } },
   
    })
    this.isConnected=false
}


async connect(){

    if(this.isConnected) return;

    try{
        await this.prisma.$connect()
        this.isConnected=true
        console.log("Database connected successfully");
    }catch(error){
        console.error('Database connection error:', error);
    }
}

async disconnect(){

    if(!this.isConnected) return;
    
    await this.prisma.$disconnect()
    this.isConnected=false
    console.log("Database disconnected successfully");

}


get Connection(){
    if (!this.isConnected) {
        console.log("Database not connected!");
      }
    return this.prisma
}

}

const db=new DBClient();
export default db;