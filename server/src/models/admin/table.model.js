import mongoose from "mongoose";

/**
 * Table: dine-in table or takeaway counter QR belonging to a Branch.
 *
 * - Dine-in (`orderType === "dine_in"`): requires an alphanumeric `tableNumber`
 *   (e.g. "T-01", "A1", "VIP-2").
 * - Takeaway (`orderType === "takeaway"`): represents the branch's takeaway QR
 *   (`tableNumber` = "TAKEAWAY") so customers can scan and browse the menu.
 */

const { Schema } = mongoose;

export const TABLE_NUMBER_PATTERN = /^[A-Za-z0-9][A-Za-z0-9\-_ ]{0,29}$/;

const tableSchema = new Schema(
    {
        adminId: {
            type: Schema.Types.ObjectId,
            ref: "Admin",
            required: true,
            index: true,
        },
        branchId: {
            type: Schema.Types.ObjectId,
            ref: "Branch",
            required: true,
            index: true,
        },
        orderType: {
            type: String,
            enum: ["dine_in", "takeaway"],
            default: "dine_in",
        },
        tableNumber: {
            type: String,
            required: true,
            trim: true,
            uppercase: true,
            maxlength: 30,
        },
        label: {
            type: String,
            trim: true,
            maxlength: 80,
            default: "",
        },
        area: {
            type: String,
            trim: true,
            maxlength: 80,
            default: "Main Hall",
        },
        capacity: {
            type: Number,
            min: 1,
            max: 50,
            default: 4,
        },
        qrToken: {
            type: String,
            required: true,
            unique: true,
            trim: true,
        },
        status: {
            type: String,
            enum: ["available", "occupied", "reserved", "inactive"],
            default: "available",
        },
    },
    {
        timestamps: true,
        collection: "tables",
    },
);

tableSchema.index(
    { branchId: 1, orderType: 1, tableNumber: 1 },
    { unique: true },
);

tableSchema.pre("validate", function () {
    if (this.orderType === "takeaway") {
        this.tableNumber = "TAKEAWAY";
        return;
    }
    if (!this.tableNumber || !TABLE_NUMBER_PATTERN.test(this.tableNumber)) {
        this.invalidate(
            "tableNumber",
            "Dine-in table number must be alphanumeric (e.g. T-01, A1, 12).",
        );
    }
});

tableSchema.methods.toClient = function toClient() {
    return {
        id: this._id,
        adminId: this.adminId,
        branchId: this.branchId,
        orderType: this.orderType,
        tableNumber: this.tableNumber,
        label: this.label,
        area: this.area,
        capacity: this.capacity,
        qrToken: this.qrToken,
        status: this.status,
        createdAt: this.createdAt,
        updatedAt: this.updatedAt,
    };
};

const Table = mongoose.models.Table || mongoose.model("Table", tableSchema);

export default Table;
