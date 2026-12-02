import mongoose from 'mongoose';

const meetingRoomSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, unique: true },
    code: { type: String, required: true, trim: true, unique: true },
    capacity: { type: Number, required: true, min: 1, default: 6 },
    location: { type: String, default: 'Studio Floor' },
    amenities: [{ type: String, trim: true }],
    requiresApproval: { type: Boolean, default: false },
    approverEmployee: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', default: null },
    isActive: { type: Boolean, default: true, index: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

export const MeetingRoom = mongoose.model('MeetingRoom', meetingRoomSchema);
export default MeetingRoom;
