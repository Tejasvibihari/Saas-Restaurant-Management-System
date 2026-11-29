import cors from 'cors'
import { corsOrigins } from './env.js'

export default cors({ origin: corsOrigins, credentials: true })