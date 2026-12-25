'use strict';
// Little characters on a 32 x 32 grid: one shared face with blinking eyes on different bodies. All of it is fixed text, never data from a job.
const Icons = (() => {
  const dark = '#1B2B5C';
  let n = 0;
  const face = (x, y, c, w = 4) => `<g class="eyes" transform-origin="${x} ${y}"><ellipse cx="${x - w}" cy="${y}" rx="1.5" ry="1.9" fill="${c}"/><ellipse cx="${x + w}" cy="${y}" rx="1.5" ry="1.9" fill="${c}"/></g><path d="M${x - 1.7} ${y + 1.5}Q${x} ${y + 3.6} ${x + 1.7} ${y + 1.5}" stroke="${c}" stroke-width="1.3" stroke-linecap="round" fill="none"/><ellipse cx="${x - w - 2.5}" cy="${y + 2.5}" rx="1.5" ry=".95" fill="#FF9EC4"/><ellipse cx="${x + w + 2.5}" cy="${y + 2.5}" rx="1.5" ry=".95" fill="#FF9EC4"/>`;
  const box = (x, y, w, h, r, a, b) => { const g = 'g' + ++n; return `<linearGradient id="${g}" x2="0" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="url(#${g})"/>`; };
  const line = (d, c, w) => `<path d="${d}" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`;
  const TONES = [['#C9F2FF', '#5CC8F5'], ['#E6D6FF', '#A97BFF'], ['#FFE3C2', '#FFA24D'], ['#CFF8E1', '#3FD08C'], ['#FFD6E8', '#FF8FBF']];
  const kid = i => { const t = TONES[i % TONES.length]; return line('M16 7V3', '#E8F1FF', 2) + `<circle cx="16" cy="3" r="2.8" fill="${t[1]}"/>` + box(3, 6.5, 26, 23, 10, ...t) + face(16, 17, dark, 5); };
  const body = {
    bot: () => box(1, 13, 5, 9, 2.4, '#5CC8F5', '#2F7BFF') + box(26, 13, 5, 9, 2.4, '#5CC8F5', '#2F7BFF') + line('M16 8V4', '#BFE3FF', 1.8) + '<circle cx="16" cy="3" r="2.6" fill="#FF9EC4"/>' + box(3.5, 7, 25, 21, 9, '#FFFFFF', '#BFDDFF') + box(6.5, 10.5, 19, 14, 6.5, '#20408F', '#142A63') + face(16, 16.6, '#7FE4FF'),
    gen: () => { const g = 'g' + ++n; return `<linearGradient id="${g}" x2="0" y2="1"><stop stop-color="#FFE29A"/><stop offset="1" stop-color="#FF9BC2"/></linearGradient><path d="M16 3.5l3.9 8 8.8 1.2-6.4 6.1 1.6 8.7-7.9-4.2-7.9 4.2 1.6-8.7-6.4-6.1 8.8-1.2z" fill="url(#${g})" stroke="url(#${g})" stroke-width="4" stroke-linejoin="round"/>` + face(16, 16.6, dark); },
    cmd: () => box(2, 5, 28, 23, 6, '#DDFBEF', '#5FE0AE') + line('M7 10.5l3 2.5-3 2.5', '#0F6B4C', 2) + face(18.5, 17.5, dark, 3.8),
    build: () => box(4, 8, 24, 21, 7, '#FFD9B0', '#FF9F55') + '<path d="M5 12.5a11 10 0 0 1 22 0z" fill="#FFD43B"/>' + line('M2.8 12.8h26.4', '#F5B400', 3) + line('M16 2.6V9', '#F5B400', 3.4) + face(16, 19.6, dark),
    test: () => '<path d="M12.4 4v7L4.6 25a3.4 3.4 0 0 0 3 5h16.8a3.4 3.4 0 0 0 3-5L19.6 11V4z" fill="#EAF6FF"/><path d="M9.6 16h12.8l5 9a3.4 3.4 0 0 1-3 5H7.6a3.4 3.4 0 0 1-3-5z" fill="#7BE3B0"/>' + line('M11 3.4h10', '#BFD9F5', 3.4) + face(16, 22, dark, 3.8),
    lint: () => line('M22.6 22.6L29 29', '#FF9EC4', 4.6) + '<circle cx="14" cy="14" r="10.5" fill="#FFE1EF" stroke="#FF8FBF" stroke-width="3"/>' + face(14, 13, dark, 3.8),
    install: () => box(3, 6, 26, 23, 4.5, '#F0CFA0', '#CF9A5C') + '<path d="M13 6h6v7h-6z" fill="#FFF1D6"/>' + line('M3.6 12.6h24.8', '#A8743C', 1.2) + face(16, 19.4, dark),
    types: () => box(4, 2.5, 24, 27, 5, '#E3F0FF', '#8DB9FF') + '<path d="M8.5 2.5v27" stroke="#5B8DEF" stroke-width="2.6"/>' + line('M13 7.4h10.4M18.2 7.4v5', '#2F5FC4', 2.4) + face(18.2, 19, dark, 3.6),
    db: () => '<path d="M4 7v18a12 4.6 0 0 0 24 0V7z" fill="#B79BFF"/><ellipse cx="16" cy="7" rx="12" ry="4.6" fill="#F6F0FF"/>' + line('M4 22.6a12 4.6 0 0 0 24 0', '#7C5CE0', 1.3) + face(16, 17, dark),
    watch: () => '<path d="M5 12l.5-9.5L13 7zM27 12l-.5-9.5L19 7z" fill="#FFB84D" stroke="#FFB84D" stroke-width="1.5" stroke-linejoin="round"/>' + box(3.5, 5.5, 25, 24.5, 11, '#FFE7A8', '#FFB84D') + `<circle cx="10.8" cy="14.8" r="5.8" fill="#fff"/><circle cx="21.2" cy="14.8" r="5.8" fill="#fff"/><g class="eyes" transform-origin="16 14.8"><circle cx="11.3" cy="14.8" r="2.9" fill="${dark}"/><circle cx="20.7" cy="14.8" r="2.9" fill="${dark}"/></g><path d="M14 18.6h4l-2 3.8z" fill="#FF7A59" stroke="#FF7A59" stroke-linejoin="round"/>`,
    chrome: () => '<circle cx="16" cy="16" r="14" fill="#fff"/><path d="M16 16L3.88 9a14 14 0 0 1 24.24 0z" fill="#EA4335"/><path d="M16 16l12.12-7A14 14 0 0 1 16 30z" fill="#FBBC05"/><path d="M16 16v14A14 14 0 0 1 3.88 9z" fill="#34A853"/><circle cx="16" cy="16" r="9.5" fill="#fff"/><circle cx="16" cy="16" r="8" fill="#8CC0FF"/>' + face(16, 15, dark, 3.4),
    plug: () => line('M11 2v7M21 2v7', '#E8F1FF', 3.4) + line('M16 26v5', '#8FB8FF', 3.4) + box(4, 8, 24, 19, 7.5, '#DCE8FF', '#8FB8FF') + face(16, 16, dark),
  };
  const hub = 'M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12';
  const lab = 'M23.6 9.593L23.567 9.506 20.3.981A.851.851 0 0 0 19.964.576 .875.875 0 0 0 18.964.63 .875.875 0 0 0 18.674 1.07L16.469 7.818H7.538L5.332 1.07A.857.857 0 0 0 5.042.629 .875.875 0 0 0 4.042.575 .859.859 0 0 0 3.706.98L.433 9.502.4 9.588A6.066 6.066 0 0 0 2.412 16.598L2.454 16.628 7.43 20.355 11.391 23.35A1.009 1.009 0 0 0 12.611 23.35L16.573 20.355 21.579 16.606A6.068 6.068 0 0 0 23.6 9.593Z';
  const plate = (c, inner) => `<circle cx="16" cy="16" r="15.2" fill="${c}" stroke="#fff" stroke-width="1.6"/>${inner}`;
  const git = {
    github: plate('#fff', `<path transform="translate(4 4)" d="${hub}" fill="#181717"/>`),
    gitlab: plate('#fff', `<path transform="translate(4.6 5.2) scale(.95)" d="${lab}" fill="#FC6D26"/>`),
    'gitlab-own': plate('#4B2E9E', `<path transform="translate(4.6 4) scale(.95)" d="${lab}" fill="#FCA326"/><path d="M18 24.5l7-6 7 6V32H18z" fill="#fff" stroke="#4B2E9E" stroke-width="1.6" stroke-linejoin="round"/><path d="M23.4 31.4v-4.8h3.2v4.8z" fill="#4B2E9E"/>`),
    bitbucket: plate('#fff', '<path d="M6.5 8h19l-2.8 17H9.3z" fill="#2684FF" stroke="#2684FF" stroke-width="1.5" stroke-linejoin="round"/><path d="M13 13h6l-1.1 7h-3.8z" fill="#fff"/>'),
    git: plate('#fff', '<path d="M12 8v16M12 18q9 0 9-6" stroke="#DE4C36" stroke-width="2.6" fill="none"/><g fill="#DE4C36"><circle cx="12" cy="8" r="3"/><circle cx="12" cy="24" r="3"/><circle cx="21" cy="10" r="3"/></g>'),
  };
  const svg = (inner, size) => `<svg viewBox="0 0 32 32" width="${size}" height="${size}" aria-hidden="true">${inner}</svg>`;
  return {
    character: (k, size) => svg((body[k] || body.cmd)(), size),
    helper(m, size) {
      if (m.kind === 'agent') return svg(kid([...m.id].reduce((s, c) => s + c.charCodeAt(0), 0)), size);
      return svg((m.kind === 'watch' ? body.watch : m.kind === 'mcp' ? (m.type === 'chrome' ? body.chrome : body.plug) : body[m.type] && m.kind === 'cmd' ? body[m.type] : body.cmd)(), size);
    },
    git: (k, size) => svg(git[k] || git.git, size),
    file: k => ({ media: '<path d="M9.5 7.5l8 5-8 5z"/>', image: '<path d="M5.5 18l5-7 3 4 2-2.2 4 5.2zM15 8.6a1.6 1.6 0 1 1 3.2 0 1.6 1.6 0 1 1-3.2 0z"/>', doc: '<path d="M8 6h6l3.5 3.5V19H8z"/>' })[k],
  };
})();
