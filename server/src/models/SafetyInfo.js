import mongoose from 'mongoose';
import crypto from 'node:crypto';

const getEncKey = () => {
  const raw = process.env.SAFETY_ENCRYPTION_KEY || process.env.JWT_SECRET || 'illusory-erp-safety-fallback-key-32b';
  return crypto.createHash('sha256').update(String(raw)).digest();
};

export const encryptSafetyValue = (plain) => {
  if (plain === undefined || plain === null || plain === '') return null;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getEncKey(), iv);
  const encrypted = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
};

export const decryptSafetyValue = (payload) => {
  if (!payload || typeof payload !== 'string' || !payload.includes(':')) return '';
  try {
    const [ivHex, tagHex, dataHex] = payload.split(':');
    const decipher = crypto.createDecipheriv('aes-256-gcm', getEncKey(), Buffer.from(ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const dec = Buffer.concat([decipher.update(Buffer.from(dataHex, 'hex')), decipher.final()]);
    return dec.toString('utf8');
  } catch {
    return '';
  }
};

export const SAFETY_FIELDS = [
  'medicalConditions',
  'allergies',
  'regularMedication',
  'bloodGroupNotes',
  'doctorName',
  'doctorPhone',
  'healthInsuranceDetails',
  'secondEmergencyContact',
  'trustedPersonToCall',
  'accessibilityNeeds',
  'homeSafetyNotes',
  'freeNotes',
];

const safetyInfoSchema = new mongoose.Schema(
  {
    employee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
      required: true,
      unique: true,
      index: true,
    },
    encryptedFields: {
      medicalConditions: { type: String, default: null },
      allergies: { type: String, default: null },
      regularMedication: { type: String, default: null },
      bloodGroupNotes: { type: String, default: null },
      doctorName: { type: String, default: null },
      doctorPhone: { type: String, default: null },
      healthInsuranceDetails: { type: String, default: null },
      secondEmergencyContact: { type: String, default: null },
      trustedPersonToCall: { type: String, default: null },
      accessibilityNeeds: { type: String, default: null },
      homeSafetyNotes: { type: String, default: null },
      freeNotes: { type: String, default: null },
    },
    consent: {
      accepted: { type: Boolean, default: false },
      version: { type: String, default: 'v1.0' },
      acceptedAt: { type: Date, default: null },
      withdrawnAt: { type: Date, default: null },
    },
    emergencyCard: {
      enabled: { type: Boolean, default: false },
      sharedFields: { type: [String], default: [] },
    },
    adminEditHistory: [
      {
        editedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        editedAt: { type: Date, default: Date.now },
        reason: { type: String, default: '' },
        changedFields: { type: [String], default: [] },
      },
    ],
    isDemo: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export const SafetyInfo = mongoose.model('SafetyInfo', safetyInfoSchema);
