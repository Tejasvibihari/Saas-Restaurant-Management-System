import cors from 'cors'
import { corsOrigins } from './env.js'

// X-Session-Token carries a renewed login token (see utils/sessionToken.js);
// browsers only let the web apps read it when it is exposed.
export default cors({
    origin: corsOrigins,
    credentials: true,
    exposedHeaders: ['X-Session-Token'],
})