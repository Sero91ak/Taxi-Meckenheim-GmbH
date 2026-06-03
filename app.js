const STORAGE_KEY = 'tm_zeiterfassung_v1';
const fmt = new Intl.DateTimeFormat('de-DE', { dateStyle: 'full' });
const timeFmt = new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit' });
const dateFmt = new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium' });

const demo = () => ({
  company: {
    name: 'Taxi Meckenheim GmbH',
    address: 'Bahnhofstraße 10, 53340 Meckenheim',
    email: 'Malik_GmbH@outlook.de',
    notice: 'Erstellt für interne Arbeitszeit- und Lohnvorbereitung. Bitte monatlich prüfen und sichern.',
    adminPin: '9999'
  },
  employees: [
    { id: crypto.randomUUID(), name: 'Mitarbeiter 1', role: 'Fahrer', wage: 13.90, pin: '1234', note: 'Demo-Mitarbeiter – bitte ersetzen.' },
    { id: crypto.randomUUID(), name: 'Mitarbeiter 2', role: 'Disposition', wage: 13.90, pin: '2222', note: 'Demo-Mitarbeiter – bitte ersetzen.' }
  ],
  shifts: [],
  auditLog: []
});

let state = migrate(load());
let deferredPrompt = null;
let adminUnlocked = false;

function load(){
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || demo(); }
  catch { return demo(); }
}
function migrate(data){
  const fresh = demo();
  const migrated = data && typeof data === 'object' ? data : fresh;
  migrated.company = { ...fresh.company, ...(migrated.company || {}) };
  migrated.employees = Array.isArray(migrated.employees) ? migrated.employees : [];
  migrated.shifts = Array.isArray(migrated.shifts) ? migrated.shifts : [];
  migrated.auditLog = Array.isArray(migrated.auditLog) ? migrated.auditLog : [];
  migrated.shifts.forEach(s => {
    if (!Array.isArray(s.breaks)) s.breaks = [];
    if (!Array.isArray(s.editHistory)) s.editHistory = [];
  });
  return migrated;
}
function save(){ localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); renderAll(); }
function $(id){ return document.getElementById(id); }
function minutesBetween(a,b){ return Math.max(0, Math.round((new Date(b)-new Date(a))/60000)); }
function minutesToHM(min){
  const sign = min < 0 ? '-' : '';
  min = Math.abs(Math.round(min));
  return `${sign}${Math.floor(min/60)}:${String(min%60).padStart(2,'0')}`;
}
function isoLocalDate(d=new Date()) { return d.toISOString().slice(0,10); }
function monthValue(d=new Date()) { return d.toISOString().slice(0,7); }
function escapeHtml(str='') { return String(str).replace(/[&<>'"]/g, s => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[s])); }
function currentEmployee(){ return state.employees.find(e => e.id === $('employeeSelect').value); }
function activeShiftFor(empId){ return state.shifts.find(s => s.employeeId === empId && !s.end); }
function breakMinutes(shift){
  return (shift.breaks || []).reduce((sum,b) => sum + (b.end ? minutesBetween(b.start,b.end) : minutesBetween(b.start,new Date().toISOString())), 0);
}
function grossMinutes(shift){ return minutesBetween(shift.start, shift.end || new Date().toISOString()); }
function netMinutes(shift){ return Math.max(0, grossMinutes(shift) - breakMinutes(shift)); }
function employeeName(id){ return state.employees.find(e=>e.id===id)?.name || 'Unbekannt'; }
function employeeById(id){ return state.employees.find(e=>e.id===id); }
function kmDiff(s){
  const a = Number(s.kmStart || 0), b = Number(s.kmEnd || 0);
  return a && b && b >= a ? `${b-a} km` : '–';
}
function warningsFor(shift){
  const warnings = [];
  const gross = grossMinutes(shift);
  const breaks = breakMinutes(shift);
  if (gross > 6*60 && gross <= 9*60 && breaks < 30) warnings.push('Pause unter 30 Min.');
  if (gross > 9*60 && breaks < 45) warnings.push('Pause unter 45 Min.');
  if (gross > 10*60) warnings.push('über 10 Std. prüfen');
  const previous = state.shifts
    .filter(s => s.employeeId === shift.employeeId && s.end && new Date(s.end) < new Date(shift.start))
    .sort((a,b)=> new Date(b.end)-new Date(a.end))[0];
  if (previous) {
    const rest = minutesBetween(previous.end, shift.start);
    if (rest < 11*60) warnings.push(`Ruhezeit ${minutesToHM(rest)} < 11:00`);
  }
  return warnings;
}
function isCorrected(s){ return Array.isArray(s.editHistory) && s.editHistory.length > 0; }
function localDateTimeValue(iso){
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = n => String(n).padStart(2,'0');
  return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function dateTimeLocalToIso(value){
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}
function timeOnlyToIso(baseIso, value){
  const clean = String(value || '').trim();
  const match = clean.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const base = new Date(baseIso);
  base.setHours(Number(match[1]), Number(match[2]), 0, 0);
  return base.toISOString();
}
function breaksToTextarea(shift){
  return (shift.breaks || []).map(b => `${localDateTimeValue(b.start).slice(11)} - ${b.end ? localDateTimeValue(b.end).slice(11) : ''}`).join('\n');
}
function parseBreakTextarea(text, shiftStartIso){
  const lines = String(text || '').split('\n').map(x=>x.trim()).filter(Boolean);
  const parsed = [];
  for (const line of lines) {
    const match = line.match(/^(\d{1,2}:\d{2})\s*(?:-|–|—)\s*(\d{1,2}:\d{2})$/);
    if (!match) throw new Error(`Pausenzeile nicht erkannt: ${line}`);
    const start = timeOnlyToIso(shiftStartIso, match[1]);
    let end = timeOnlyToIso(shiftStartIso, match[2]);
    if (!start || !end) throw new Error(`Pausenzeit ungültig: ${line}`);
    if (new Date(end) <= new Date(start)) {
      const endDate = new Date(end);
      endDate.setDate(endDate.getDate() + 1);
      end = endDate.toISOString();
    }
    parsed.push({ start, end });
  }
  return parsed;
}
function changeSummary(before, after){
  const labels = {
    employeeId: 'Mitarbeiter', start: 'Start', end: 'Ende', shiftType: 'Schichtart', vehicle: 'Fahrzeug', plate: 'Kennzeichen',
    kmStart: 'Km Start', kmEnd: 'Km Ende', trips: 'Fahrten', notes: 'Notiz', breaks: 'Pausen'
  };
  const changed = [];
  Object.keys(labels).forEach(key => {
    if (JSON.stringify(before[key] ?? '') !== JSON.stringify(after[key] ?? '')) changed.push(labels[key]);
  });
  return changed.join(', ') || 'ohne Feldänderung';
}
function shiftSnapshot(s){
  return {
    employeeId: s.employeeId,
    start: s.start,
    end: s.end,
    breaks: (s.breaks || []).map(b => ({ start: b.start, end: b.end })),
    vehicle: s.vehicle || '',
    plate: s.plate || '',
    kmStart: s.kmStart || '',
    kmEnd: s.kmEnd || '',
    trips: s.trips || '',
    shiftType: s.shiftType || '',
    notes: s.notes || ''
  };
}

function renderAll(){
  $('todayLabel').textContent = fmt.format(new Date());
  renderSelectors();
  renderTerminal();
  renderActiveList();
  renderEmployees();
  renderDashboard();
  renderSettings();
  renderAdminPanel();
}
function renderSelectors(){
  const options = state.employees.map(e => `<option value="${e.id}">${escapeHtml(e.name)} – ${escapeHtml(e.role)}</option>`).join('');
  const allOption = '<option value="all">Alle Mitarbeiter</option>';
  ['employeeSelect','reportEmployee'].forEach(id => { const el=$(id); if(el) el.innerHTML = options || '<option>Keine Mitarbeiter</option>'; });
  $('filterEmployee').innerHTML = allOption + options;
}
function renderTerminal(){
  const emp = currentEmployee();
  const shift = emp ? activeShiftFor(emp.id) : null;
  const hasOpenBreak = shift?.breaks?.some(b=>!b.end);
  $('startShiftBtn').disabled = !emp || !!shift;
  $('pauseBtn').disabled = !shift;
  $('endShiftBtn').disabled = !shift;
  $('pauseBtn').textContent = hasOpenBreak ? 'Pause beenden' : 'Pause starten';
  $('terminalStatus').textContent = shift ? (hasOpenBreak ? 'In Pause' : 'Schicht läuft') : 'Bereit';
  if (shift) {
    $('activeShiftBox').classList.remove('hidden');
    $('activeShiftBox').innerHTML = `
      <strong>${escapeHtml(employeeName(shift.employeeId))}</strong><br>
      Start: ${timeFmt.format(new Date(shift.start))} Uhr · Brutto: ${minutesToHM(grossMinutes(shift))} · Pause: ${minutesToHM(breakMinutes(shift))} · Netto: ${minutesToHM(netMinutes(shift))}<br>
      Fahrzeug: ${escapeHtml(shift.vehicle || '–')} · Kennzeichen: ${escapeHtml(shift.plate || '–')}
    `;
  } else {
    $('activeShiftBox').classList.add('hidden');
    $('activeShiftBox').innerHTML = '';
  }
}
function renderActiveList(){
  const active = state.shifts.filter(s=>!s.end).sort((a,b)=> new Date(a.start)-new Date(b.start));
  if (!active.length) { $('activeList').className = 'list empty-state'; $('activeList').textContent = 'Noch keine aktive Schicht.'; return; }
  $('activeList').className = 'list';
  $('activeList').innerHTML = active.map(s=>`
    <div class="list-item">
      <div><strong>${escapeHtml(employeeName(s.employeeId))}</strong><small>${dateFmt.format(new Date(s.start))}, ${timeFmt.format(new Date(s.start))} Uhr · Netto ${minutesToHM(netMinutes(s))}</small></div>
      <span class="badge">${s.breaks?.some(b=>!b.end) ? 'Pause' : 'Aktiv'}</span>
    </div>`).join('');
}
function renderEmployees(){
  const box = $('employeeList');
  if (!state.employees.length) { box.className='list empty-state'; box.textContent='Noch keine Mitarbeiter angelegt.'; return; }
  box.className='list';
  box.innerHTML = state.employees.map(e=>`
    <div class="list-item">
      <div><strong>${escapeHtml(e.name)}</strong><small>${escapeHtml(e.role)} · ${Number(e.wage||0).toFixed(2)} €/Std. · PIN ${e.pin ? 'gesetzt' : 'nicht gesetzt'}</small><small>${escapeHtml(e.note || '')}</small></div>
      <button class="ghost danger-text" data-delete-emp="${e.id}">Entfernen</button>
    </div>`).join('');
}
function currentFilterRange(){
  let from = $('filterFrom').value || `${monthValue()}-01`;
  let to = $('filterTo').value || isoLocalDate();
  return { from, to, emp: $('filterEmployee').value || 'all' };
}
function filteredShifts(){
  const {from,to,emp} = currentFilterRange();
  const start = new Date(from + 'T00:00:00');
  const end = new Date(to + 'T23:59:59');
  return state.shifts.filter(s => {
    const d = new Date(s.start);
    return d >= start && d <= end && (emp === 'all' || s.employeeId === emp);
  }).sort((a,b)=> new Date(b.start)-new Date(a.start));
}
function renderDashboard(){
  if (!$('filterFrom').value) $('filterFrom').value = `${monthValue()}-01`;
  if (!$('filterTo').value) $('filterTo').value = isoLocalDate();
  const rows = filteredShifts();
  const totalNet = rows.reduce((sum,s)=>sum+netMinutes(s),0);
  const totalBreak = rows.reduce((sum,s)=>sum+breakMinutes(s),0);
  const warningCount = rows.reduce((sum,s)=>sum+warningsFor(s).length,0);
  $('statHours').textContent = minutesToHM(totalNet);
  $('statShifts').textContent = rows.length;
  $('statBreaks').textContent = minutesToHM(totalBreak);
  $('statWarnings').textContent = warningCount;
  const tbody = $('shiftsTable').querySelector('tbody');
  tbody.innerHTML = rows.map(s=>{
    const warns = warningsFor(s);
    const corrected = isCorrected(s) ? '<br><span class="badge mini">bearbeitet</span>' : '';
    return `<tr>
      <td>${dateFmt.format(new Date(s.start))}${corrected}</td>
      <td>${escapeHtml(employeeName(s.employeeId))}</td>
      <td>${timeFmt.format(new Date(s.start))}</td>
      <td>${s.end ? timeFmt.format(new Date(s.end)) : '<span class="badge">läuft</span>'}</td>
      <td>${minutesToHM(breakMinutes(s))}</td>
      <td><strong>${minutesToHM(netMinutes(s))}</strong></td>
      <td>${escapeHtml(s.vehicle || '–')}<br><small class="muted">${escapeHtml(s.plate || '')}</small></td>
      <td>${kmDiff(s)}</td>
      <td>${warns.length ? `<span class="warn">${escapeHtml(warns.join(' · '))}</span>` : '<span class="ok">OK</span>'}</td>
      <td><button class="ghost" data-open-shift="${s.id}">Details</button></td>
    </tr>`;
  }).join('') || '<tr><td colspan="10" class="muted">Keine Arbeitszeiten im gewählten Zeitraum.</td></tr>';
}
function renderSettings(){
  $('companyName').value = state.company.name || '';
  $('companyAddress').value = state.company.address || '';
  $('companyEmail').value = state.company.email || '';
  $('companyNotice').value = state.company.notice || '';
}
function renderAdminPanel(){
  if (!$('adminStatusText')) return;
  $('adminStatusText').innerHTML = adminUnlocked
    ? '<span class="ok">Admin ist freigeschaltet. Zeiten können in den Schichtdetails bearbeitet werden.</span>'
    : '<span class="muted">Admin ist gesperrt. Fahrer können nur buchen; Korrekturen sind nicht sichtbar.</span>';
  $('unlockAdminBtn').disabled = adminUnlocked;
  $('lockAdminBtn').disabled = !adminUnlocked;
  $('newAdminPin').disabled = !adminUnlocked;
  $('saveAdminPinBtn').disabled = !adminUnlocked;
  const recent = (state.auditLog || []).slice(-8).reverse();
  const box = $('auditList');
  if (!recent.length) { box.className='list empty-state'; box.textContent='Noch keine Admin-Korrekturen.'; return; }
  box.className = 'list audit-list';
  box.innerHTML = recent.map(a => `
    <div class="list-item">
      <div>
        <strong>${escapeHtml(a.summary || 'Korrektur')}</strong>
        <small>${new Date(a.at).toLocaleString('de-DE')} · ${escapeHtml(a.by || 'Admin')}</small>
        <small>${escapeHtml(a.reason || '')}</small>
      </div>
    </div>`).join('');
}
function startShift(){
  const emp = currentEmployee();
  if (!emp) return alert('Bitte Mitarbeiter auswählen.');
  const pin = $('pinInput').value.trim();
  if (emp.pin && pin !== emp.pin) return alert('PIN stimmt nicht.');
  if (activeShiftFor(emp.id)) return alert('Für diesen Mitarbeiter läuft bereits eine Schicht.');
  state.shifts.push({
    id: crypto.randomUUID(), employeeId: emp.id, start: new Date().toISOString(), end: null,
    breaks: [], vehicle: $('vehicleInput').value.trim(), plate: $('plateInput').value.trim(),
    kmStart: $('kmStartInput').value.trim(), kmEnd: '', shiftType: $('shiftTypeInput').value,
    notes: '', cash: '', card: '', trips: '', createdAt: new Date().toISOString(), editHistory: []
  });
  save();
}
function togglePause(){
  const emp = currentEmployee(); const shift = emp && activeShiftFor(emp.id); if(!shift) return;
  const open = shift.breaks.find(b=>!b.end);
  if (open) open.end = new Date().toISOString();
  else shift.breaks.push({ start: new Date().toISOString(), end: null });
  save();
}
function endShift(){
  const emp = currentEmployee(); const shift = emp && activeShiftFor(emp.id); if(!shift) return;
  const kmEnd = prompt('Kilometerstand Ende (optional):', shift.kmEnd || '');
  if (kmEnd !== null) shift.kmEnd = kmEnd.trim();
  const trips = prompt('Anzahl Fahrten (optional):', shift.trips || '');
  if (trips !== null) shift.trips = trips.trim();
  const notes = prompt('Notiz zur Schicht (optional):', shift.notes || '');
  if (notes !== null) shift.notes = notes.trim();
  shift.breaks.filter(b=>!b.end).forEach(b=>b.end = new Date().toISOString());
  shift.end = new Date().toISOString();
  shift.updatedAt = new Date().toISOString();
  save();
}
function addEmployee(){
  const name = $('empName').value.trim();
  if (!name) return alert('Bitte Namen eintragen.');
  state.employees.push({ id: crypto.randomUUID(), name, role: $('empRole').value, wage: Number($('empWage').value || 0), pin: $('empPin').value.trim(), note: $('empNote').value.trim() });
  ['empName','empWage','empPin','empNote'].forEach(id=>$(id).value='');
  save();
}
function showShiftDetails(id){
  const s = state.shifts.find(x=>x.id===id); if(!s) return;
  const warns = warningsFor(s);
  const historyRows = (s.editHistory || []).slice().reverse().map(h => `
    <tr><td>${new Date(h.at).toLocaleString('de-DE')}</td><td>${escapeHtml(h.by || 'Admin')}</td><td>${escapeHtml(h.reason || '–')}</td><td>${escapeHtml(h.summary || 'Korrektur')}</td></tr>
  `).join('');
  $('modalContent').innerHTML = `
    <p class="eyebrow">Schichtdetails</p>
    <h3>${escapeHtml(employeeName(s.employeeId))}</h3>
    <p class="muted">${dateFmt.format(new Date(s.start))} · ${escapeHtml(s.shiftType || 'Schicht')} ${isCorrected(s) ? '· Admin-korrigiert' : ''}</p>
    <div class="table-wrap"><table>
      <tbody>
        <tr><th>Start</th><td>${new Date(s.start).toLocaleString('de-DE')}</td></tr>
        <tr><th>Ende</th><td>${s.end ? new Date(s.end).toLocaleString('de-DE') : 'läuft'}</td></tr>
        <tr><th>Brutto</th><td>${minutesToHM(grossMinutes(s))}</td></tr>
        <tr><th>Pause</th><td>${minutesToHM(breakMinutes(s))}</td></tr>
        <tr><th>Netto</th><td><strong>${minutesToHM(netMinutes(s))}</strong></td></tr>
        <tr><th>Fahrzeug</th><td>${escapeHtml(s.vehicle || '–')} · ${escapeHtml(s.plate || '')}</td></tr>
        <tr><th>Kilometer</th><td>${escapeHtml(s.kmStart || '–')} bis ${escapeHtml(s.kmEnd || '–')} · ${kmDiff(s)}</td></tr>
        <tr><th>Fahrten</th><td>${escapeHtml(s.trips || '–')}</td></tr>
        <tr><th>Pausenblöcke</th><td>${(s.breaks||[]).map(b=>`${timeFmt.format(new Date(b.start))}–${b.end ? timeFmt.format(new Date(b.end)) : 'läuft'}`).join('<br>') || '–'}</td></tr>
        <tr><th>Hinweise</th><td>${warns.length ? `<span class="warn">${escapeHtml(warns.join(' · '))}</span>` : '<span class="ok">OK</span>'}</td></tr>
        <tr><th>Notiz</th><td>${escapeHtml(s.notes || '–')}</td></tr>
      </tbody>
    </table></div>
    ${historyRows ? `<h3 class="section-title">Änderungsprotokoll</h3><div class="table-wrap"><table><thead><tr><th>Zeitpunkt</th><th>Bearbeiter</th><th>Grund</th><th>Felder</th></tr></thead><tbody>${historyRows}</tbody></table></div>` : ''}
    <div class="button-row">
      ${adminUnlocked ? `<button class="primary" data-edit-shift="${s.id}">Zeiten bearbeiten</button><button class="danger" onclick="deleteShift('${s.id}')">Schicht löschen</button>` : '<span class="muted">Bearbeiten/Löschen nur nach Admin-Freischaltung in den Einstellungen.</span>'}
    </div>`;
  $('modal').classList.remove('hidden');
}
function showShiftEdit(id){
  const s = state.shifts.find(x=>x.id===id); if(!s) return;
  if (!adminUnlocked) return alert('Bitte zuerst Admin freischalten.');
  const empOptions = state.employees.map(e => `<option value="${e.id}" ${e.id === s.employeeId ? 'selected' : ''}>${escapeHtml(e.name)} – ${escapeHtml(e.role)}</option>`).join('');
  $('modalContent').innerHTML = `
    <p class="eyebrow">Admin-Korrektur</p>
    <h3>Arbeitszeit bearbeiten</h3>
    <p class="muted">Korrekturen werden mit Grund, Bearbeiter und Zeitpunkt im Änderungsprotokoll gespeichert.</p>
    <div class="form-grid edit-grid">
      <label>Mitarbeiter<select id="editEmployee">${empOptions}</select></label>
      <label>Schichtart<input id="editShiftType" value="${escapeHtml(s.shiftType || '')}" /></label>
      <label>Schichtbeginn<input id="editStart" type="datetime-local" value="${localDateTimeValue(s.start)}" /></label>
      <label>Schichtende<input id="editEnd" type="datetime-local" value="${localDateTimeValue(s.end)}" /></label>
      <label>Fahrzeug<input id="editVehicle" value="${escapeHtml(s.vehicle || '')}" /></label>
      <label>Kennzeichen<input id="editPlate" value="${escapeHtml(s.plate || '')}" /></label>
      <label>Kilometer Start<input id="editKmStart" type="number" min="0" value="${escapeHtml(s.kmStart || '')}" /></label>
      <label>Kilometer Ende<input id="editKmEnd" type="number" min="0" value="${escapeHtml(s.kmEnd || '')}" /></label>
      <label>Fahrten<input id="editTrips" type="number" min="0" value="${escapeHtml(s.trips || '')}" /></label>
      <label>Bearbeiter / Admin-Name<input id="editAdminBy" placeholder="z. B. Serhat / Büro" /></label>
      <label class="full-span">Pausen bearbeiten<textarea id="editBreaks" rows="4" placeholder="Je Zeile: 12:00 - 12:30">${escapeHtml(breaksToTextarea(s))}</textarea></label>
      <label class="full-span">Notiz<textarea id="editNotes" rows="3">${escapeHtml(s.notes || '')}</textarea></label>
      <label class="full-span">Korrekturgrund <textarea id="editReason" rows="3" placeholder="Pflicht: z. B. Fahrer hat Ende vergessen, Pause falsch eingetragen, Kilometer nachgetragen"></textarea></label>
    </div>
    <div class="button-row">
      <button class="primary" data-save-shift-edit="${s.id}">Korrektur speichern</button>
      <button class="ghost" data-open-shift="${s.id}">Abbrechen</button>
    </div>`;
}
function saveShiftEdit(id){
  const s = state.shifts.find(x=>x.id===id); if(!s) return;
  if (!adminUnlocked) return alert('Bitte zuerst Admin freischalten.');
  const reason = $('editReason').value.trim();
  if (!reason) return alert('Bitte Korrekturgrund eintragen.');
  const startIso = dateTimeLocalToIso($('editStart').value);
  const endIso = dateTimeLocalToIso($('editEnd').value);
  if (!startIso) return alert('Schichtbeginn ist ungültig.');
  if (endIso && new Date(endIso) <= new Date(startIso)) return alert('Schichtende muss nach dem Schichtbeginn liegen.');
  let breaks;
  try { breaks = parseBreakTextarea($('editBreaks').value, startIso); }
  catch (err) { return alert(err.message); }
  const before = shiftSnapshot(s);
  s.employeeId = $('editEmployee').value;
  s.shiftType = $('editShiftType').value.trim();
  s.start = startIso;
  s.end = endIso;
  s.breaks = breaks;
  s.vehicle = $('editVehicle').value.trim();
  s.plate = $('editPlate').value.trim();
  s.kmStart = $('editKmStart').value.trim();
  s.kmEnd = $('editKmEnd').value.trim();
  s.trips = $('editTrips').value.trim();
  s.notes = $('editNotes').value.trim();
  s.updatedAt = new Date().toISOString();
  const after = shiftSnapshot(s);
  const by = $('editAdminBy').value.trim() || 'Admin';
  const summary = changeSummary(before, after);
  const entry = { id: crypto.randomUUID(), shiftId: s.id, at: new Date().toISOString(), by, reason, summary, before, after };
  if (!Array.isArray(s.editHistory)) s.editHistory = [];
  s.editHistory.push(entry);
  state.auditLog.push(entry);
  save();
  showShiftDetails(id);
}
window.deleteShift = function(id){
  if (!adminUnlocked) return alert('Löschen ist nur mit Admin-Freischaltung möglich.');
  const s = state.shifts.find(x=>x.id===id);
  if(!s) return;
  const reason = prompt('Grund für das Löschen der Schicht:');
  if (!reason) return alert('Löschen abgebrochen. Ein Grund ist erforderlich.');
  if(confirm('Diese Schicht wirklich löschen?')) {
    state.auditLog.push({ id: crypto.randomUUID(), shiftId: id, at: new Date().toISOString(), by: 'Admin', reason, summary: `Schicht gelöscht: ${employeeName(s.employeeId)} ${new Date(s.start).toLocaleString('de-DE')}`, before: shiftSnapshot(s), after: null });
    state.shifts = state.shifts.filter(x=>x.id!==id);
    $('modal').classList.add('hidden');
    save();
  }
}
function csvEscape(v){ return `"${String(v ?? '').replaceAll('"','""')}"`; }
function exportCsv(){
  const rows = filteredShifts();
  const header = ['Datum','Mitarbeiter','Rolle','Start','Ende','Brutto','Pause','Netto','Fahrzeug','Kennzeichen','Km Start','Km Ende','Km Diff','Fahrten','Hinweise','Notiz','Admin korrigiert','Letzte Korrektur'];
  const lines = [header.map(csvEscape).join(';')];
  rows.forEach(s=>{
    const emp = employeeById(s.employeeId) || {};
    const lastEdit = (s.editHistory || []).slice(-1)[0];
    lines.push([
      dateFmt.format(new Date(s.start)), emp.name, emp.role, new Date(s.start).toLocaleString('de-DE'), s.end ? new Date(s.end).toLocaleString('de-DE') : '',
      minutesToHM(grossMinutes(s)), minutesToHM(breakMinutes(s)), minutesToHM(netMinutes(s)), s.vehicle, s.plate, s.kmStart, s.kmEnd, kmDiff(s), s.trips, warningsFor(s).join(' | '), s.notes,
      isCorrected(s) ? 'Ja' : 'Nein', lastEdit ? `${new Date(lastEdit.at).toLocaleString('de-DE')} – ${lastEdit.by}: ${lastEdit.reason}` : ''
    ].map(csvEscape).join(';'));
  });
  downloadBlob(lines.join('\n'), `taxi-meckenheim-arbeitszeiten-${isoLocalDate()}.csv`, 'text/csv;charset=utf-8');
}
function downloadBlob(content, filename, type){
  const blob = new Blob([content], {type});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = filename; a.click(); URL.revokeObjectURL(a.href);
}
function createReport(){
  const month = $('reportMonth').value || monthValue();
  const empId = $('reportEmployee').value;
  const emp = employeeById(empId);
  if(!emp) return alert('Bitte Mitarbeiter auswählen.');
  const start = new Date(month + '-01T00:00:00');
  const end = new Date(start); end.setMonth(end.getMonth()+1);
  const rows = state.shifts.filter(s => s.employeeId === empId && new Date(s.start) >= start && new Date(s.start) < end).sort((a,b)=>new Date(a.start)-new Date(b.start));
  const total = rows.reduce((sum,s)=>sum+netMinutes(s),0);
  const wage = Number(emp.wage||0);
  const gross = (total/60*wage).toFixed(2);
  $('reportOutput').innerHTML = `<div class="report-paper printable">
    <h2>${escapeHtml(state.company.name)}</h2>
    <p>${escapeHtml(state.company.address)} · ${escapeHtml(state.company.email)}</p>
    <h3>Arbeitszeit-Monatsbericht ${month}</h3>
    <p><strong>Mitarbeiter:</strong> ${escapeHtml(emp.name)} · ${escapeHtml(emp.role)} · <strong>Stundenlohn:</strong> ${wage.toFixed(2)} €</p>
    <table><thead><tr><th>Datum</th><th>Start</th><th>Ende</th><th>Pause</th><th>Netto</th><th>Fahrzeug</th><th>Hinweise</th><th>Korrektur</th></tr></thead><tbody>
    ${rows.map(s=>`<tr><td>${dateFmt.format(new Date(s.start))}</td><td>${timeFmt.format(new Date(s.start))}</td><td>${s.end?timeFmt.format(new Date(s.end)):'läuft'}</td><td>${minutesToHM(breakMinutes(s))}</td><td>${minutesToHM(netMinutes(s))}</td><td>${escapeHtml(s.vehicle||'–')}</td><td>${escapeHtml(warningsFor(s).join(' · ')||'OK')}</td><td>${isCorrected(s) ? 'Admin-korrigiert' : '–'}</td></tr>`).join('') || '<tr><td colspan="8">Keine Einträge.</td></tr>'}
    </tbody></table>
    <p><strong>Summe Nettoarbeitszeit:</strong> ${minutesToHM(total)} Stunden</p>
    <p><strong>Vorläufige Lohnsumme:</strong> ${gross} € brutto</p>
    <p>${escapeHtml(state.company.notice || '')}</p>
    <p style="margin-top:40px">Ort/Datum: ____________________________ &nbsp;&nbsp; Unterschrift Mitarbeiter: ____________________________</p>
    <p>Prüfung Arbeitgeber: ____________________________</p>
    <button onclick="window.print()">Drucken / als PDF speichern</button>
  </div>`;
}
function unlockAdmin(){
  const pin = $('adminPinInput').value.trim();
  if (!pin) return alert('Bitte Admin-PIN eingeben.');
  if (pin !== String(state.company.adminPin || '9999')) return alert('Admin-PIN stimmt nicht.');
  adminUnlocked = true;
  $('adminPinInput').value = '';
  renderAll();
}
function lockAdmin(){ adminUnlocked = false; renderAll(); }
function saveAdminPin(){
  if (!adminUnlocked) return alert('Bitte zuerst Admin freischalten.');
  const newPin = $('newAdminPin').value.trim();
  if (newPin.length < 4) return alert('Neue Admin-PIN bitte mindestens 4 Zeichen/Ziffern.');
  state.company.adminPin = newPin;
  $('newAdminPin').value = '';
  save();
  alert('Admin-PIN geändert. Bitte sicher notieren.');
}

function initEvents(){
  document.querySelectorAll('.nav-btn').forEach(btn=>btn.addEventListener('click',()=>{
    document.querySelectorAll('.nav-btn,.view').forEach(x=>x.classList.remove('active'));
    btn.classList.add('active'); $(btn.dataset.view).classList.add('active'); renderAll();
  }));
  ['employeeSelect','pinInput'].forEach(id=>$(id).addEventListener('input', renderTerminal));
  $('startShiftBtn').addEventListener('click', startShift);
  $('pauseBtn').addEventListener('click', togglePause);
  $('endShiftBtn').addEventListener('click', endShift);
  $('refreshBtn').addEventListener('click', renderAll);
  $('addEmpBtn').addEventListener('click', addEmployee);
  $('applyFilters').addEventListener('click', renderDashboard);
  $('exportCsvBtn').addEventListener('click', exportCsv);
  $('printBtn').addEventListener('click', () => window.print());
  $('createReportBtn').addEventListener('click', createReport);
  $('saveSettingsBtn').addEventListener('click', ()=>{ state.company = { ...state.company, name:$('companyName').value, address:$('companyAddress').value, email:$('companyEmail').value, notice:$('companyNotice').value }; save(); alert('Einstellungen gespeichert.'); });
  $('unlockAdminBtn').addEventListener('click', unlockAdmin);
  $('lockAdminBtn').addEventListener('click', lockAdmin);
  $('saveAdminPinBtn').addEventListener('click', saveAdminPin);
  $('exportBackupBtn').addEventListener('click', ()=> downloadBlob(JSON.stringify(state,null,2), `taxi-meckenheim-backup-${isoLocalDate()}.json`, 'application/json'));
  $('importBackupInput').addEventListener('change', e=>{
    const file=e.target.files[0]; if(!file) return;
    const r=new FileReader(); r.onload=()=>{ try{ state=migrate(JSON.parse(r.result)); save(); alert('Backup importiert.'); } catch { alert('Backup konnte nicht gelesen werden.'); } }; r.readAsText(file);
  });
  $('resetDemoBtn').addEventListener('click', ()=>{ if(confirm('Demo-Daten laden und aktuelle lokale Daten überschreiben?')) { state=demo(); adminUnlocked=false; save(); } });
  document.body.addEventListener('click', e=>{
    const del = e.target.closest('[data-delete-emp]');
    if(del){ const id=del.dataset.deleteEmp; if(confirm('Mitarbeiter entfernen? Zugehörige Schichten bleiben im Archiv, werden aber als Unbekannt angezeigt.')) { state.employees = state.employees.filter(e=>e.id!==id); save(); } }
    const open = e.target.closest('[data-open-shift]');
    if(open) showShiftDetails(open.dataset.openShift);
    const edit = e.target.closest('[data-edit-shift]');
    if(edit) showShiftEdit(edit.dataset.editShift);
    const saveEdit = e.target.closest('[data-save-shift-edit]');
    if(saveEdit) saveShiftEdit(saveEdit.dataset.saveShiftEdit);
  });
  $('modalClose').addEventListener('click', ()=> $('modal').classList.add('hidden'));
  $('modal').addEventListener('click', e=>{ if(e.target.id==='modal') $('modal').classList.add('hidden'); });
}

window.addEventListener('beforeinstallprompt', e=>{ e.preventDefault(); deferredPrompt=e; $('installBtn').classList.remove('hidden'); });
$('installBtn')?.addEventListener('click', async()=>{ if(deferredPrompt){ deferredPrompt.prompt(); deferredPrompt=null; $('installBtn').classList.add('hidden'); } });
if('serviceWorker' in navigator){ navigator.serviceWorker.register('./sw.js').catch(()=>{}); }
if(!$('reportMonth').value) $('reportMonth').value = monthValue();
initEvents();
save();
setInterval(renderAll, 60000);
