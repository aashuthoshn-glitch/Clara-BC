(() => {
  const state = { token: null, staff: null, socket: null };

  document.addEventListener('DOMContentLoaded', () => {
    hydrateFromExistingSession();
    initHeader();
    initSocket();
    loadAllPanels();
  });

  function hydrateFromExistingSession(){
    // compatibility with existing flows
    const jwt = localStorage.getItem('token') || localStorage.getItem('staffToken');
    state.token = jwt || null;
    const ss = sessionStorage.getItem('staffData');
    if (ss){
      try { state.staff = JSON.parse(ss); } catch(_){}
    }
  }

  function initHeader(){
    const name = document.getElementById('staffName');
    const role = document.getElementById('staffRole');
    const avatar = document.getElementById('avatar');
    const logout = document.getElementById('logoutBtn');
    if (state.staff){
      name.textContent = state.staff.name || 'Staff';
      role.textContent = state.staff.department || 'Department';
      avatar.src = `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(state.staff.name||'S')}`;
    }
    logout?.addEventListener('click', () => {
      try{ localStorage.removeItem('token'); localStorage.removeItem('staffToken'); }catch(_){ }
      sessionStorage.removeItem('staffData');
      sessionStorage.removeItem('isLoggedIn');
      window.location.href = '/staff-login';
    });
  }

  function initSocket(){
    try {
      state.socket = io();
      const chip = document.getElementById('connChip');
      state.socket.on('connect', () => { chip.textContent = 'Connected'; chip.classList.remove('off'); chip.classList.add('on'); });
      state.socket.on('disconnect', () => { chip.textContent = 'Offline'; chip.classList.remove('on'); chip.classList.add('off'); });

      // incoming video-call requests (server already emits this event)
      state.socket.on('video-call-request', (req) => addIncoming(req));
      state.socket.on('new-call-request', (req) => addIncoming(req));
    } catch (_) {}
  }

  function authHeaders(){
    return state.token ? { 'Authorization': `Bearer ${state.token}` } : {};
  }

  async function loadAllPanels(){
    await Promise.all([
      loadTimetable(),
      loadIncomingCalls(),
      loadCallLog(),
      loadAppointments()
    ]);
  }

  // Timetable
  async function loadTimetable(){
    try{
      const res = await fetch('/api/timetable/my-timetable',{ headers: { ...authHeaders() }});
      const data = await res.json();
      renderTimetable(data?.timetable || null, data?.hasTimetable);
    }catch(_){ renderTimetable(null,false); }
  }
  function renderTimetable(tt, has){
    const root = document.getElementById('timetable');
    const upd = document.getElementById('ttUpdated');
    if (!has || !tt || !Array.isArray(tt.schedule)){
      root.innerHTML = '<div class="muted">No timetable yet</div>';
      upd.textContent = '';
      return;
    }
    upd.textContent = tt.lastUpdated ? new Date(tt.lastUpdated).toLocaleString() : '';
    const days = ['Monday','Tuesday','Wednesday','Thursday','Friday'];
    root.innerHTML = days.map(d => {
      const day = tt.schedule.find(s => (s.day||'').toLowerCase() === d.toLowerCase());
      const blocks = (day?.timeSlots||[]).map(s => `<div class="slot">${s.subject||s.activity||'—'}<br><span class="muted">${s.startTime||s.timeSlot?.start} - ${s.endTime||s.timeSlot?.end}</span></div>`).join('');
      return `<div class="day"><div class="muted" style="margin-bottom:6px">${d}</div>${blocks||'<div class="muted">No events</div>'}</div>`;
    }).join('');
  }

  // Calls incoming
  async function loadIncomingCalls(){
    // No explicit HTTP; rely on live events + empty state
    document.getElementById('incomingCalls').innerHTML = '<div class="muted">No incoming requests</div>';
  }
  function addIncoming(req){
    const box = document.getElementById('incomingCalls');
    if (box.querySelector('.muted')) box.innerHTML = '';
    const row = document.createElement('div');
    row.className = 'row';
    row.innerHTML = `<div class="meta"><div class="pill">Call</div><div>${req.clientName||'Client'}</div></div><div class="time">${new Date(req.requestTime||req.timestamp||Date.now()).toLocaleTimeString()}</div><button class="action" data-id="${req.requestId||req.callId}">View</button>`;
    box.prepend(row);
    document.getElementById('incomingCount').textContent = '';
  }

  // Call log
  async function loadCallLog(){
    try{
      const res = await fetch('/api/calls/my-calls',{ headers: { 'Content-Type':'application/json', ...authHeaders() }});
      if (!res.ok) throw new Error('unauth');
      const calls = await res.json();
      const box = document.getElementById('callLog');
      if (!Array.isArray(calls) || calls.length===0){ box.innerHTML = '<div class="muted">No calls yet</div>'; return; }
      document.getElementById('logCount').textContent = `${calls.length}`;
      box.innerHTML = calls.slice(0,6).map(c => `<div class="row"><div class="meta"><div class="pill ${c.decision==='rejected'?'red':''}">${c.decision||c.status||''}</div><div>${c.clientId?.name||'Client'}</div></div><div class="time">${new Date(c.createdAt).toLocaleTimeString()}</div></div>`).join('');
    }catch(_){ document.getElementById('callLog').innerHTML = '<div class="muted">Login to view call log</div>'; }
  }

  // Appointments (best-effort using model helpers if API not present). We’ll use upcoming via Appointment.findUpcoming on server if exposed; fallback empty.
  async function loadAppointments(){
    try{
      const res = await fetch('/api/appointments/upcoming',{ headers: { ...authHeaders() }});
      if (!res.ok) throw 0;
      const ap = await res.json();
      renderAppointments(ap);
    }catch(_){
      document.getElementById('appointments').innerHTML = '<div class="muted">No upcoming appointments endpoint</div>';
    }
  }
  function renderAppointments(items){
    const box = document.getElementById('appointments');
    if (!Array.isArray(items) || items.length===0){ box.innerHTML = '<div class="muted">No appointments</div>'; return; }
    document.getElementById('apptCount').textContent = `${items.length}`;
    box.innerHTML = items.slice(0,6).map(a => `<div class="row"><div class="meta"><div class="pill">${a.status||'Pending'}</div><div>${a.clientName||a.clientId?.name||'Client'}</div></div><div class="time">${formatAppt(a)}</div><button class="action">View</button></div>`).join('');
  }

  function formatAppt(a){
    const dt = a.appointmentDate ? new Date(a.appointmentDate) : null;
    const t = a.appointmentTime?.start || a.time || '';
    return dt ? `${dt.toLocaleDateString()} ${t}` : t || '';
  }
})();



