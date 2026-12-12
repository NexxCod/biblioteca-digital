import mongoose from "mongoose";

const NOTIFICATION_TYPES = [
  "file_approved",
  "file_rejected",
  "comment_new",
  "subscribed_folder_new_file",
  "announcement",
  // «Tus archivos se abrieron N veces este mes» (utils/reconocimiento.js).
  "monthly_recognition",
];

const notificationSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: NOTIFICATION_TYPES,
      required: true,
    },
    title: { type: String, required: true, maxlength: 250 },
    body: { type: String, default: "", maxlength: 600 },
    link: { type: String, default: "" }, // ruta interna del frontend
    relatedFile: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "File",
      default: null,
    },
    relatedFolder: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Folder",
      default: null,
    },
    readAt: { type: Date, default: null },
    // Clave de idempotencia opcional (p. ej. "reconocimiento:2026-11"): un
    // aviso periódico no se repite si la tarea corre dos veces.
    clave: { type: String, default: undefined },
  },
  { timestamps: true }
);

notificationSchema.index({ user: 1, createdAt: -1 });
notificationSchema.index({ user: 1, readAt: 1 });
// Un aviso periódico (con `clave`) existe una sola vez por persona y tipo:
// si dos instancias corren el reconocimiento a la vez, la segunda choca aquí
// (E11000) en vez de duplicarlo (utils/reconocimiento.js lo cuenta como ya
// avisado). Parcial: los avisos sin clave no entran al índice.
notificationSchema.index(
  { user: 1, type: 1, clave: 1 },
  { unique: true, partialFilterExpression: { clave: { $type: "string" } } }
);

const Notification = mongoose.model("Notification", notificationSchema);

export { NOTIFICATION_TYPES };
export default Notification;
