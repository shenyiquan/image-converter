/**
 * converter.js — 图片格式转换核心
 * 使用 HTML5 Canvas + FileReader 实现本地图片转码
 * 支持格式：JPG / PNG / WebP / GIF / BMP / TIFF / AVIF / ICO
 * 所有操作均在用户浏览器本地执行，不上传任何服务器
 */

'use strict';

/* -------------------------------------------------------
   目标格式 → MIME 类型映射
   ---- 可自定义区域 START ----
   如需增减支持的输出格式，在此处修改
------------------------------------------------------- */
const FORMAT_MIME = {
  jpg:  'image/jpeg',
  jpeg: 'image/jpeg',
  png:  'image/png',
  webp: 'image/webp',
  gif:  'image/gif',    // Canvas 输出静帧 GIF（动图需另行处理）
  bmp:  'image/bmp',
  tiff: 'image/tiff',
  avif: 'image/avif',
  ico:  'image/x-icon'
};
/* ---- 可自定义区域 END ---- */

/* -------------------------------------------------------
   检测浏览器是否支持某种输出格式
------------------------------------------------------- */
function _checkFormatSupport(mime) {
  try {
    const c = document.createElement('canvas');
    c.width = 1; c.height = 1;
    const dataUrl = c.toDataURL(mime, 0.5);
    return dataUrl.startsWith('data:' + mime);
  } catch {
    return false;
  }
}

const _supportCache = {};
function isFormatSupported(fmt) {
  const mime = FORMAT_MIME[fmt.toLowerCase()];
  if (!mime) return false;
  if (!(mime in _supportCache)) {
    _supportCache[mime] = _checkFormatSupport(mime);
  }
  return _supportCache[mime];
}

/* -------------------------------------------------------
   获取所有当前浏览器支持的输出格式
------------------------------------------------------- */
function getSupportedFormats() {
  return Object.keys(FORMAT_MIME).filter(isFormatSupported);
}

/* -------------------------------------------------------
   核心：将 File / DataURL 转换为目标格式 Blob
   参数：
     source  — File 对象 或 DataURL 字符串
     options — {
       format:  目标格式字符串，如 'webp'
       quality: 0~100 整数，只对有损格式生效（默认 85）
       keepAlpha: Boolean，是否保留透明通道（对 jpg 无效）
     }
   返回：Promise<Blob>
------------------------------------------------------- */
async function convertImage(source, options = {}) {
  const {
    format    = 'jpg',
    quality   = 85,
    keepAlpha = true
  } = options;

  const targetFmt  = format.toLowerCase();
  const targetMime = FORMAT_MIME[targetFmt];
  if (!targetMime) throw new Error(`不支持的目标格式：${format}`);

  // --- 1. 获取 DataURL ---
  let dataURL;
  if (source instanceof File || source instanceof Blob) {
    dataURL = await readFileAsDataURL(source);
  } else if (typeof source === 'string') {
    dataURL = source;
  } else {
    throw new Error('source 必须是 File、Blob 或 DataURL 字符串');
  }

  // --- 2. 加载图片到 Image 对象 ---
  const img = await _loadImage(dataURL);

  // --- 3. 绘制到 Canvas ---
  const canvas = document.createElement('canvas');
  canvas.width  = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext('2d');

  // 不保留透明/JPG 等不透明格式：先填充白色底
  const needWhiteBg = !keepAlpha || ['jpg', 'jpeg', 'bmp'].includes(targetFmt);
  if (needWhiteBg) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.drawImage(img, 0, 0);

  // --- 4. ICO 特殊处理：缩放为 256×256（最大标准尺寸）---
  if (targetFmt === 'ico') {
    return _convertToIco(canvas);
  }

  // --- 5. Canvas → Blob ---
  const mimeToUse  = targetMime;
  const qualityVal = _mimeNeedsQuality(mimeToUse) ? quality / 100 : undefined;

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      blob => {
        if (blob) resolve(blob);
        else reject(new Error(`Canvas.toBlob 返回空值，浏览器可能不支持格式：${format}`));
      },
      mimeToUse,
      qualityVal
    );
  });
}

/* -------------------------------------------------------
   ICO 格式特殊处理
   生成最多包含三个尺寸（16/32/256）的 ICO 文件
------------------------------------------------------- */
async function _convertToIco(sourceCanvas) {
  const sizes  = [16, 32, 256];
  const frames = [];

  for (const size of sizes) {
    const c   = document.createElement('canvas');
    c.width   = size;
    c.height  = size;
    const ctx = c.getContext('2d');
    ctx.drawImage(sourceCanvas, 0, 0, size, size);

    const blob = await new Promise(res => c.toBlob(res, 'image/png'));
    const buf  = await blob.arrayBuffer();
    frames.push({ size, buf: new Uint8Array(buf) });
  }

  return _buildIcoBlob(frames);
}

function _buildIcoBlob(frames) {
  // ICO 文件格式：Header(6) + Directory(16*n) + 图片数据
  const HEADER_SIZE = 6;
  const DIR_ENTRY   = 16;
  let offset = HEADER_SIZE + DIR_ENTRY * frames.length;

  const parts = [];
  // 写 ICONDIR
  const header = new Uint8Array(HEADER_SIZE);
  const dv = new DataView(header.buffer);
  dv.setUint16(0, 0,              true); // Reserved
  dv.setUint16(2, 1,              true); // Type: ICO
  dv.setUint16(4, frames.length,  true); // Count
  parts.push(header);

  const dirEntries = [];
  for (const f of frames) {
    const entry = new Uint8Array(DIR_ENTRY);
    const ev    = new DataView(entry.buffer);
    const sz    = f.size >= 256 ? 0 : f.size; // 256 编码为 0
    ev.setUint8 (0, sz);          // Width
    ev.setUint8 (1, sz);          // Height
    ev.setUint8 (2, 0);           // Color count (0=no palette)
    ev.setUint8 (3, 0);           // Reserved
    ev.setUint16(4, 1,   true);   // Planes
    ev.setUint16(6, 32,  true);   // Bit count
    ev.setUint32(8,  f.buf.length, true); // Size of image data
    ev.setUint32(12, offset,       true); // Offset
    dirEntries.push(entry);
    offset += f.buf.length;
  }
  dirEntries.forEach(e => parts.push(e));
  frames.forEach(f => parts.push(f.buf));

  return new Blob(parts, { type: 'image/x-icon' });
}

/* -------------------------------------------------------
   辅助：加载 DataURL → Image（返回 Promise）
------------------------------------------------------- */
function _loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload  = () => resolve(img);
    img.onerror = () => reject(new Error('图片加载失败，文件可能已损坏'));
    img.src = src;
  });
}

/* -------------------------------------------------------
   辅助：判断 MIME 类型是否使用 quality 参数
------------------------------------------------------- */
function _mimeNeedsQuality(mime) {
  return ['image/jpeg', 'image/webp', 'image/avif'].includes(mime);
}

/* -------------------------------------------------------
   预估转换后大小（粗估，仅供参考）
   通过临时画布 toDataURL 获取 base64 大小来推算
------------------------------------------------------- */
async function estimateOutputSize(source, options = {}) {
  try {
    const blob = await convertImage(source, options);
    return blob.size;
  } catch {
    return null;
  }
}
