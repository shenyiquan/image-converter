/**
 * app.js — 主应用逻辑
 * 管理图片上传、格式配置、转换流程、下载操作等全部交互
 */

'use strict';

/* ================================================================
   全局状态
================================================================ */
const state = {
  images: [],          // Array<ImageItem>，上传的图片列表
  globalFormat: 'webp', // 全局目标格式 ---- 可自定义默认值
  globalQuality: 85,    // 全局质量 0-100  ---- 可自定义默认值
  keepAlpha: true,
  converting: false
};

/**
 * ImageItem 结构：
 * {
 *   id:        string,
 *   file:      File,
 *   name:      string,
 *   dataURL:   string,        // 原图预览用
 *   width:     number,
 *   height:    number,
 *   size:      number,        // 字节
 *   format:    string|null,   // 单独指定格式，null 表示跟随全局
 *   status:    'waiting'|'running'|'done'|'error',
 *   resultBlob:Blob|null,
 *   resultSize:number|null,
 *   error:     string|null
 * }
 */

/* ================================================================
   DOM 引用
================================================================ */
const DOM = {};

function initDOM() {
  DOM.uploadZone       = document.getElementById('uploadZone');
  DOM.fileInput        = document.getElementById('fileInput');
  DOM.imageGrid        = document.getElementById('imageGrid');
  DOM.imageCount       = document.getElementById('imageCount');
  DOM.btnClearAll      = document.getElementById('btnClearAll');
  DOM.btnConvert       = document.getElementById('btnConvert');
  DOM.btnZipDownload   = document.getElementById('btnZipDownload');
  DOM.btnReset         = document.getElementById('btnReset');
  DOM.overallProgress  = document.getElementById('overallProgress');
  DOM.progressBarFill  = document.getElementById('progressBarFill');
  DOM.progressText     = document.getElementById('progressText');
  DOM.qualitySlider    = document.getElementById('qualitySlider');
  DOM.qualityVal       = document.getElementById('qualityVal');
  DOM.keepAlphaToggle  = document.getElementById('keepAlphaToggle');
  DOM.formatTip        = document.getElementById('formatTip');
  DOM.modalOverlay     = document.getElementById('modalOverlay');
  DOM.modalImg         = document.getElementById('modalImg');
  DOM.modalTitle       = document.getElementById('modalTitle');
  DOM.modalMeta        = document.getElementById('modalMeta');
  DOM.modalClose       = document.getElementById('modalClose');
  DOM.modalDownload    = document.getElementById('modalDownload');
  DOM.guideToggle      = document.getElementById('guideToggle');
  DOM.guideBanner      = document.getElementById('guideBanner');
  DOM.listSection      = document.getElementById('listSection');
}

/* ================================================================
   初始化
================================================================ */
document.addEventListener('DOMContentLoaded', () => {
  initDOM();
  bindEvents();
  updateFormatButtons(state.globalFormat);
  updateQualityDisplay(state.globalQuality);
  renderGrid();
  updateStats();
  checkFormatTip(state.globalFormat);
});

/* ================================================================
   事件绑定
================================================================ */
function bindEvents() {
  // 上传区 点击
  DOM.uploadZone.addEventListener('click', () => DOM.fileInput.click());

  // 文件选择
  DOM.fileInput.addEventListener('change', e => {
    handleFiles(Array.from(e.target.files));
    e.target.value = '';
  });

  // 拖拽上传
  DOM.uploadZone.addEventListener('dragover', e => {
    e.preventDefault();
    DOM.uploadZone.classList.add('drag-over');
  });
  DOM.uploadZone.addEventListener('dragleave', () => {
    DOM.uploadZone.classList.remove('drag-over');
  });
  DOM.uploadZone.addEventListener('drop', e => {
    e.preventDefault();
    DOM.uploadZone.classList.remove('drag-over');
    const files = Array.from(e.dataTransfer.files);
    handleFiles(files);
  });

  // 格式按钮
  document.querySelectorAll('.fmt-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const fmt = btn.dataset.fmt;
      state.globalFormat = fmt;
      updateFormatButtons(fmt);
      checkFormatTip(fmt);
    });
  });

  // 质量滑块
  DOM.qualitySlider.addEventListener('input', () => {
    state.globalQuality = parseInt(DOM.qualitySlider.value, 10);
    updateQualityDisplay(state.globalQuality);
  });

  // 透明通道开关
  DOM.keepAlphaToggle.addEventListener('change', () => {
    state.keepAlpha = DOM.keepAlphaToggle.checked;
  });

  // 一键转换
  DOM.btnConvert.addEventListener('click', startConvertAll);

  // ZIP 下载
  DOM.btnZipDownload.addEventListener('click', handleZipDownload);

  // 重置
  DOM.btnReset.addEventListener('click', resetAll);

  // 清空列表
  DOM.btnClearAll.addEventListener('click', () => {
    if (state.images.length === 0) return;
    if (!confirm('确定清空所有图片？')) return;
    state.images = [];
    renderGrid();
    updateStats();
  });

  // 模态关闭
  DOM.modalClose.addEventListener('click', closeModal);
  DOM.modalOverlay.addEventListener('click', e => {
    if (e.target === DOM.modalOverlay) closeModal();
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') closeModal();
  });

  // 使用说明折叠
  if (DOM.guideToggle) {
    DOM.guideToggle.addEventListener('click', () => {
      const steps = document.getElementById('guideSteps');
      if (!steps) return;
      const hidden = steps.style.display === 'none';
      steps.style.display = hidden ? '' : 'none';
      DOM.guideToggle.textContent = hidden ? '收起' : '展开';
    });
  }
}

/* ================================================================
   文件处理
================================================================ */
function handleFiles(files) {
  const errors = [];
  const validFiles = [];

  files.forEach(file => {
    if (!isImageFile(file)) {
      errors.push(`"${file.name}" 不是支持的图片格式，已跳过`);
      return;
    }
    // 超大文件警告（>= 50 MB）
    if (file.size >= 50 * 1024 * 1024) {
      if (!confirm(`"${file.name}" 文件较大（${formatBytes(file.size)}），转换可能较慢，是否继续？`)) return;
    }
    validFiles.push(file);
  });

  if (errors.length) {
    showToast(errors.slice(0, 3).join('\n'), 'error', 4000);
  }

  if (validFiles.length === 0) return;

  // 异步加载图片信息
  validFiles.forEach(file => addImage(file));
}

async function addImage(file) {
  const id = uuid();
  const item = {
    id,
    file,
    name:       file.name,
    dataURL:    null,
    width:      0,
    height:     0,
    size:       file.size,
    format:     null,  // null = 跟随全局
    status:     'waiting',
    resultBlob: null,
    resultSize: null,
    error:      null
  };
  state.images.push(item);

  // 立刻渲染（显示占位）
  renderGrid();
  updateStats();

  // 异步读取 DataURL + 尺寸
  try {
    item.dataURL = await readFileAsDataURL(file);
    const dims   = await getImageDimensions(item.dataURL);
    item.width   = dims.w;
    item.height  = dims.h;
  } catch (err) {
    item.status = 'error';
    item.error  = err.message;
  }
  renderGrid();
  updateStats();
}

/* ================================================================
   渲染图片列表
================================================================ */
function renderGrid() {
  if (!DOM.imageGrid) return;
  const imgs = state.images;

  // 更新计数
  DOM.imageCount.textContent = imgs.length;

  // 显示/隐藏列表卡片
  DOM.listSection.style.display = imgs.length === 0 ? 'none' : '';

  if (imgs.length === 0) {
    return;
  }

  // 重新渲染全部（数量不多时性能可接受）
  DOM.imageGrid.innerHTML = '';
  imgs.forEach(item => {
    DOM.imageGrid.appendChild(createImgCard(item));
  });

  // 绑定拖拽排序
  bindDragSort();
}

function createImgCard(item) {
  const card = document.createElement('div');
  card.className = 'img-card';
  card.dataset.id = item.id;

  const effectiveFmt = item.format || state.globalFormat;
  const statusClass  = {
    waiting: 'status-waiting',
    running: 'status-running',
    done:    'status-done',
    error:   'status-error'
  }[item.status] || 'status-waiting';
  const statusText = {
    waiting: '等待',
    running: '转换中',
    done:    '完成',
    error:   '失败'
  }[item.status] || '等待';

  // 缩略图
  const thumbSrc = item.dataURL || '';
  const thumbStyle = thumbSrc ? `src="${thumbSrc}"` : 'src="data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs="';

  // 大小对比
  let sizeCompareHTML = '';
  if (item.status === 'done' && item.resultSize != null) {
    const isSmaller = item.resultSize <= item.size;
    const afterClass = isSmaller ? 'size-after' : 'size-after larger';
    sizeCompareHTML = `
      <div class="size-compare">
        <span class="size-before">${formatBytes(item.size)}</span>
        <span class="size-arrow">→</span>
        <span class="${afterClass}">${formatBytes(item.resultSize)}</span>
      </div>`;
  }

  // 格式标签（单独设置了格式时显示）
  const fmtTag = item.format
    ? `<span class="img-fmt-tag">${item.format.toUpperCase()}</span>`
    : '';

  // 进度条（转换中）
  const progressBar = item.status === 'running'
    ? `<div class="img-progress"><div class="img-progress-bar" style="width:50%" id="pb_${item.id}"></div></div>`
    : '';

  // 操作按钮行
  let actionsHTML = '';
  if (item.status === 'done') {
    actionsHTML = `
      <div class="img-actions">
        <button class="btn-sm" onclick="openPreview('${item.id}')">预览</button>
        <button class="btn-sm btn-dl" onclick="downloadSingle('${item.id}')">下载</button>
      </div>`;
  } else if (item.status === 'error') {
    actionsHTML = `
      <div class="img-actions">
        <button class="btn-sm btn-dl" onclick="retryConvert('${item.id}')">重试</button>
      </div>`;
  }

  // 错误信息
  const errorHTML = item.status === 'error' && item.error
    ? `<div style="padding:4px 8px 6px;font-size:10px;color:var(--danger);line-height:1.4;">${escapeHtml(item.error)}</div>`
    : '';

  card.innerHTML = `
    <span class="img-status ${statusClass}">${statusText}</span>
    <img class="img-thumb" ${thumbSrc ? `src="${thumbSrc}"` : ''} alt="${escapeHtml(item.name)}" loading="lazy"
         onerror="this.style.background='var(--gray-200)'">
    <button class="img-del" onclick="removeImage('${item.id}')" title="删除">✕</button>
    <div class="img-info">
      <div class="img-name">${escapeHtml(trimName(item.name))}${fmtTag}</div>
      <div class="img-meta">
        <span>${item.width && item.height ? item.width + '×' + item.height : '加载中…'}</span>
        <span>${formatBytes(item.size)}</span>
      </div>
      ${sizeCompareHTML}
    </div>
    ${errorHTML}
    ${actionsHTML}
    ${progressBar}
  `;

  return card;
}

function trimName(name, maxLen = 18) {
  if (name.length <= maxLen) return name;
  const ext = name.lastIndexOf('.') > 0 ? name.slice(name.lastIndexOf('.')) : '';
  return name.slice(0, maxLen - 3 - ext.length) + '…' + ext;
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/* ================================================================
   拖拽排序
================================================================ */
let _dragSrcId = null;

function bindDragSort() {
  const cards = DOM.imageGrid.querySelectorAll('.img-card');
  cards.forEach(card => {
    card.setAttribute('draggable', 'true');
    card.addEventListener('dragstart', onDragStart);
    card.addEventListener('dragover',  onDragOver);
    card.addEventListener('dragleave', onDragLeave);
    card.addEventListener('drop',      onDrop);
    card.addEventListener('dragend',   onDragEnd);
  });
}

function onDragStart(e) {
  _dragSrcId = this.dataset.id;
  this.classList.add('dragging');
  e.dataTransfer.effectAllowed = 'move';
}
function onDragOver(e) {
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
  this.classList.add('drag-target');
}
function onDragLeave() {
  this.classList.remove('drag-target');
}
function onDrop(e) {
  e.preventDefault();
  this.classList.remove('drag-target');
  const targetId = this.dataset.id;
  if (!_dragSrcId || _dragSrcId === targetId) return;

  const srcIdx = state.images.findIndex(i => i.id === _dragSrcId);
  const tgtIdx = state.images.findIndex(i => i.id === targetId);
  if (srcIdx < 0 || tgtIdx < 0) return;

  // 交换位置
  const [moved] = state.images.splice(srcIdx, 1);
  state.images.splice(tgtIdx, 0, moved);
  renderGrid();
}
function onDragEnd() {
  this.classList.remove('dragging');
  _dragSrcId = null;
}

/* ================================================================
   图片管理操作
================================================================ */
function removeImage(id) {
  state.images = state.images.filter(i => i.id !== id);
  renderGrid();
  updateStats();
}

/* ================================================================
   格式按钮
================================================================ */
function updateFormatButtons(activeFmt) {
  document.querySelectorAll('.fmt-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.fmt === activeFmt);
  });
}

function updateQualityDisplay(val) {
  DOM.qualitySlider.value = val;
  DOM.qualityVal.textContent = val;
}

function checkFormatTip(fmt) {
  const tip = getFormatTip(fmt);
  if (DOM.formatTip) {
    DOM.formatTip.textContent = tip;
    DOM.formatTip.classList.toggle('visible', !!tip);
  }
}

/* ================================================================
   一键转换
================================================================ */
async function startConvertAll() {
  if (state.converting) return;
  if (state.images.length === 0) {
    showToast('请先上传图片', 'warning');
    return;
  }

  const targets = state.images.filter(i => i.status !== 'done');
  if (targets.length === 0) {
    showToast('所有图片已转换完毕', 'success');
    return;
  }

  state.converting = true;
  DOM.btnConvert.disabled = true;
  DOM.overallProgress.classList.add('visible');
  updateProgressBar(0, targets.length);

  let doneCount = 0;
  for (const item of targets) {
    await convertOne(item);
    doneCount++;
    updateProgressBar(doneCount, targets.length);
    renderGrid();
    updateStats();
  }

  state.converting = false;
  DOM.btnConvert.disabled = false;

  const failed = state.images.filter(i => i.status === 'error').length;
  const ok     = state.images.filter(i => i.status === 'done').length;
  if (failed === 0) {
    showToast(`全部 ${ok} 张转换完成！`, 'success');
  } else {
    showToast(`完成 ${ok} 张，失败 ${failed} 张`, 'warning');
  }

  updateStats();
}

async function convertOne(item) {
  item.status = 'running';
  item.error  = null;
  renderGrid();

  try {
    const fmt  = item.format || state.globalFormat;
    const blob = await convertImage(item.file, {
      format:    fmt,
      quality:   state.globalQuality,
      keepAlpha: state.keepAlpha
    });
    item.resultBlob = blob;
    item.resultSize = blob.size;
    item.status     = 'done';
  } catch (err) {
    item.status = 'error';
    item.error  = err.message || '转换失败';
    console.error('[converter] failed:', item.name, err);
  }
}

/* 单张重试 */
async function retryConvert(id) {
  const item = state.images.find(i => i.id === id);
  if (!item) return;
  await convertOne(item);
  renderGrid();
  updateStats();
}

/* ================================================================
   进度条
================================================================ */
function updateProgressBar(done, total) {
  const pct = total > 0 ? Math.round(done / total * 100) : 0;
  DOM.progressBarFill.style.width = pct + '%';
  DOM.progressText.textContent = `${done} / ${total} (${pct}%)`;
}

/* ================================================================
   下载操作
================================================================ */
function downloadSingle(id) {
  const item = state.images.find(i => i.id === id);
  if (!item || !item.resultBlob) { showToast('文件尚未转换', 'warning'); return; }
  const fmt      = item.format || state.globalFormat;
  const filename = replaceExt(item.name, fmt);
  downloadBlob(item.resultBlob, filename);
}

async function handleZipDownload() {
  const done = state.images.filter(i => i.status === 'done' && i.resultBlob);
  if (done.length === 0) {
    showToast('还没有转换完成的图片', 'warning');
    return;
  }
  DOM.btnZipDownload.disabled = true;
  DOM.btnZipDownload.textContent = '打包中…';
  try {
    const files = done.map(item => ({
      name: replaceExt(item.name, item.format || state.globalFormat),
      blob: item.resultBlob
    }));
    await downloadZip(files, 'converted-images.zip');
    showToast(`已打包 ${files.length} 张图片`, 'success');
  } catch (err) {
    showToast('打包下载失败：' + err.message, 'error');
  } finally {
    DOM.btnZipDownload.disabled = false;
    DOM.btnZipDownload.innerHTML = '⬇ 打包下载全部 ZIP';
  }
}

/* ================================================================
   预览模态框
================================================================ */
function openPreview(id) {
  const item = state.images.find(i => i.id === id);
  if (!item || !item.resultBlob) return;

  const url = URL.createObjectURL(item.resultBlob);
  DOM.modalImg.src = url;
  DOM.modalImg.onload = () => URL.revokeObjectURL(url);
  DOM.modalTitle.textContent = replaceExt(item.name, item.format || state.globalFormat);
  DOM.modalMeta.textContent  =
    `${item.width}×${item.height} · ${formatBytes(item.resultSize)} · ${(item.format || state.globalFormat).toUpperCase()}`;

  DOM.modalDownload.onclick = () => downloadSingle(id);
  DOM.modalOverlay.classList.add('open');
  document.body.style.overflow = 'hidden';
}

function closeModal() {
  DOM.modalOverlay.classList.remove('open');
  document.body.style.overflow = '';
  setTimeout(() => { DOM.modalImg.src = ''; }, 300);
}

/* ================================================================
   重置全部
================================================================ */
function resetAll() {
  if (state.converting) return;
  if (!confirm('确定重置所有内容？上传的图片和转换结果均会清空')) return;
  state.images = [];
  DOM.overallProgress.classList.remove('visible');
  renderGrid();
  updateStats();
  showToast('已重置', 'info');
}

/* ================================================================
   更新按钮状态
================================================================ */
function updateStats() {
  const total  = state.images.length;
  const done   = state.images.filter(i => i.status === 'done').length;

  // 按钮状态
  DOM.btnZipDownload.disabled = done === 0;
  DOM.btnConvert.disabled     = state.converting || total === 0;
}

/* ================================================================
   全局暴露（供 HTML onclick 调用）
================================================================ */
window.removeImage     = removeImage;
window.downloadSingle  = downloadSingle;
window.openPreview     = openPreview;
window.retryConvert    = retryConvert;
