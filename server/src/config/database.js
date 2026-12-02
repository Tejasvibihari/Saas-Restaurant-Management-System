import mongoose from 'mongoose'
import { mongoUri } from './env.js'

async function connectDatabase() {
  await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 5000 })
  console.log(`Connected to MongoDB database "${mongoose.connection.name}"`)
  return mongoose.connection
}

export default connectDatabase