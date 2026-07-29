"use client";

import { useEffect, useMemo, useState } from "react";
import { Search, Upload, X, ChevronRight, Trophy, Users, Target, MapPin, RotateCcw, ArrowUpRight } from "lucide-react";

const POSITIONS = ["OG", "OO", "CG", "CO"];
const BASE = process.env.NEXT_PUBLIC_BASE_PATH || "";
const clean = (value = "") => value.normalize?.("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9 ]/g, "").replace(/\s+/g, " ").trim().toLowerCase();
const display = (value = "") => value.replace(/ï¿½ï¿½ï¸/g, "◈").replace(/â„¹ï¸/g, "ℹ").replace(/PACÃFICO/g, "PACÍFICO");

function parseTSV(text) {
  return text.split(/\r?\n/).map(line => line.trim()).filter(Boolean).map(line => {
    const [venue, ...teams] = line.split("\t");
    return teams.length >= 4 ? { venue: venue.trim(), teams: teams.slice(0, 4).map(t => t.trim()) } : null;
  }).filter(Boolean);
}

function indexDraw(draw) {
  const index = new Map();
  draw.forEach(room => room.teams.forEach((team, i) => index.set(clean(typeof team === "string" ? team : team.name), {
    venue: room.venue || room.room || `Sala ${room.room}`,
    bracket: room.bracket,
    position: POSITIONS[i],
    rivals: room.teams.filter((_, j) => i !== j).map(t => display(typeof t === "string" ? t : t.name)),
  })));
  return index;
}

function calculate(standings, r7, r8) {
  const r7Index = indexDraw(r7.map(room => ({ ...room, venue: room.venue || `Sala ${room.room}`, teams: room.teams })));
  const r8Index = indexDraw(r8);
  const all = new Map(standings.map(team => [clean(team.name), { name: display(team.name), r6: team.total_points, rounds: team.rounds || [] }]));
  [...r7Index.keys(), ...r8Index.keys()].forEach(key => { if (!all.has(key)) all.set(key, { name: key.toUpperCase(), r6: 0, rounds: [] }); });
  const teams = [...all.entries()].map(([key, base]) => {
    const seven = r7Index.get(key), eight = r8Index.get(key);
    const min = base.r6;
    const max = base.r6 + (seven ? 3 : 0) + (eight ? 3 : 0);
    const probableR7 = seven ? (() => {
      const room = r7.find(r => r.teams.some(t => clean(typeof t === "string" ? t : t.name) === key));
      if (!room) return 1.5;
      const sorted = room.teams.map(t => Number(typeof t === "string" ? base.r6 : t.points ?? 0)).sort((a,b) => b-a);
      const own = room.teams.find(t => clean(typeof t === "string" ? t : t.name) === key);
      const p = Number(typeof own === "string" ? base.r6 : own.points ?? base.r6);
      const positions = sorted.map((v,i) => v === p ? 3-i : null).filter(v => v !== null);
      return positions.reduce((a,b) => a+b,0) / positions.length;
    })() : 0;
    const projected = base.r6 + probableR7 + (eight ? 1.5 : 0);
    return { key, ...base, r7: seven, r8: eight, min, max, probableR7, projected };
  });
  teams.forEach(team => {
    team.best = 1 + teams.filter(other => other.key !== team.key && other.min > team.max).length;
    team.worst = 1 + teams.filter(other => other.key !== team.key && other.max > team.min).length;
  });
  return teams.sort((a,b) => b.projected-a.projected || b.r6-a.r6 || a.name.localeCompare(b.name));
}

export default function Home() {
  const [standings, setStandings] = useState([]), [r7, setR7] = useState([]), [r8, setR8] = useState([]);
  const [query, setQuery] = useState(""), [scope, setScope] = useState("all"), [selected, setSelected] = useState(null);
  const [showUpload, setShowUpload] = useState(false), [draft, setDraft] = useState(""), [ready, setReady] = useState(false);

  useEffect(() => { Promise.all([fetch(`${BASE}/standings.json`).then(r=>r.json()), fetch(`${BASE}/r7.json`).then(r=>r.json()), fetch(`${BASE}/draw_r8.tsv`).then(r=>r.text())]).then(([s,a,b]) => {
    const stored = localStorage.getItem("cmude-r8-tsv"); setStandings(s); setR7(a); setDraft(stored || b); setR8(parseTSV(stored || b)); setReady(true);
  }); }, []);

  const teams = useMemo(() => calculate(standings, r7, r8), [standings,r7,r8]);
  const filtered = teams.filter(t => (!query || clean(t.name).includes(clean(query))) && (scope === "all" || (scope === "r8" && t.r8) || (scope === "bubble" && t.best <= 32 && t.worst > 32)));
  const top = teams[0], selectedTeam = teams.find(t => t.key === selected);
  const applyDraw = () => { const parsed=parseTSV(draft); if (!parsed.length) return; setR8(parsed); localStorage.setItem("cmude-r8-tsv",draft); setShowUpload(false); };
  const resetDraw = async () => { const text=await fetch(`${BASE}/draw_r8.tsv`).then(r=>r.text()); setDraft(text); setR8(parseTSV(text)); localStorage.removeItem("cmude-r8-tsv"); };

  if (!ready) return <main className="loading"><div className="mark">C</div><p>Calculando escenarios…</p></main>;
  return <main>
    <header>
      <div className="brand"><div className="mark">C</div><div><strong>CMUDE</strong><span>Quito 2026 · Open</span></div></div>
      <button className="upload" onClick={()=>setShowUpload(true)}><Upload size={17}/> Actualizar draw R8</button>
    </header>

    <section className="hero">
      <div><div className="eyebrow"><span></span> TABULACIÓN EN VIVO</div><h1>El panorama del torneo,<br/><em>sin adivinar.</em></h1><p>Explora el ranking base, los márgenes posibles de R7 y R8, y qué necesita cada equipo para subir.</p></div>
      <div className="hero-card"><span>Líder proyectado</span><strong>{top?.name}</strong><div><b>{top?.projected.toFixed(1)}</b><small>pts estimados</small></div></div>
    </section>

    <section className="stats">
      <article><Users/><div><span>Equipos</span><strong>{teams.length}</strong></div></article>
      <article><Target/><div><span>En R8</span><strong>{teams.filter(t=>t.r8).length}</strong></div></article>
      <article><Trophy/><div><span>Zona de break</span><strong>Top 32</strong></div></article>
      <article><MapPin/><div><span>Salas cargadas</span><strong>{r8.length}</strong></div></article>
    </section>

    <section className="ranking">
      <div className="section-head"><div><span>CLASIFICACIÓN</span><h2>Ranking y escenarios</h2></div><p>Los valores en violeta son proyecciones, no resultados oficiales.</p></div>
      <div className="toolbar"><div className="search"><Search size={18}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Buscar equipo…"/></div><div className="tabs">{[["all","Todos"],["r8","Juegan R8"],["bubble","Burbuja top 32"]].map(([k,v])=><button className={scope===k?"active":""} onClick={()=>setScope(k)} key={k}>{v}</button>)}</div></div>
      <div className="table-wrap"><table><thead><tr><th>#</th><th>Equipo</th><th>R6</th><th>Margen R7</th><th>Margen R8</th><th>Post R8</th><th>Rango tab</th><th>Sala R8</th><th></th></tr></thead><tbody>
        {filtered.map((t,i)=><tr key={t.key} onClick={()=>setSelected(t.key)}><td><span className={`rank ${i<3?"podium":""}`}>{i+1}</span></td><td><strong>{t.name}</strong><small>{t.r8?.position || (t.r7?"Jugó R7":"Fuera del draw")}</small></td><td className="numeric">{t.r6}</td><td><span className={t.r7?"range":"muted"}>{t.r7?"+0 — +3":"—"}</span></td><td><span className={t.r8?"range mint":"muted"}>{t.r8?"+0 — +3":"—"}</span></td><td><b>{t.min}–{t.max}</b></td><td><b>{t.best}–{t.worst}</b></td><td>{t.r8?<span className="venue">{t.r8.venue}</span>:<span className="muted">Fuera</span>}</td><td><ChevronRight size={18}/></td></tr>)}
      </tbody></table>{!filtered.length&&<div className="empty">No hay equipos que coincidan con el filtro.</div>}</div>
    </section>

    {selectedTeam&&<div className="overlay" onMouseDown={e=>e.target===e.currentTarget&&setSelected(null)}><aside><button className="close" onClick={()=>setSelected(null)}><X/></button><div className="detail-kicker">PERFIL DEL EQUIPO</div><h2>{selectedTeam.name}</h2><div className="scoreband"><div><span>Base R6</span><strong>{selectedTeam.r6}</strong></div><ArrowUpRight/><div><span>Rango post R8</span><strong>{selectedTeam.min}–{selectedTeam.max}</strong></div></div><h3>Trayectoria</h3>{[["R7",selectedTeam.r7],["R8",selectedTeam.r8]].map(([round,info])=><div className="round" key={round}><b>{round}</b>{info?<div><strong>{info.venue}</strong><span>{info.position} · Rivales: {info.rivals.join(", ")}</span></div>:<div><strong>No participa</strong><span>Sin margen adicional</span></div>}</div>)}<div className="chance"><span>Rango posible en el tab</span><strong>#{selectedTeam.best} — #{selectedTeam.worst}</strong><p>Mejor caso: obtiene el máximo y sus rivales directos el mínimo. Peor caso: ocurre lo contrario.</p></div></aside></div>}

    {showUpload&&<div className="overlay"><div className="modal"><button className="close" onClick={()=>setShowUpload(false)}><X/></button><div className="detail-kicker">ACTUALIZAR DATOS</div><h2>Cargar draw de R8</h2><p>Pega una fila por sala: <code>sala ↹ OG ↹ OO ↹ CG ↹ CO</code>. También puedes seleccionar un archivo TSV.</p><label className="file"><Upload size={18}/> Elegir archivo<input type="file" accept=".tsv,.txt" onChange={e=>{const f=e.target.files[0];if(f)f.text().then(setDraft)}}/></label><textarea value={draft} onChange={e=>setDraft(e.target.value)} spellCheck="false"/><div className="modal-actions"><button className="ghost" onClick={resetDraw}><RotateCcw size={16}/> Restaurar</button><button className="primary" onClick={applyDraw}>Aplicar {parseTSV(draft).length} salas</button></div><small>El cambio queda guardado solo en este navegador.</small></div></div>}
    <footer><div className="mark">C</div><p>Herramienta independiente de análisis · Datos CMUDE Quito 2026</p><span>Actualizado con {r8.length} salas R8</span></footer>
  </main>;
}