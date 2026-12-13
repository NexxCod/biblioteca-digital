// El tipo de un archivo, dicho igual en toda la biblioteca: un nombre en
// castellano, un ícono y un tono (la clase `tipo-<fileType>` toma su color
// del espectro de index.css, como las modalidades en Preinforme Analytics).

const NOMBRES = {
  pdf: "PDF",
  word: "Documento",
  excel: "Planilla",
  pptx: "Presentación",
  image: "Imagen",
  video_link: "Video (enlace)",
  generic_link: "Enlace",
  video: "Video",
  audio: "Audio",
  archive: "Comprimido",
  other: "Archivo",
};

const ICONOS = {
  image: "imagen",
  video: "video",
  video_link: "video",
  audio: "audio",
  generic_link: "enlace",
};

export const nombreDeTipo = (fileType) => NOMBRES[fileType] || NOMBRES.other;

export const iconoDeTipo = (fileType) => ICONOS[fileType] || "archivo";

export const claseDeTipo = (fileType) => `tipo-${NOMBRES[fileType] ? fileType : "other"}`;

export const esEnlace = (file) =>
  file?.fileType === "video_link" || file?.fileType === "generic_link";

export const formatearTamano = (bytes) => {
  if (!+bytes) return "";
  const k = 1024;
  const unidades = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(k)), unidades.length - 1);
  const valor = bytes / Math.pow(k, i);
  return `${valor.toLocaleString("es-CL", { maximumFractionDigits: 1 })} ${unidades[i]}`;
};
