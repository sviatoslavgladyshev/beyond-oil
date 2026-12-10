// Slide 15. Source: IMF Country Report No. 25/327, Table 1 (p. 27) and Table 3a (p. 29).
const YEARS = [2023, 2024, 2025, 2026, 2027, 2028, 2029, 2030];
const HYDRO = [257.0, 299.8, 260.8, 248.7, 248.3, 250.7, 253.4, 255.1]; // AED billion
const TOTAL = [546.6, 564.4, 592.9, 601.9, 647.4, 701.7, 752.3, 800.2]; // AED billion
const CRUDE = [3.0, 2.9, 3.1, 3.4, 3.7, 3.8, 4.0, 4.1]; // million barrels per day
const share = HYDRO.map((h, i) => Math.round((100 * h) / TOTAL[i]));

function line(el, data, max, ticks, fmt, label) {
  const W = 690, H = 290, L = 44, R = 62, T = 26, B = 34;
  const x = i => L + (i * (W - L - R)) / 7, y = v => H - B - (v * (H - T - B)) / max;
  const pts = (a, b) => data.slice(a, b).map((v, i) => `${x(a + i)} ${y(v)}`).join('L');
  let s = `<svg data-wipe width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${label}: ${YEARS.map((q, i) => `${q} ${fmt(data[i])}`).join(', ')}">`;
  for (const t of ticks) s += `<path d="M${L} ${y(t)}H${W - R}" stroke="${t ? '#DDD3BF' : '#8A7F6A'}"/><text x="${L - 10}" y="${y(t) + 6}" font-size="17" text-anchor="end">${t}</text>`;
  YEARS.forEach((q, i) => { if (i % 2 || i === 0 || i === 7) s += `<text x="${x(i)}" y="${H - 8}" font-size="17" text-anchor="middle">${q}</text>`; });
  // three kinds of figure: reported (solid), IMF estimate for 2025 (dashed), IMF projection (dotted, shaded)
  const yb = H - B;
  s = s.replace('>', `><rect x="${x(2)}" y="${T}" width="${x(7) - x(2)}" height="${yb - T}" fill="#EADFCB" opacity=".6"/>`);
  s += `<path d="M${pts(0, 2)}" fill="none" stroke="#171B1D" stroke-width="4"/><path d="M${pts(1, 3)}" fill="none" stroke="#171B1D" stroke-width="3.5" stroke-dasharray="12 7"/><path d="M${pts(2, 8)}" fill="none" stroke="#171B1D" stroke-width="3.5" stroke-dasharray="1 8" stroke-linecap="round"/>`;
  s += `<g font-size="17"><text x="${x(0) + 4}" y="${yb - 34}">Reported</text><text x="${x(2) - 4}" y="${yb - 10}" text-anchor="end">Estimate, 2025</text><text x="${(x(2) + x(7)) / 2}" y="${yb - 10}" text-anchor="middle">Projections, 2026–2030</text></g><circle cx="${x(2)}" cy="${y(data[2])}" r="5" fill="#A68A64"/>`;
  for (const i of [1, 7]) s += `<circle cx="${x(i)}" cy="${y(data[i])}" r="6" fill="${i === 1 ? '#171B1D' : '#F5F1E8'}" stroke="#171B1D" stroke-width="3"/><text x="${i === 1 ? x(i) : x(i) + 14}" y="${i === 1 ? y(data[i]) - 15 : y(data[i]) + 8}" font-size="23" font-weight="640" text-anchor="${i === 1 ? 'middle' : 'start'}">${fmt(data[i])}</text>`;
  s += '<g class="tip" style="display:none"><path stroke="#8A7F6A"/><circle r="6" fill="#A68A64"/><rect width="150" height="34" fill="#171B1D"/><text font-size="18" style="fill:#F5F1E8" text-anchor="middle"></text></g></svg>';
  el.innerHTML = s;
  const svg = el.firstChild, tip = svg.querySelector('.tip');
  svg.onmousemove = e => {
    const r = svg.getBoundingClientRect(), px = ((e.clientX - r.left) / r.width) * W;
    const i = Math.max(0, Math.min(7, Math.round(((px - L) / (W - L - R)) * 7)));
    const cx = x(i), cy = y(data[i]), bx = Math.max(0, Math.min(W - 150, cx - 75));
    tip.style.display = '';
    tip.children[0].setAttribute('d', `M${cx} ${T}V${H - B}`);
    tip.children[1].setAttribute('cx', cx); tip.children[1].setAttribute('cy', cy);
    tip.children[2].setAttribute('x', bx); tip.children[2].setAttribute('y', H - B - 48);
    tip.children[3].setAttribute('x', bx + 75); tip.children[3].setAttribute('y', H - B - 25);
    tip.children[3].textContent = `${YEARS[i]}: ${fmt(data[i])}`;
  };
  svg.onmouseleave = () => { tip.style.display = 'none'; };
}
export function charts() {
  line(document.querySelector('#c1'), share, 60, [0, 20, 40, 60], v => v + '%', 'Hydrocarbon share of government revenue');
  line(document.querySelector('#c2'), CRUDE, 5, [0, 1, 2, 3, 4, 5], v => v.toFixed(1), 'Crude oil production in million barrels per day');
}
