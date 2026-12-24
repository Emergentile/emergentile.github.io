const commands = `tar -xzf emergentilegui-2.0-dev-source.tar.gz
cd Emergentile2
make preview`;

const themeToggle = document.querySelector('#themeToggle');

function updateThemeToggle() {
  const dark = document.documentElement.dataset.theme === 'dark';
  themeToggle.setAttribute('aria-label', dark ? 'Switch to light theme' : 'Switch to dark theme');
  themeToggle.setAttribute('aria-pressed', String(dark));
  themeToggle.querySelector('span').textContent = dark ? '☀' : '☾';
}

themeToggle.addEventListener('click', () => {
  const nextTheme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = nextTheme;
  localStorage.setItem('emergentile-theme', nextTheme);
  updateThemeToggle();
});

updateThemeToggle();

if (localStorage.getItem('emergentile-owner') !== 'true') {
  document.querySelectorAll('.visitor-counter[data-src]').forEach(counter => {
    counter.src = counter.dataset.src;
  });
}

document.querySelector('#contributeForm').addEventListener('submit', event => {
  event.preventDefault();
  const username = document.querySelector('#githubUsername').value.trim().replace(/^@/, '');
  if (!username) return;
  const title = encodeURIComponent(`Contributor request: @${username}`);
  const body = encodeURIComponent(`Hi, I am @${username}.\n\nI would like to contribute to Emergentile.\n\nWhat I would like to work on:\n`);
  window.open(`https://github.com/Emergentile/emergentile.github.io/issues/new?title=${title}&body=${body}`, '_blank', 'noopener,noreferrer');
});

document.querySelector('#copyCommand').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(commands);
    const toast = document.querySelector('#toast');
    toast.classList.add('show');
    setTimeout(() => toast.classList.remove('show'), 1800);
  } catch (_) {
    window.prompt('Copy these commands:', commands);
  }
});

function setAvailability(link, isAvailable) {
  link.classList.toggle('unavailable', !isAvailable);
  if (isAvailable) {
    link.removeAttribute('aria-disabled');
    link.removeAttribute('title');
  } else {
    link.setAttribute('aria-disabled', 'true');
    link.title = 'This image has not been built on this download server';
  }
}

// Disable artifact links cleanly until the packaging script has placed files.
document.querySelectorAll('.artifact-link').forEach(async link => {
  try {
    const response = await fetch(link.getAttribute('href'), { method: 'HEAD' });
    setAvailability(link, response.ok);
  } catch (_) {
    // file:// previews cannot perform HEAD requests; preserve links there.
  }
});

// The self-hosted server exposes its local artifact inventory here. This keeps
// the UI in sync without copying multi-gigabyte ISO/IMG files into the site.
fetch('/api/downloads').then(response => response.ok ? response.json() : null).then(manifest => {
  if (!manifest?.artifacts) return;
  const available = new Set(manifest.artifacts.map(item => item.name));
  document.querySelectorAll('.artifact-link').forEach(link => {
    const name = link.getAttribute('href').split('/').pop();
    if (available.has(name)) setAvailability(link, true);
  });
}).catch(() => {});


function orderedParts(files) {
  const parts = Array.from(files).sort((a,b) => a.name.localeCompare(b.name));
  if (parts.length !== 2 || parts.some((part,i) =>
      !part.size || part.name !== 'emergentilegui-1-amd64.hybrid.part-0' + i)) {
    throw new Error('Choose the original part-00 and part-01 files together. Both must be nonempty.');
  }
  return parts;
}

const saveIso = document.getElementById('save-iso');
let isoUrl;
document.getElementById('iso-parts').addEventListener('change', event => {
  const status = document.getElementById('iso-status');
  if (isoUrl) URL.revokeObjectURL(isoUrl);
  saveIso.hidden = true;
  saveIso.removeAttribute('href');
  try {
    const parts = orderedParts(event.target.files);
    const image = new Blob(parts, {type:'application/octet-stream'});
    if (image.size !== parts[0].size + parts[1].size) throw new Error('Use the terminal instructions below.');
    isoUrl = URL.createObjectURL(image);
    saveIso.href = isoUrl;
    saveIso.hidden = false;
    status.textContent = 'Ready to save (' + (image.size / 1048576).toFixed(1) + ' MiB). Verify the checksum after saving.';
  } catch (error) { status.textContent = error.message; }
});

// Show direct links only for actual, published, single-file ISO assets.
fetch('https://api.github.com/repos/Emergentile/emergentile.github.io/releases')
  .then(response => response.ok ? response.json() : [])
  .then(releases => {
    const seen = new Set();
    for (const release of releases) {
      if (release.draft) continue;
      for (const asset of release.assets) {
        if (!/\.iso$/i.test(asset.name) || !asset.size || asset.state !== 'uploaded' ||
            !asset.browser_download_url.startsWith('https://github.com/Emergentile/emergentile.github.io/releases/download/')) continue;
        const arch = asset.name.match(/amd64|arm64|x86_64|aarch64/i)?.[0] || asset.name;
        if (seen.has(arch)) continue;
        seen.add(arch);
        const row = document.createElement('article');
        row.className = 'download-block';
        const info = document.createElement('p');
        info.textContent = release.tag_name + (release.prerelease ? ' (preview)' : '') + ' · ' + asset.name;
        const link = document.createElement('a');
        link.className = 'button primary';
        link.href = asset.browser_download_url;
        link.textContent = 'Download ISO · ' + (asset.size / 1048576).toFixed(0) + ' MiB';
        row.append(info, link);
        document.getElementById('release-isos').append(row);
      }
    }
  }).catch(() => {}); // The version 1 links above remain available offline from the API.
