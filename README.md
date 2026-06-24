# 图片格式转换工具 — 部署与使用说明

## 项目简介

纯前端在线图片格式批量转换工具，无需后端服务器。所有图片处理均在用户浏览器本地完成，不上传任何第三方服务器，保护用户隐私。

## 文件结构

```
image-converter/
├── index.html          主页面（入口文件）
├── css/
│   └── style.css       全部样式（含响应式适配）
├── js/
│   ├── utils.js        工具函数（文件处理、ZIP下载等）
│   ├── converter.js    图片转换核心逻辑（Canvas + FileReader）
│   └── app.js          主应用逻辑（交互、状态管理）
└── README.md           本文件
```

---

## 本地打开方式

### 方式一：直接双击（推荐 Firefox）
直接双击 `index.html` 在浏览器中打开。

> ⚠️ Chrome/Edge 因安全策略限制，直接双击本地 HTML 文件部分功能可能受限（如 FileReader、Blob 下载等）。推荐使用以下方式：

### 方式二：VS Code Live Server（推荐）
1. 安装 VS Code 扩展「Live Server」
2. 右键 `index.html` → 选择「Open with Live Server」
3. 浏览器自动打开 `http://127.0.0.1:5500`

### 方式三：Python 本地服务器
在项目目录中打开终端，执行：
```bash
# Python 3
python -m http.server 8080
# 然后打开 http://localhost:8080
```

### 方式四：Node.js serve
```bash
npx serve .
# 或
npm install -g serve && serve .
```

---

## 部署到静态网站服务器

### 上传静态文件（Nginx / Apache）
将整个 `image-converter/` 目录上传到服务器 Web 根目录（如 `/var/www/html/`），配置域名指向即可访问。

无需任何后端环境（PHP/Node/Python 均不需要）。

### 部署到常见平台

| 平台 | 步骤 |
|------|------|
| GitHub Pages | 将目录上传到 GitHub 仓库，Settings → Pages → 选择分支，开启即可 |
| Vercel | 将目录导入 Vercel，Framework 选 Other，Root Directory 填 `image-converter`，直接部署 |
| Netlify | 拖拽 `image-converter/` 文件夹到 Netlify Drop 页面（https://app.netlify.com/drop） |
| 腾讯云 COS | 上传全部文件到 COS Bucket，开启静态网站托管，配置入口文档为 `index.html` |
| 阿里云 OSS | 上传文件至 OSS Bucket，开启静态页面，默认首页填 `index.html` |

---

## 可自定义修改说明

代码中标注了 `---- 可自定义区域 START/END ----` 注释，以下是常见修改项：

### 1. 修改主色调（css/style.css 顶部）
```css
:root {
  --primary:       #2563eb;   /* 主色，改为你的品牌色 */
  --primary-hover: #1d4ed8;   /* 悬停色，略深一点 */
  --primary-light: #eff6ff;   /* 浅底色，配合主色 */
}
```

### 2. 修改默认目标格式（js/app.js 顶部）
```js
const state = {
  globalFormat: 'webp',  // 改为 'jpg' / 'png' 等
  globalQuality: 85,     // 默认质量 0-100
  ...
};
```

### 3. 增减可选输出格式（index.html 格式按钮区）
找到注释 `可自定义区域：修改 data-fmt 增减可选格式`，增删 `<button class="fmt-btn" data-fmt="...">` 按钮即可。
同时在 `js/converter.js` 的 `FORMAT_MIME` 对象中添加对应的 MIME 类型映射。

### 4. 修改默认质量滑块值（index.html）
```html
<input type="range" id="qualitySlider" min="1" max="100" value="85">
```
修改 `value="85"` 为你想要的默认值。

### 5. 网站标题和描述（index.html）
```html
<title>图片格式转换工具 — 免费在线批量转换</title>
<meta name="description" content="...">
```

---

## 浏览器兼容性

| 浏览器 | 最低版本 | 备注 |
|--------|----------|------|
| Chrome / Edge | 80+ | 完整支持，推荐 |
| Firefox | 75+ | 完整支持 |
| Safari | 14+ | 基本支持，AVIF 需 Safari 16+ |
| iOS Safari | 14+ | 移动端完整支持 |

> AVIF 格式需要较新版本浏览器支持。工具会自动检测浏览器支持情况。

---

## 技术说明

- **图片转换**：使用 HTML5 Canvas API + `toBlob()` 实现，支持质量参数控制
- **ICO 格式**：纯 JavaScript 手动构建 ICO 二进制文件（含 16/32/256 三种尺寸）
- **批量下载**：使用 JSZip 库（CDN：cdnjs.cloudflare.com）生成 ZIP 文件
- **文件处理**：FileReader API 读取本地文件，URL.createObjectURL 实现预览和下载
- **拖拽排序**：HTML5 Drag and Drop API 实现图片卡片排序

---

## 常见问题

**Q：大图转换很慢怎么办？**  
A：Canvas 处理受限于浏览器性能。超过 20MB 的图片建议分批处理，或在性能更好的设备上操作。

**Q：GIF 转换后动画消失了？**  
A：Canvas 只能导出静帧，动图 GIF 目前转换为静图（取第一帧）。如需保留动画，暂不支持。

**Q：AVIF 格式无法转换？**  
A：部分浏览器（如 Safari < 16、Firefox < 93）不支持 AVIF 输出。请切换为 WebP 或 JPG。

**Q：能否离线使用？**  
A：ZIP 打包功能依赖 JSZip CDN（需联网首次加载后缓存）。可将 jszip.min.js 下载到本地替换 CDN 链接实现完全离线。
