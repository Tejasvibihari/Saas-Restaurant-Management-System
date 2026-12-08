import mongoose from 'mongoose'

const { Schema } = mongoose

export const DEFAULT_EXPENSE_CATEGORIES = [
    'Personal Expense',
    'Salary Advance',
    'Emergency',
    'Transport',
    'Staff Meal',
    'Petty Cash',
    'Other',
]

const inventoryExpenseSchema = new Schema(
    {
        adminId: {
            type: Schema.Types.ObjectId,
            ref: 'Admin',
            required: true,
            index: true,
        },
        branchId: {
            type: Schema.Types.ObjectId,
            ref: 'Branch',
            required: true,
            index: true,
        },
        staffId: {
            type: Schema.Types.ObjectId,
            ref: 'BranchStaff',
            default: null,
        },
        staffName: {
            type: String,
            required: true,
            trim: true,
            maxlength: 100,
        },
        staffRole: {
            type: String,
            trim: true,
            maxlength: 60,
            default: '',
        },
        category: {
            type: String,
            trim: true,
            maxlength: 80,
            default: 'Personal Expense',
        },
        amount: {
            type: Number,
            required: true,
            min: 0.01,
        },
        status: {
            type: String,
            enum: ['pending', 'settled'],
            default: 'pending',
            index: true,
        },
        note: {
            type: String,
            trim: true,
            maxlength: 300,
            default: '',
        },
        recordedByName: {
            type: String,
            trim: true,
            default: 'Admin',
        },
        settledAt: {
            type: Date,
            default: null,
        },
        settledByName: {
            type: String,
            trim: true,
            default: '',
        },
        /**
         * How the money came back:
         *  - cash_returned:    staff paid it back in cash
         *  - salary_deduction: it was cut from their salary (see salaryMonth)
         */
        settlementMethod: {
            type: String,
            enum: ['', 'cash_returned', 'salary_deduction'],
            default: '',
        },
        /** Salary month the amount was deducted from, as "YYYY-MM". */
        salaryMonth: {
            type: String,
            trim: true,
            maxlength: 7,
            default: '',
        },
    },
    {
        timestamps: true,
        collection: 'inventory_expenses',
    },
)

inventoryExpenseSchema.index({ adminId: 1, branchId: 1, createdAt: -1 })
inventoryExpenseSchema.index({ adminId: 1, branchId: 1, status: 1, staffId: 1 })

const InventoryExpense =
    mongoose.models.InventoryExpense ||
    mongoose.model('InventoryExpense', inventoryExpenseSchema)

export default InventoryExpense
