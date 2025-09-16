/* Shared front-end logic across pages.
   - Handles drag & drop upload, previews, per-file progress, convert requests.
   - Uses real LibreOffice backend for convert.
   - To integrate real compressors, update /api/convert in server.js.
*/

/* CONFIG */
const API_BASE = '/api'; // if backend runs at same host:port. Change to full URL if needed.

/* Utilities */
const toMB = (n) => (n / 1024 / 1024).toFixed(2) + ' MB';
const extOf = name => (name.split('.').pop() || '').toLowerCase();

function qs(sel, ctx = document) { return ctx.querySelector(sel); }
function qsa(sel, ctx = document) { return Array.from(ctx.querySelectorAll(sel)); }

/* Common upload logic used by different pages */
class Uploader {
  constructor(options) {
    this.dropzone = options.dropzone;
    this.fileInput = options.fileInput;
    this.listContainer = options.listContainer;
    this.allowed = options.allowed || []; // extensions allowed
    this.maxSize = options.maxSize || 100 * 1024 * 1024;
    this.files = []; // {file, id, state}
    this.init();
  }

  init() {
    if (!this.dropzone || !this.fileInput) return;
    this.dropzone.addEventListener('click', () => this.fileInput.click());
    this.dropzone.addEventListener('keydown', e => { if (e.key === 'Enter') this.fileInput.click(); });

    this.dropzone.addEventListener('dragover', e => { e.preventDefault(); this.dropzone.classList.add('dragover'); });
    this.dropzone.addEventListener('dragleave', e => { e.preventDefault(); this.dropzone.classList.remove('dragover'); });
    this.dropzone.addEventListener('drop', e => { e.preventDefault(); this.dropzone.classList.remove('dragover'); if (e.dataTransfer.files.length) this.addFiles(e.dataTransfer.files); });

    this.fileInput.addEventListener('change', e => { if (e.target.files.length) this.addFiles(e.target.files); });
  }

  addFiles(list) {
    for (const f of list) {
      const ext = extOf(f.name);
      if (this.allowed.length && !this.allowed.includes(ext)) {
        alert(`Unsupported: ${f.name}`);
        continue;
      }
      if (f.size > this.maxSize) {
        alert(`File too large: ${f.name}`);
        continue;
      }
      const id = Date.now() + '_' + Math.random().toString(36).slice(2, 8);
      this.files.push({ id, file: f, state: 'idle' });
    }
    this.render();
  }

  render() {
    if (!this.listContainer) return;
    this.listContainer.innerHTML = '';
    this.files.forEach((entry, idx) => {
      const file = entry.file;
      const ext = extOf(file.name);
      const card = document.createElement('div');
      card.className = 'file-card';
      card.dataset.id = entry.id;

      const thumb = document.createElement('div'); thumb.className = 'thumb';
      if (file.type.startsWith('image/')) {
        const img = document.createElement('img'); img.style.maxWidth = '100%'; img.style.maxHeight = '100%';
        const fr = new FileReader(); fr.onload = e => img.src = e.target.result; fr.readAsDataURL(file);
        thumb.appendChild(img);
      } else {
        thumb.textContent = ext.toUpperCase();
      }

      const meta = document.createElement('div'); meta.className = 'file-meta';
      const title = document.createElement('b'); title.textContent = file.name;
      const sub = document.createElement('small'); sub.textContent = `${toMB(file.size)}`;
      meta.appendChild(title); meta.appendChild(sub);

      const controls = document.createElement('div'); controls.className = 'controls';

      // Select for convert targets
      const paramSel = document.createElement('select'); paramSel.className = 'select-format';
      const opts = this.getTargetsFor(ext);
      opts.forEach(o => { const op = document.createElement('option'); op.value = o; op.textContent = o.toUpperCase(); paramSel.appendChild(op); });
      const btn = document.createElement('button'); btn.className = 'btn'; btn.textContent = 'Convert';

      btn.addEventListener('click', () => {
        const param = paramSel.value;
        this.startSingle(entry.id, param, card, btn);
      });

      const progressWrap = document.createElement('div'); progressWrap.className = 'progress';
      const bar = document.createElement('i'); bar.style.width = '0%'; progressWrap.appendChild(bar);

      controls.appendChild(paramSel);
      controls.appendChild(btn);

      card.appendChild(thumb); card.appendChild(meta); card.appendChild(controls); card.appendChild(progressWrap);
      this.listContainer.appendChild(card);
    });
  }

  getTargetsFor(ext) {
    const map = {
      pdf: ['docx', 'pptx', 'jpg', 'png', 'txt'],
      docx: ['pdf', 'txt'],
      pptx: ['pdf'],
      jpg: ['png', 'webp', 'pdf'],
      jpeg: ['png', 'webp', 'pdf'],
      png: ['jpg', 'webp', 'pdf'],
      gif: ['webp', 'png', 'pdf'],
      svg: ['pdf', 'png'],
      txt: ['pdf', 'docx']
    };
    return map[ext] || ['pdf', 'jpg', 'png'];
  }

  startSingle(id, param, card, btn) {
    const entry = this.files.find(f => f.id === id); if (!entry) return;
    const file = entry.file;
    btn.disabled = true;
    btn.textContent = 'Converting...';
    const fd = new FormData(); fd.append('file', file);
    fd.append('target', param || 'pdf');

    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${API_BASE}/convert`, true);
    xhr.responseType = 'blob';
    const bar = card.querySelector('.progress > i');

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) {
        const pct = Math.round((e.loaded / e.total) * 100);
        bar.style.width = pct + '%';
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        let filename = `converted.${param}`;
        const disp = xhr.getResponseHeader('content-disposition') || '';
        const m = /filename="?([^"]+)"?/.exec(disp);
        if (m && m[1]) filename = m[1];
        const blob = xhr.response;
        downloadBlob(blob, filename);
        bar.style.width = '100%';
        btn.textContent = 'Done';
        setTimeout(() => { btn.disabled = false; btn.textContent = 'Convert'; bar.style.width = '0%'; }, 2000);
      } else {
        alert('Conversion failed: ' + xhr.statusText);
        btn.disabled = false; btn.textContent = 'Convert';
        bar.style.width = '0%';
      }
    };
    xhr.onerror = () => {
      alert('Network error');
      btn.disabled = false;
      btn.textContent = 'Convert';
      bar.style.width = '0%';
    };
    xhr.send(fd);
  }
}

function downloadBlob(blob, filename) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 5000);
}

/* Page initialization */
document.addEventListener('DOMContentLoaded', () => {
  // Image tools page
  const imgDrop = qs('#img-dropzone');
  const imgInput = qs('#img-file-input');
  const imgList = qs('#image-list');
  if (imgDrop && imgInput && imgList) {
    const imgUploader = new Uploader({
      dropzone: imgDrop,
      fileInput: imgInput,
      listContainer: imgList,
      allowed: ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg']
    });
    qs('#convert-images').addEventListener('click', () => {
      const target = qs('#image-target').value;
      imgUploader.files.forEach((entry) => {
        const card = imgList.querySelector(`[data-id="${entry.id}"]`);
        const btn = card.querySelector('button');
        const sel = card.querySelector('select');
        if (sel) sel.value = target;
        imgUploader.startSingle(entry.id, target, card, btn);
      });
    });
  }

  // PDF tools small embed selection
  qsa('[data-tool]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      const tool = btn.dataset.tool;
      const embed = qs('#tool-embed');
      embed.innerHTML = '';
      const html = `<div class="uploader"><p><strong>${tool}</strong> — demo inline uploader</p>
        <div class="dropzone small" id="mini-dropzone"><input id="mini-input" type="file" /></div>
        <div id="mini-list" class="file-list"></div>
      </div>`;
      embed.insertAdjacentHTML('beforeend', html);
      const miniDrop = qs('#mini-dropzone');
      const miniInput = qs('#mini-input');
      const miniList = qs('#mini-list');
      const miniUp = new Uploader({ dropzone: miniDrop, fileInput: miniInput, listContainer: miniList });
    });
  });
});