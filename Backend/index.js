
import ENV from './config/environment.js'
import db from './utils/db.js'
import express from 'express'
import fs from 'fs'
import path from 'path'
import cors from 'cors'
import cookieParser from 'cookie-parser'
import morganLogger from 'morgan'
import http from 'http'
import helmet from 'helmet'
import { randomUUID } from 'crypto'

import authRouter from './routes/authRouter.js'
import userRouter from './routes/userRouter.js'
import roleRouter from './routes/roleRouter.js'
import fieldRouter from './routes/fieldRouter.js'
import groupRouter from './routes/groupRouter.js'
import interventionReportRouter from './routes/interventionReportRouter.js'
import interventionRouter from './routes/InterventionRouter.js'
import photoRouter from './routes/photoRouter.js'
import wellRouter from './routes/wellRouter.js'
import contourPointRouter from './routes/contourPointRouter.js'
import permissionRouter from './routes/permissionRouter.js'
import separatorStageRouter from './routes/separatorStageRouter.js'
import measurementRouter from './routes/measurementRouter.js'
import uploadRecordRouter from './routes/uploadRecordRouter.js'
import internalRouter from './routes/internal.router.js'
import productionRecordRouter from './routes/productionRecordRouter.js'
import forecastRouter from './routes/forecastRouter.js'
import { notFound, errorHandler } from './middlewares/errorHandler.js'


const app = express();
const server = http.Server(app);

//1-MIDDLEWARE
app.use(express.json())

// Allow env defined origin (Frontend), env is a series of strings separated by commas
const allowedOrigins = (process.env.CORS_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean)
app.use(cors({
  origin: (origin, output) => {
    if (!origin) return output(null, true)                 // allow non browser app like postman
    if (allowedOrigins.includes(origin)) return output(null, true)
    return output(new Error('CORS not allowed'), false)
  },
  credentials: true
}))

// Security headers
app.use(helmet({ crossOriginResourcePolicy: false }))
// Needed behind ALB so req.secure works & secure cookies are honored
app.set('trust proxy', 1)

app.use(cookieParser())


//logging http requests

app.use((req, res, next) => {
  req.id = req.headers['x-request-id'] || randomUUID()
  res.setHeader('x-request-id', req.id)
  next()
})
morganLogger.token('id', req => req.id)
app.use(morganLogger(':id :remote-addr :method :url :status :res[content-length] - :response-time ms'))


//2-Routes

app.use('/auth', authRouter)
app.use('/users', userRouter)
app.use('/fields', fieldRouter)
app.use('/roles', roleRouter)
app.use('/groups', groupRouter)
app.use('/interventions', interventionRouter)
app.use('/interventionReports', interventionReportRouter)
app.use('/photos', photoRouter)
app.use('/separatorStages', separatorStageRouter)
app.use('/wells', wellRouter)
app.use('/contour-points', contourPointRouter)
app.use('/permissions', permissionRouter)
app.use('/measurements', measurementRouter)
app.use('/uploads', uploadRecordRouter)
app.use('/internal', internalRouter);
app.use('/productionRecords', productionRecordRouter)
app.use('/forecasts', forecastRouter)
app.use(notFound)
app.use(errorHandler)


// Start the application

// setup db connection and http server 
async function startServer() {
  //first connect to database
  await db.connect().catch((err) => console.error(err))
  //start http server
  server.listen(ENV.APP_PORT, () => {
    console.log(`Server Running on port: ${ENV.APP_PORT}`)
  })
}

startServer();












