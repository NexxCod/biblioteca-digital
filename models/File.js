// backend/models/File.js
import mongoose from 'mongoose';
import { CLAVES_ESTANTE, CLAVES_TIPO_MATERIAL, TEMA_MAX } from '../utils/clasificacion.js';

const FILE_STATUSES = ['approved', 'pending', 'rejected'];

const fileSchema = new mongoose.Schema({
    filename: {
        type: String,
        required: [true, 'El nombre del archivo es obligatorio.'],
        trim: true
    },
    description: {
        type: String,
        trim: true
    },
    fileType: {
        type: String,
        required: true,
        enum: ['pdf', 'video', 'audio', 'word', 'image', 'excel', 'pptx', 'archive', 'video_link', 'generic_link', 'other']
    },
    driveFileId: {
        type: String,
        required: function() { return this.fileType !== 'video_link' && this.fileType !== 'generic_link'; }
    },
    secureUrl: {
        type: String,
        required: function() { return this.fileType === 'video_link' || this.fileType === 'generic_link'; }
    },
    size: {
        type: Number,
        required: function() { return this.fileType !== 'video_link' && this.fileType !== 'generic_link'; }
    },
    folder: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Folder',
        required: true
    },
    tags: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Tag'
    }],
    uploadedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    assignedGroup: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Group',
        default: null
    },
    status: {
        type: String,
        enum: FILE_STATUSES,
        default: 'approved',
        index: true,
    },
    rejectionReason: {
        type: String,
        default: '',
    },
    reviewedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        default: null,
    },
    reviewedAt: {
        type: Date,
        default: null,
    },
    notifyOnReady: {
        type: Boolean,
        default: false,
    },
    notificationSent: {
        type: Boolean,
        default: false,
    },
    viewCount: {
        type: Number,
        default: 0,
    },
    downloadCount: {
        type: Number,
        default: 0,
    },
    lastAccessedAt: {
        type: Date,
        default: null,
    },
    currentVersion: {
        type: Number,
        default: 1,
    },
    mimeType: {
        type: String,
        default: "",
    },
    // Estante, tipo y tema (contrato de adopción, sección 1). Opcionales: lo
    // antiguo no los tiene y aparece en «Por ordenar». Ver utils/clasificacion.js.
    estante: {
        type: String,
        enum: CLAVES_ESTANTE,
        default: undefined,
    },
    tipoMaterial: {
        type: String,
        enum: CLAVES_TIPO_MATERIAL,
        default: undefined,
    },
    tema: {
        type: String,
        trim: true,
        maxlength: TEMA_MAX,
        default: undefined,
    },
    // Quién puso estante/tipo: «persona» (subida o edición) o «propuesta»
    // (sugerencia del panel Orden que una persona confirmó). Lo ya puesto
    // nunca lo pisa el panel Orden ni la migración: solo una edición manual.
    clasificacionOrigen: {
        type: String,
        enum: ['persona', 'propuesta'],
        default: undefined,
    },
    clasificadoAt: {
        type: Date,
        default: undefined,
    },
}, {
    timestamps: true
});

fileSchema.index({ folder: 1, filename: 1 });
fileSchema.index({ tags: 1 });
fileSchema.index({ filename: 'text', description: 'text' });
fileSchema.index({ status: 1, createdAt: -1 });
// Navegación por estante y tipo, y la cola «Por ordenar» (estante: null).
fileSchema.index({ estante: 1, tipoMaterial: 1, createdAt: -1 });
fileSchema.index({ tipoMaterial: 1, createdAt: -1 });
fileSchema.index({ tema: 1 });
fileSchema.index({ uploadedBy: 1, createdAt: -1 });

const File = mongoose.model('File', fileSchema);

export { FILE_STATUSES };
export default File;
