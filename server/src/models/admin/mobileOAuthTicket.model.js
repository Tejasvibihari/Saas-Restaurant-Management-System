import mongoose from 'mongoose'

const { Schema } = mongoose

const mobileOAuthTicketSchema = new Schema(
    {
        ticketHash: { type: String, required: true, unique: true, index: true },
        token: { type: String, required: true },
        user: { type: Schema.Types.Mixed, required: true },
        expiresAt: { type: Date, required: true, index: { expires: 0 } },
    },
    { timestamps: true, collection: 'admin_mobile_oauth_tickets' },
)

const MobileOAuthTicket =
    mongoose.models.MobileOAuthTicket ||
    mongoose.model('MobileOAuthTicket', mobileOAuthTicketSchema)

export default MobileOAuthTicket
