/**
 * utils.js — 通用工具函数
 * 包含：文件大小格式化、文件名处理、UUID、ZIP下载等
 */

'use strict';

/* -------------------------------------------------------
   文件大小格式化
------------------------------------------------------- */
function formatBytes(bytes) {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

/* -------------------------------------------------------
   替换文件名后缀
   例：photo.jpg + 'webp' → photo.webp
------------------------------------------------------- */
function replaceExt(filename, newExt) {
  const dotIdx = filename.lastIndexOf('.');
  const base = dotIdx > 0 ? filename.substring(0, dotIdx) : filename;
  return base + '.' + newExt.toLowerCase();
}

/* -------------------------------------------------------
   简单 UUID（无需加密级别随机）
------------------------------------------------------- */
function uuid() {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

/* -------------------------------------------------------
   吐司提示（success / error / warning / info）
------------------------------------------------------- */
function showToast(msg, type = 'info', duration = 3000) {
  const container = document.getElementById('toastContainer');
  if (!container) return;
  const el = document.createElement('div');
  el.className = 'toast ' + type;
  el.textContent = msg;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity .3s';
    setTimeout(() => el.remove(), 320);
  }, duration);
}

/* -------------------------------------------------------
   检查 File 是否为允许的图片类型
------------------------------------------------------- */
const ALLOWED_TYPES = [
  'image/jpeg', 'image/png', 'image/webp', 'image/gif',
  'image/bmp', 'image/tiff', 'image/avif', 'image/x-icon',
  'image/svg+xml'
];
const ALLOWED_EXTS = [
  'jpg','jpeg','png','webp','gif','bmp','tiff','tif','avif','ico','svg'
];

function isImageFile(file) {
  const ext = file.name.split('.').pop().toLowerCase();
  return ALLOWED_TYPES.includes(file.type) || ALLOWED_EXTS.includes(ext);
}

/* -------------------------------------------------------
   使用 FileReader 读取 File 为 DataURL（返回 Promise）
------------------------------------------------------- */
function readFileAsDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload  = e => resolve(e.target.result);
    reader.onerror = () => reject(new Error('读取文件失败：' + file.name));
    reader.readAsDataURL(file);
  });
}

/* -------------------------------------------------------
   使用 FileReader 读取 File 为 ArrayBuffer（返回 Promise）
------------------------------------------------------- */
function readFileAsArrayBuffer(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload  = e => resolve(e.target.result);
    reader.onerror = () => reject(new Error('读取文件失败：' + file.name));
    reader.readAsArrayBuffer(file);
  });
}

/* -------------------------------------------------------
   从 DataURL 获取 Blob
------------------------------------------------------- */
function dataURLtoBlob(dataURL) {
  const arr  = dataURL.split(',');
  const mime = arr[0].match(/:(.*?);/)[1];
  const bstr = atob(arr[1]);
  let n = bstr.length;
  const u8arr = new Uint8Array(n);
  while (n--) u8arr[n] = bstr.charCodeAt(n);
  return new Blob([u8arr], { type: mime });
}

/* -------------------------------------------------------
   触发单文件下载
------------------------------------------------------- */
function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a   = document.createElement('a');
  a.href     = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
    a.remove();
  }, 1000);
}

/* -------------------------------------------------------
   批量打包 ZIP 并下载
   files: Array<{ name: string, blob: Blob }>
------------------------------------------------------- */
async function downloadZip(files, zipName = 'converted-images.zip') {
  if (typeof JSZip === 'undefined') {
    showToast('JSZip 库未加载，无法打包下载', 'error');
    return;
  }
  if (!files || files.length === 0) {
    showToast('没有可下载的文件', 'warning');
    return;
  }
  const zip = new JSZip();
  for (const f of files) {
    zip.file(f.name, f.blob);
  }
  try {
    const zipBlob = await zip.generateAsync({
      type: 'blob',
      compression: 'DEFLATE',
      compressionOptions: { level: 6 }
    });
    downloadBlob(zipBlob, zipName);
  } catch (err) {
    showToast('打包失败：' + err.message, 'error');
  }
}

/* -------------------------------------------------------
   获取图片尺寸（返回 Promise<{w, h}>）
------------------------------------------------------- */
function getImageDimensions(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload  = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
    img.onerror = () => reject(new Error('无法读取图片尺寸'));
    img.src = src;
  });
}

/* -------------------------------------------------------
   格式推荐提示文案
------------------------------------------------------- */
const FORMAT_TIPS = {
  jpg:  '🖼 JPG 适合照片、背景复杂的图片，文件小，不支持透明通道',
  jpeg: '🖼 JPEG 适合照片、背景复杂的图片，文件小，不支持透明通道',
  png:  '🔳 PNG 支持透明背景，适合 Logo、图标、截图',
  webp: '⚡ WebP 兼顾质量与体积，网页图片首选，支持透明与动画',
  gif:  '🎞 GIF 适合简单动图，最多 256 色，不适合高清照片',
  bmp:  '📄 BMP 无压缩原始格式，文件体积大，不推荐用于网络',
  tiff: '🏷 TIFF 高质量无损格式，适合专业印刷与设计归档',
  avif: '🚀 AVIF 新一代格式，压缩率极高，需较新浏览器支持',
  ico:  '🔷 ICO 用于网站 favicon，通常 16×16 或 32×32 像素'
};

function getFormatTip(fmt) {
  return FORMAT_TIPS[fmt.toLowerCase()] || '';
}
