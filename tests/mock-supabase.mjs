// In-memory stand-in for Supabase, for local development and automated tests.
// Holds invented data only. Nothing here talks to a real project.
import http from 'node:http';
import process from 'node:process';
import { pathToFileURL } from 'node:url';
import { Buffer } from 'node:buffer';
export function createMockSupabase() {
  const C = '11111111-1111-4111-8111-111111111111',
    L = '22222222-2222-4222-8222-222222222222',
    L2 = '33333333-3333-4333-8333-333333333333',
    C2 = '44444444-4444-4444-8444-444444444444',
    V = '55555555-5555-4555-8555-555555555555',
    A = '66666666-6666-4666-8666-666666666666',
    N = '77777777-7777-4777-8777-777777777777';
  const slots = ['9:00 AM', '10:00 AM', '3:00 PM'];
  const av = Object.fromEntries(
    ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map((d) => [
      d,
      slots,
    ])
  );
  const users = {
    'client@example.test': { id: C, role: 'client' },
    'client2@example.test': { id: C2, role: 'client' },
    'lawyer@example.test': { id: L, role: 'lawyer' },
    'admin@example.test': { id: A },
    'nobody@example.test': { id: N },
  };
  const now = new Date().toISOString();
  const bk = (id, c, e, s, p, d, t) => ({
    id,
    lawyer_id: L,
    client_id: c,
    client_name: e,
    lawyer_name: 'Test Lawyer',
    booking_date: d,
    booking_time: t,
    status: s,
    payment_status: p,
    created_at: now,
    fee_amount: 700,
    accepted_at: s === 'accepted' ? now : null,
    payment_verified_at: p === 'paid' ? now : null,
    consultation_started_at: null,
    consultation_completed_at: null,
    status_reason: null,
  });
  const db = {
    admins: [{ user_id: A, role: 'super_admin' }],
    admin_activity: [],
    clients: [
      {
        id: C,
        email: 'client@example.test',
        first_name: 'Test',
        last_name: 'Client',
        phone: '000',
      },
      {
        id: C2,
        email: 'client2@example.test',
        first_name: 'Two',
        last_name: 'Client',
        phone: '000',
      },
    ],
    contactOpen: true, contacts: [], deletions: [], freshSignIn: true, chatCases: [],
    lawyers: [
      {
        id: L,
        email: 'lawyer@example.test',
        first_name: 'Test',
        last_name: 'Lawyer',
        phone: '000',
        specialization: 'Criminal Law',
        bar_number: 'T-1',
        experience: 5,
        consultation_fee: 700,
        availability: av,
        expertise: ['A'],
        approval_status: 'approved',
        created_at: now,
      },
      {
        id: L2,
        email: 'l2@example.test',
        first_name: 'Nofee',
        last_name: 'Lawyer',
        specialization: 'Family Law',
        experience: 2,
        consultation_fee: null,
        availability: av,
        phone: '000',
        bar_number: 'T-2',
        approval_status: 'approved',
        created_at: now,
      },
    ],
    bookings: [
      bk('b1', C, 'client@example.test', 'pending', 'unpaid', '2027-02-01', '9:00 AM'),
      bk('b2', C, 'client@example.test', 'accepted', 'paid', '2027-02-02', '9:00 AM'),
      bk('b3', C2, 'client2@example.test', 'rejected', 'unpaid', '2027-02-03', '9:00 AM'),
    ],
    conversations: [{ id: V, client_id: C, lawyer_id: L, booking_id: 'b2' }],
    messages: [
      {
        id: 'm1',
        conversation_id: V,
        sender_id: C,
        sender_type: 'Client',
        content: 'hello',
        storage_path: null,
        created_at: now,
      },
    ],
    documents: [
      {
        id: 'd1',
        conversation_id: V,
        client_id: C,
        lawyer_id: L,
        file_name: 'x.pdf',
        file_url: 'http://127.0.0.1:54321/x',
        uploaded_by: 'Client',
        created_at: now,
      },
    ],
    payments: [],
    booking_events: [],
    booking_requests: [],
    refund_cases: [],
    lawyer_closures: [],
    notifications: [],
    chat_reads: [],
  };
  const files = new Map(), checked = new Map(); // uploads, and the names of those the server has looked at
  let log = [],
    fail = {},
    answer = {},
    delay = {},
    empty = [],
    confirmEmail = false;
  const uo = (e) => ({
    id: users[e].id,
    aud: 'authenticated',
    role: 'authenticated',
    email: e,
    user_metadata: { role: users[e].role, ...users[e].data },
    app_metadata: {},
    created_at: now,
  });
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const tok = (e) =>
    `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({
      sub: users[e].id,
      email: e,
      exp: 4102444800,
      role: 'authenticated',
    })}.c2ln`;
  const emb = {
    clients: ['clients', 'client_id'],
    lawyers: ['lawyers', 'lawyer_id'],
    lawyer_id: ['lawyers', 'lawyer_id'],
  };
  // The functions of the planned migration, with only the rules the pages need. The real
  // rules are tested against a real database in production-work/phase3.
  const refused = (message) => ({ refused: message });
  const minutes = (x) => {
    const m = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(x);
    return ((m[1] % 12) + (/pm/i.test(m[3]) ? 12 : 0)) * 60 + Number(m[2]);
  };
  const startsAt = (b) => new Date(`${b.booking_date}T00:00:00+06:00`).getTime() + minutes(b.booking_time) * 6e4;
  const deadline = (b) => Math.min(new Date(b.created_at).getTime() + 108e5, startsAt(b));
  const isExpired = (b) =>
    ['pending', 'accepted'].includes(b.status) && b.payment_status === 'unpaid' && Date.now() >= deadline(b);
  const iso = () => new Date().toISOString();
  const refOf = (b) => `UC-${b.id.replace(/-/g, '').slice(0, 8).toUpperCase()}`;
  const nameOf = (x) => (x ? `${x.first_name} ${x.last_name}` : null);
  const missingOf = (l) =>
    ['first_name', 'last_name', 'phone', 'specialization', 'bar_number', 'experience'].filter((f) => !String(l[f] ?? '').trim());
  const WEEK = 168 * 36e5;
  const chatState = (b) => {
    if (['rejected', 'cancelled', 'expired'].includes(b.status) || isExpired(b)) return 'closed';
    if (b.status === 'pending') return 'waiting_acceptance';
    if (b.payment_status !== 'paid') return 'waiting_payment';
    if (!b.accepted_at || !b.payment_verified_at) return 'unknown';
    const since = b.consultation_completed_at && Date.now() - new Date(b.consultation_completed_at);
    if (since >= WEEK) return 'expired';
    const c = db.refund_cases.findLast((x) => x.booking_id === b.id);
    if (c && !['rejected', 'refunded'].includes(c.status)) return 'refund_review';
    if (['rejected', 'suspended'].includes(db.lawyers.find((l) => l.id === b.lawyer_id).approval_status)) return 'paused';
    return b.consultation_completed_at ? 'follow_up' : 'open';
  };
  const bookingState = (b) => {
    if (isExpired(b)) return 'expired';
    if (b.status !== 'accepted') return b.status;
    if (b.consultation_completed_at) return 'completed';
    if (b.payment_status !== 'paid') return 'accepted';
    if (!b.accepted_at || !b.payment_verified_at) return 'unknown';
    return b.consultation_started_at ? 'in_progress' : 'confirmed';
  };
  const paymentState = (b) => {
    const c = db.refund_cases.findLast((x) => x.booking_id === b.id);
    if (c?.status === 'refunded') return 'refunded';
    if (c && c.status !== 'rejected') return 'refund_pending';
    return b.payment_status !== 'paid' ? 'unpaid' : b.payment_verified_at ? 'verified' : 'recorded';
  };
  const inView = (b, view) => {
    const s = bookingState(b), ahead = startsAt(b) > Date.now();
    switch (view) {
      case 'all': return true;
      case 'awaiting_payment': return s === 'accepted';
      case 'unpaid': return ['pending', 'accepted'].includes(s) && b.payment_status === 'unpaid';
      case 'upcoming': return s === 'confirmed' && ahead;
      case 'today': return ['confirmed', 'in_progress'].includes(s) && b.booking_date === new Date(Date.now() + 216e5).toISOString().slice(0, 10);
      case 'overdue': return ['confirmed', 'in_progress'].includes(s) && !ahead;
      case 'held': return ['confirmed', 'in_progress', 'completed'].includes(s);
      case 'follow_up': return s === 'completed' && chatState(b) === 'follow_up';
      case 'history': return ['completed', 'rejected', 'cancelled', 'expired', 'unknown'].includes(s);
      case 'previous': return !ahead;
      case 'reschedule': return db.booking_requests.some((x) => x.booking_id === b.id && x.kind === 'reschedule' && x.status === 'pending');
      case 'refunds': return db.refund_cases.some((x) => x.booking_id === b.id);
      case 'payments': return b.payment_status === 'paid';
      default: return s === view;
    }
  };
  const names = (b) => ({
    client_name: nameOf(db.clients.find((c) => c.id === b.client_id)),
    lawyer_name: nameOf(db.lawyers.find((l) => l.id === b.lawyer_id)),
  });
  // One booking the way private.show gives it
  const showRow = (b, me) => {
    const s = bookingState(b), chat = chatState(b), client = b.client_id === me, n = names(b);
    const live = ['pending', 'accepted', 'confirmed'].includes(s), ahead = startsAt(b) > Date.now();
    const last = (kind) => db.booking_requests.findLast((x) => x.booking_id === b.id && x.kind === kind) || null;
    const waiting = (kind) => last(kind)?.status === 'pending';
    return {
      booking_id: b.id, ref: refOf(b), conversation_id: db.conversations.find((c) => c.booking_id === b.id)?.id || null,
      side: client ? 'Client' : 'Lawyer', other_name: client ? n.lawyer_name : n.client_name, ...n,
      client_id: b.client_id, lawyer_id: b.lawyer_id, specialization: db.lawyers.find((l) => l.id === b.lawyer_id)?.specialization,
      booking_date: b.booking_date, booking_time: b.booking_time, duration_minutes: b.duration_minutes || null,
      status: s === 'expired' ? 'expired' : b.status, payment_status: b.payment_status, booking_state: s, payment_state: paymentState(b),
      fee_amount: b.fee_amount ?? null, created_at: b.created_at, status_reason: b.status_reason || null,
      payment_deadline_at: b.payment_status === 'unpaid' ? new Date(deadline(b)).toISOString() : null,
      started_at: b.consultation_started_at || null, completed_at: b.consultation_completed_at,
      chat_state: chat, in_progress: s === 'in_progress',
      chat_expires_at: b.consultation_completed_at && new Date(new Date(b.consultation_completed_at).getTime() + WEEK).toISOString(),
      can_answer: !client && s === 'pending' && ahead,
      can_pay: client && b.payment_status === 'unpaid' && ['pending', 'accepted'].includes(s),
      can_cancel: live && (client || s !== 'pending') && !waiting('cancellation'), cancel_needs_review: b.payment_status === 'paid',
      can_reschedule: client && ['accepted', 'confirmed'].includes(s) && ahead && !waiting('reschedule') && !waiting('cancellation'),
      can_start: !client && s === 'confirmed' && !ahead, can_complete: !client && ['confirmed', 'in_progress'].includes(s) && !ahead,
      completion_overdue: inView(b, 'overdue'),
      reschedule: last('reschedule'), cancellation: last('cancellation'), refund: db.refund_cases.findLast((x) => x.booking_id === b.id) || null,
      checked_at: iso(),
    };
  };
  const event = (b, name, by, reason = null, details = null) =>
    db.booking_events.push({ id: db.booking_events.length + 1, booking_id: b.id, event: name, by, reason, details, created_at: iso() });
  const tell = (to, kind, b) => db.notifications.unshift({ id: crypto.randomUUID(), user_id: to, kind, booking_id: b?.id || null, created_at: iso(), read: false });
  const openRefund = (b, cause) =>
    db.refund_cases.push({ id: crypto.randomUUID(), booking_id: b.id, cause, status: 'requested', amount: b.fee_amount, currency: 'BDT', decision_reason: null, requested_at: iso() });
  const taken = (b, date, time) =>
    db.bookings.some((x) => x.id !== b.id && x.lawyer_id === b.lawyer_id && x.booking_date === date && minutes(x.booking_time) === minutes(time) && ['pending', 'accepted'].includes(x.status) && !isExpired(x));
  const find = (b, text) => !text || `${refOf(b)} ${Object.values(names(b)).join(' ')}`.toLowerCase().includes(text.toLowerCase());
  const between = (b, a) => (!a.p_from || b.booking_date >= a.p_from) && (!a.p_to || b.booking_date <= a.p_to);
  const cut = (rows, a) => ({ data: { total: rows.length, rows: rows.slice(a.p_offset, a.p_offset + a.p_limit) } });
  const VIEWS = ['all', 'pending', 'awaiting_payment', 'unpaid', 'confirmed', 'upcoming', 'today', 'in_progress', 'completed', 'rejected', 'cancelled', 'expired', 'overdue', 'follow_up', 'history', 'reschedule', 'refunds'];
  const countViews = (rows) => Object.fromEntries(VIEWS.map((v) => [v, rows.filter((b) => inView(b, v)).length]));
  const adminRow = (b) => {
    const row = showRow(b, null);
    for (const key of Object.keys(row)) if (key.startsWith('can') && key !== 'cancellation') delete row[key];
    for (const key of ['conversation_id', 'side', 'other_name', 'client_id', 'chat_state', 'in_progress']) delete row[key];
    return row;
  };
  const openChat = (b) => {
    if (b.status === 'accepted' && b.payment_status === 'paid' && !db.conversations.some((c) => c.booking_id === b.id))
      db.conversations.push({ id: crypto.randomUUID(), client_id: b.client_id, lawyer_id: b.lawyer_id, booking_id: b.id });
  };
  const page = (rows, a) =>
    rows.slice(a.p_offset, a.p_offset + a.p_limit).map((x) => ({ ...x, total: rows.length }));
  const record = (row) => db.admin_activity.unshift({ id: db.admin_activity.length + 1, created_at: new Date().toISOString(), ...row });

  // The order of messages: by time, then by id; no time comes first
  const place = (m) => (m.created_at ? new Date(/Z$|[+-]\d\d:?\d\d$/.test(m.created_at) ? m.created_at : `${m.created_at}Z`).getTime() : -Infinity);
  const inOrder = (a, b) => (a.id === b.id ? 0 : place(a) - place(b) || (a.id < b.id ? -1 : 1));
  const theirs = (c, me) => !!c && [c.client_id, c.lawyer_id].includes(me);
  const chatOf = (id, me) => db.conversations.find((c) => c.id === id && theirs(c, me));
  const unreadOf = (c, me) => {
    const r = db.chat_reads.find((x) => x.conversation_id === c.id && x.user_id === me);
    return db.messages.filter((m) => m.conversation_id === c.id && m.sender_id !== me && (!r || inOrder(m, { created_at: r.read_at, id: r.read_id }) > 0)).length;
  };
  const readPlace = (c, me) => { const r = db.chat_reads.find((x) => x.conversation_id === c.id && x.user_id === me); return r ? { created_at: r.read_at, id: r.read_id } : { created_at: null, id: '00000000-0000-0000-0000-000000000000' }; };
  const moveRead = (c, me, m) => {
    const r = db.chat_reads.find((x) => x.conversation_id === c.id && x.user_id === me);
    if (m && !r) db.chat_reads.push({ conversation_id: c.id, user_id: me, read_at: m.created_at, read_id: m.id });
    else if (m && inOrder(m, readPlace(c, me)) > 0) Object.assign(r, { read_at: m.created_at, read_id: m.id });
    const unread = unreadOf(c, me), p = readPlace(c, me);
    if (!unread) for (const n of db.notifications) if (n.user_id === me && n.kind === 'new_message' && n.booking_id === c.booking_id) n.read = true;
    return { unread: Math.min(unread, 100), my_read: { ...p, created_at: p.created_at || '-infinity' } };
  };
  const lastOf = (c) => db.messages.filter((m) => m.conversation_id === c.id).sort(inOrder).at(-1)?.created_at || null;
  const chatRow = (c, me) => {
    const side = c.client_id === me ? 'Client' : 'Lawyer', b = db.bookings.find((x) => x.id === c.booking_id);
    const r = db.chat_reads.find((x) => x.conversation_id === c.id && x.user_id !== me);
    const own = { conversation_id: c.id, client_id: c.client_id, lawyer_id: c.lawyer_id, unread: unreadOf(c, me), my_read: { ...readPlace(c, me), created_at: readPlace(c, me).created_at || '-infinity' }, last_message_at: lastOf(c), other_read: r ? { created_at: r.read_at, id: r.read_id } : null };
    if (!b) return { booking_id: null, side, other_name: nameOf(side === 'Client' ? db.lawyers.find((l) => l.id === c.lawyer_id) : db.clients.find((x) => x.id === c.client_id)), chat_state: 'history', in_progress: false, checked_at: iso(), ...own };
    const { booking_id, ref, other_name, booking_date, booking_time, chat_state, in_progress, chat_expires_at, checked_at } = showRow(b, me);
    return { booking_id, ref, side, other_name, booking_date, booking_time, chat_state, in_progress, chat_expires_at, checked_at, ...own };
  };

  const functions = {
    chat_messages(a, me) {
      if (!chatOf(a.p_conversation, me)) return refused('chat_missing');
      const at = (t, id) => ({ created_at: t === '-infinity' ? null : t, id });
      let rows = db.messages.filter((m) => m.conversation_id === a.p_conversation).sort(inOrder);
      if (a.p_files) rows = rows.filter((m) => m.storage_path || m.file_url);
      if (a.p_find) rows = rows.filter((m) => m.content.toLowerCase().includes(a.p_find.toLowerCase()));
      if (a.p_before_id) rows = rows.filter((m) => inOrder(m, at(a.p_before_at, a.p_before_id)) < 0);
      if (a.p_after_id) rows = rows.filter((m) => m.id !== a.p_after_id && inOrder(m, at(a.p_after_at, a.p_after_id)) > 0);
      const n = a.p_limit ?? 40, cut = a.p_after_id ? rows.slice(0, n) : rows.slice(-n);
      return { data: { rows: cut.map(({ id, sender_id, content, created_at, storage_path = null, file_url }) => ({ id, sender_id, content, created_at, storage_path, old_file: !!file_url })), more: rows.length > n } };
    },
    my_chat: (a, me) => ({ data: chatOf(a.p_conversation, me) ? chatRow(chatOf(a.p_conversation, me), me) : null }),
    my_chats(a, me) {
      const all = db.conversations.filter((c) => theirs(c, me)).map((c) => ({ ...chatRow(c, me), place: lastOf(c) || '-infinity' }))
        .sort((x, y) => String(y.place).localeCompare(String(x.place)) || (x.conversation_id < y.conversation_id ? 1 : -1));
      const from = a.p_before_id ? all.findIndex((c) => c.conversation_id === a.p_before_id) + 1 : 0, n = a.p_limit ?? 20;
      return { data: { rows: all.slice(from, from + n), more: all.length > from + n } };
    },
    my_unread_chats: (a, me) => ({ data: db.conversations.filter((c) => theirs(c, me) && unreadOf(c, me)).length }),
    mark_chat_read(a, me) {
      const c = chatOf(a.p_conversation, me), [from, to] = [a.p_from, a.p_to].map((id) => c && db.messages.find((x) => x.id === id && x.conversation_id === c.id));
      if (!from || !to) return refused(c ? 'message_missing' : 'chat_missing');
      const others = db.messages.filter((m) => m.conversation_id === c.id && m.sender_id !== me), here = readPlace(c, me);
      const gap = others.some((m) => inOrder(m, here) > 0 && inOrder(m, from) < 0) || others.filter((m) => inOrder(m, from) >= 0 && inOrder(m, to) <= 0).length !== a.p_count;
      return { data: moveRead(c, me, gap ? null : to) };
    },
    mark_all_chat_read(a, me) {
      const c = chatOf(a.p_conversation, me), m = c && db.messages.find((x) => x.id === a.p_to);
      return m ? { data: moveRead(c, me, m) } : refused(c ? 'message_missing' : 'chat_missing');
    },
    my_account(a, me) {
      const admin = db.admins.find((x) => x.user_id === me);
      const l = db.lawyers.find((x) => x.id === me);
      const c = db.clients.find((x) => x.id === me);
      if (admin) return { data: { role: admin.role, ...((admin.role === 'super_admin' || admin.can_manage_money) && { finance: true }) } };
      if (l)
        return {
          data: {
            role: 'lawyer', status: l.approval_status, status_reason: l.status_reason || null,
            first_name: l.first_name, last_name: l.last_name, missing: missingOf(l),
          },
        };
      return { data: c ? { role: 'client', first_name: c.first_name, last_name: c.last_name } : { role: null } };
    },
    register_profile(a, me, email) {
      const own = functions.my_account(a, me).data.role;
      if (own && own !== a.p_role) return refused('role_conflict');
      const row = {
        id: me, email, first_name: a.p_first_name, last_name: a.p_last_name, phone: a.p_phone, created_at: new Date().toISOString(),
        ...(a.p_role === 'lawyer' && {
          specialization: a.p_specialization, bar_number: a.p_bar_number, experience: a.p_experience,
          consultation_fee: null, availability: {}, approval_status: 'pending',
        }),
      };
      if (!own) db[`${a.p_role}s`].push(row);
      return functions.my_account(a, me);
    },
    my_lawyer_profile: (a, me) => ({ data: db.lawyers.filter((x) => x.id === me) }),
    my_consultations(a, me) {
      const rows = db.bookings.filter((b) => [b.client_id, b.lawyer_id].includes(me)).map((b) => showRow(b, me));
      const old = db.conversations.filter((c) => !c.booking_id && [c.client_id, c.lawyer_id].includes(me)).map((c) => ({
        booking_id: null, conversation_id: c.id, side: c.client_id === me ? 'Client' : 'Lawyer', client_id: c.client_id, lawyer_id: c.lawyer_id,
        other_name: nameOf(c.client_id === me ? db.lawyers.find((l) => l.id === c.lawyer_id) : db.clients.find((x) => x.id === c.client_id)),
        chat_state: 'history', checked_at: new Date().toISOString(),
      }));
      return { data: [...rows.sort((x, y) => x.booking_date.localeCompare(y.booking_date)), ...old] };
    },
    occupied_slots: (a) => ({
      data: db.bookings
        .filter((b) => b.lawyer_id === a.p_lawyer_id && b.booking_date === a.p_date)
        .filter((b) => ['pending', 'accepted'].includes(b.status) && !isExpired(b))
        .map((b) => minutes(b.booking_time)),
    }),
    my_bookings(a, me) {
      const rows = db.bookings
        .filter((b) => [b.client_id, b.lawyer_id].includes(me) && inView(b, a.p_view) && find(b, a.p_search) && between(b, a))
        .filter((b) => !a.p_payment || paymentState(b) === a.p_payment)
        .sort((x, y) => startsAt(x) - startsAt(y));
      return cut(rows.map((b) => showRow(b, me)), a);
    },
    my_booking_counts(a, me) {
      const rows = db.bookings.filter((b) => [b.client_id, b.lawyer_id].includes(me));
      return { data: { ...countViews(rows), clients: new Set(rows.map((b) => b.client_id)).size, documents: db.documents.filter((d) => d.lawyer_id === me).length } };
    },
    booking_details(a, me) {
      const b = db.bookings.find((x) => x.id === a.p_booking_id && [x.client_id, x.lawyer_id].includes(me));
      return { data: b ? { ...showRow(b, me), events: db.booking_events.filter((e) => e.booking_id === b.id) } : null };
    },
    // A page or answer that a test needs is set with /_set { answer: { 'POST /rest/v1/rpc/name': ... } }.
    my_payments: (a, me) => cut(
      db.bookings.filter((b) => b.client_id === me && b.payment_verified_at).map((b) => ({
        id: `pay-${b.id}`, booking_id: b.id, ref: refOf(b), lawyer_name: names(b).lawyer_name, booking_date: b.booking_date, booking_time: b.booking_time,
        tran_id: `UC-${b.id}`, amount: b.fee_amount, currency: 'BDT', method: 'Test', state: 'verified', started_at: b.created_at, verified_at: b.payment_verified_at, receipt: true, refunds: [],
      })), a),
    payment_receipt: () => ({ data: null }),
    admin_payments: (a) => cut([], a),
    admin_issues: (a) => cut([], a),
    admin_payment: () => ({ data: null }),
    admin_financial_summary: (a) => ({
      data: {
        environment: a.p_environment || 'mock', gross_verified: 0, gross_count: 0, for_bookings: 0, completed: 0, not_completed: 0, unassigned: 0, held: 0, refunded: 0, refund_pending: 0, open_amount: 0, open_count: 0,
        old_amount: 0, old_count: 0, commission: null, platform_profit: null, lawyer_payable: null, paid_out: null, commission_configured: false, ledger: {}, ledger_balanced: true,
        open_issues: 0, waiting_decisions: 0, refunds_to_decide: 0, refunds_to_send: 0, refunds_to_check: 0, refunds_enabled: true, held_now: 0, refunded_in_period: 0, refunded_in_period_count: 0, old_open_issues: 0, ledger_bad_entries: 0, jobs: {},
        cohort: { completed: 0, not_completed: 0, ended: 0, unassigned: 0, held: 0, refund_pending: 0, refunded: 0 },
      },
    }),
    admin_ledger_days: () => ({ data: [] }),
    record_manual_refund: () => ({ data: null }),
    confirm_refund_by_hand: () => ({ data: null }),
    decide_held_payment: () => ({ data: 'applied' }),
    open_refund: () => ({ data: crypto.randomUUID() }),
    resolve_unclear_refund: () => ({ data: null }),
    resolve_issue: () => ({ data: null }),
    my_earnings(a, me) {
      const paid = db.bookings.filter((b) => b.lawyer_id === me && b.payment_status === 'paid');
      const sum = (rows) => rows.reduce((n, b) => n + Number(b.fee_amount || 0), 0);
      const ok = paid.filter((b) => b.payment_verified_at), kept = ok.filter((b) => paymentState(b) === 'verified');
      const done = kept.filter((b) => bookingState(b) === 'completed');
      return {
        data: {
          currency: 'BDT', verified_total: sum(ok), verified_count: ok.length, completed_total: sum(done), completed_count: done.length,
          not_completed_total: sum(kept.filter((b) => ['confirmed', 'in_progress'].includes(bookingState(b)))),
          not_accepted_total: sum(kept.filter((b) => bookingState(b) === 'pending')),
          refund_pending_total: sum(ok.filter((b) => paymentState(b) === 'refund_pending')), refunded_total: sum(ok.filter((b) => paymentState(b) === 'refunded')),
          ended_total: 0, beside_refund_total: 0, after_partial_refund_total: 0, commission: null, payable: null, unverified_count: paid.length - ok.length, amount_missing_count: ok.filter((b) => !b.fee_amount).length, settled_total: null,
        },
      };
    },
    create_booking(a, me, email) {
      const l = db.lawyers.find((x) => x.id === a.p_lawyer_id);
      const again = a.p_request_key && db.bookings.find((b) => b.client_id === me && b.request_key === a.p_request_key);
      const answer = (b) => ({ data: { id: b.id, ref: refOf(b), fee_amount: b.fee_amount, booking_time: b.booking_time, payment_deadline_at: new Date(deadline(b)).toISOString(), checked_at: iso() } });
      if (again) return answer(again);
      if (!l.consultation_fee) return refused('fee_missing');
      if (functions.occupied_slots(a).data.includes(minutes(a.p_time))) return refused('slot_taken');
      const unpaid = db.bookings.filter((b) => b.client_id === me && inView(b, 'unpaid'));
      if (unpaid.some((b) => b.lawyer_id === l.id)) return refused('unpaid_with_lawyer');
      if (unpaid.length >= 3) return refused('too_many_unpaid');
      const row = {
        ...bk(crypto.randomUUID(), me, email, 'pending', 'unpaid', a.p_date, a.p_time),
        lawyer_id: l.id, created_at: iso(), fee_amount: l.consultation_fee, request_key: a.p_request_key, duration_minutes: l.consultation_minutes || null,
      };
      db.bookings.push(row);
      event(row, 'created', 'client');
      tell(l.id, 'booking_requested', row);
      return answer(row);
    },
    start_payment(a, me) {
      const b = db.bookings.find((x) => x.id === a.p_booking_id && x.client_id === me);
      if (!b) return refused('booking_missing');
      if (b.payment_status === 'paid') return refused('already_paid');
      if (isExpired(b)) return refused('booking_expired');
      return { data: { fee_amount: b.fee_amount, currency: 'BDT', payment_deadline_at: new Date(deadline(b)).toISOString() } };
    },
    answer_booking(a, me) {
      const b = db.bookings.find((x) => x.id === a.p_booking_id && x.lawyer_id === me);
      if (!b) return refused('booking_missing');
      if (isExpired(b)) return refused('booking_expired');
      if (b.status !== 'pending') return refused('already_answered');
      Object.assign(b, { status: a.p_answer, status_reason: a.p_reason || null });
      if (a.p_answer === 'accepted') b.accepted_at = iso();
      event(b, a.p_answer, 'lawyer', a.p_reason);
      tell(b.client_id, `booking_${a.p_answer}`, b);
      if (a.p_answer === 'rejected' && b.payment_status === 'paid') openRefund(b, 'booking_rejected');
      openChat(b);
      return { data: null };
    },
    start_consultation(a, me) {
      const b = db.bookings.find((x) => x.id === a.p_booking_id && x.lawyer_id === me);
      if (!b || chatState(b) !== 'open') return refused('not_open');
      if (startsAt(b) > Date.now()) return refused('not_started');
      b.consultation_started_at ||= iso();
      event(b, 'started', 'lawyer');
      return { data: null };
    },
    complete_consultation(a, me) {
      const b = db.bookings.find((x) => x.id === a.p_booking_id && x.lawyer_id === me);
      if (!b || chatState(b) !== 'open') return refused('not_open');
      b.consultation_completed_at = iso();
      event(b, 'completed', 'lawyer');
      tell(b.client_id, 'consultation_completed', b);
      return { data: null };
    },
    cancel_booking(a, me) {
      const b = db.bookings.find((x) => x.id === a.p_booking_id && [x.client_id, x.lawyer_id].includes(me));
      const by = b?.client_id === me ? 'client' : 'lawyer';
      if (!b || !showRow(b, me).can_cancel) return refused('cannot_cancel');
      if (b.payment_status === 'paid') {
        db.booking_requests.push({ id: crypto.randomUUID(), booking_id: b.id, kind: 'cancellation', status: 'pending', reason: a.p_reason, decision_reason: null, created_at: iso() });
        event(b, 'cancellation_requested', by, a.p_reason);
        return { data: 'requested' };
      }
      Object.assign(b, { status: 'cancelled', status_reason: a.p_reason || null });
      event(b, 'cancelled', by, a.p_reason);
      return { data: 'cancelled' };
    },
    request_reschedule(a, me) {
      const b = db.bookings.find((x) => x.id === a.p_booking_id && x.client_id === me);
      if (!b || !showRow(b, me).can_reschedule) return refused('cannot_reschedule');
      if (taken(b, a.p_date, a.p_time)) return refused('slot_taken');
      db.booking_requests.push({ id: crypto.randomUUID(), booking_id: b.id, kind: 'reschedule', status: 'pending', reason: a.p_reason, decision_reason: null, new_date: a.p_date, new_time: a.p_time, created_at: iso() });
      event(b, 'reschedule_requested', 'client', a.p_reason, { new_date: a.p_date, new_time: a.p_time });
      tell(b.lawyer_id, 'reschedule_requested', b);
      return { data: null };
    },
    answer_reschedule(a, me) {
      const b = db.bookings.find((x) => x.id === a.p_booking_id && x.lawyer_id === me);
      const ask = db.booking_requests.find((x) => x.booking_id === b?.id && x.kind === 'reschedule' && x.status === 'pending');
      if (!ask) return refused('request_missing');
      const result = !a.p_approve ? 'rejected' : taken(b, ask.new_date, ask.new_time) ? 'slot_taken' : 'approved';
      Object.assign(ask, { status: result === 'approved' ? 'approved' : 'rejected', decision_reason: a.p_reason });
      if (result === 'approved') Object.assign(b, { booking_date: ask.new_date, booking_time: ask.new_time });
      tell(b.client_id, `reschedule_${result === 'slot_taken' ? 'failed' : result}`, b);
      return { data: result };
    },
    my_closures: (a, me) => ({ data: db.lawyer_closures.filter((c) => c.lawyer_id === me) }),
    add_closure(a, me) {
      const at = (date, time) => new Date(new Date(`${date}T00:00:00+06:00`).getTime() + (time ? minutes(time) : 0) * 6e4);
      const from = at(a.p_from, a.p_start_time), to = a.p_end_time ? at(a.p_to, a.p_end_time) : new Date(at(a.p_to).getTime() + 864e5);
      if (!(to > from)) return refused('bad_period');
      const row = { id: crypto.randomUUID(), lawyer_id: me, starts_at: from.toISOString(), ends_at: to.toISOString(), note: a.p_note };
      db.lawyer_closures.push(row);
      const affected = db.bookings.filter((b) => b.lawyer_id === me && ['pending', 'accepted', 'confirmed'].includes(bookingState(b)) && startsAt(b) >= from && startsAt(b) < to);
      return { data: { id: row.id, affected: affected.length } };
    },
    remove_closure(a, me) {
      db.lawyer_closures = db.lawyer_closures.filter((c) => !(c.id === a.p_id && c.lawyer_id === me));
      return { data: null };
    },
    my_notifications(a, me) {
      const own = db.notifications.filter((n) => n.user_id === me);
      const rows = own.slice(a.p_offset, a.p_offset + a.p_limit).map((n) => {
        const b = db.bookings.find((x) => x.id === n.booking_id);
        return { ...n, ref: b && refOf(b), booking_date: b?.booking_date, booking_time: b?.booking_time, other_name: b && showRow(b, me).other_name };
      });
      return { data: { total: own.length, unread: own.filter((n) => !n.read).length, rows } };
    },
    read_notifications(a, me) {
      db.notifications.filter((n) => n.user_id === me && (!a.p_id || n.id === a.p_id)).forEach((n) => { n.read = true; });
      return { data: null };
    },
    decide_cancellation(a, me) {
      const ask = db.booking_requests.find((x) => x.id === a.p_request_id);
      if (ask?.status !== 'pending') return refused('status_changed');
      if (!a.p_reason) return refused('reason_required');
      const b = db.bookings.find((x) => x.id === ask.booking_id);
      Object.assign(ask, { status: a.p_approve ? 'approved' : 'rejected', decision_reason: a.p_reason });
      if (a.p_approve) {
        Object.assign(b, { status: 'cancelled', status_reason: ask.reason });
        openRefund(b, 'booking_cancelled');
      }
      event(b, a.p_approve ? 'cancelled' : 'cancellation_rejected', 'admin', a.p_reason);
      record({ actor_id: me, action: `cancellation_${ask.status}`, target_id: b.id, reason: a.p_reason });
      return { data: null };
    },
    review_refund(a, me) {
      const c = db.refund_cases.find((x) => x.id === a.p_case_id);
      if (c.status !== a.p_from) return refused('status_changed');
      if (a.p_to !== 'under_review' && !a.p_reason) return refused('reason_required');
      if (a.p_amount > c.amount) return refused('bad_amount');
      Object.assign(c, { status: a.p_to, decision_reason: a.p_reason, amount: a.p_amount ?? c.amount });
      record({ actor_id: me, action: `refund_${a.p_to}`, target_id: c.booking_id, reason: a.p_reason });
      return { data: null };
    },
    resolve_overdue(a, me) {
      const b = db.bookings.find((x) => x.id === a.p_booking_id);
      if (!inView(b, 'overdue')) return refused('not_overdue');
      if (!a.p_reason) return refused('reason_required');
      if (a.p_action === 'remind') tell(b.lawyer_id, 'completion_reminder', b);
      else {
        Object.assign(b, { status: 'cancelled', status_reason: a.p_reason });
        openRefund(b, 'booking_cancelled');
      }
      record({ actor_id: me, action: `overdue_${a.p_action}`, target_id: b.id, reason: a.p_reason });
      return { data: null };
    },
    admin_booking_counts: () => ({
      data: {
        ...countViews(db.bookings), paid_unanswered: 0,
        reschedule: db.booking_requests.filter((x) => x.kind === 'reschedule' && x.status === 'pending').length,
        cancellation: db.booking_requests.filter((x) => x.kind === 'cancellation' && x.status === 'pending').length,
        chat: db.chatCases.filter((c) => !c.history.length).length,
        refund: db.refund_cases.filter((x) => ['requested', 'under_review'].includes(x.status)).length,
      },
    }),
    admin_bookings: (a) => cut(db.bookings.filter((b) => inView(b, a.p_view) && find(b, a.p_search) && between(b, a)).map(adminRow), a),
    admin_booking(a) {
      const b = db.bookings.find((x) => x.id === a.p_booking_id);
      return { data: b ? { ...adminRow(b), events: db.booking_events.filter((e) => e.booking_id === b.id) } : null };
    },
    admin_requests: (a) => cut(
      db.booking_requests.filter((x) => x.kind === a.p_kind && (!a.p_status || x.status === a.p_status))
        .map((x) => ({ ...x, booking: adminRow(db.bookings.find((b) => b.id === x.booking_id)) })), a),
    admin_refunds: (a) => cut(
      db.refund_cases.filter((x) => !a.p_status || x.status === a.p_status)
        .map((x) => ({ ...x, tran_id: 'TRAN_TEST', paid: x.amount, booking: adminRow(db.bookings.find((b) => b.id === x.booking_id)) })), a),
    request_review(a, me) {
      const l = db.lawyers.find((x) => x.id === me);
      if (l?.approval_status !== 'rejected') return refused('not_rejected');
      Object.assign(l, { approval_status: 'pending', status_reason: null });
      record({ actor_id: me, action: 'review_requested', target_id: me });
      return functions.my_account(a, me);
    },
    review_lawyer(a, me) {
      const l = db.lawyers.find((x) => x.id === a.p_lawyer_id);
      if (l.approval_status !== a.p_from) return refused('status_changed');
      if (a.p_to !== 'approved' && !a.p_reason) return refused('reason_required');
      Object.assign(l, { approval_status: a.p_to, status_reason: a.p_to === 'approved' ? null : a.p_reason });
      record({ actor_id: me, action: `lawyer_${a.p_to}`, target_id: l.id, reason: a.p_reason });
      return { data: null };
    },
    admin_overview() {
      const n = (s) => db.lawyers.filter((l) => l.approval_status === s).length;
      return {
        data: {
          clients: db.clients.length, lawyers: db.lawyers.length, pending: n('pending'), approved: n('approved'),
          rejected: n('rejected'), suspended: n('suspended'),
          ready_for_review: db.lawyers.filter((l) => l.approval_status === 'pending' && !missingOf(l).length).length,
        },
      };
    },
    admin_lawyers: (a) => ({
      data: page(
        db.lawyers
          .filter((l) => (!a.p_status || l.approval_status === a.p_status) && (!a.p_ready || (l.approval_status === 'pending' && !missingOf(l).length)))
          .filter((l) => `${nameOf(l)} ${l.email} ${l.bar_number}`.toLowerCase().includes((a.p_search || '').toLowerCase()))
          .map((l) => ({ ...l, missing: missingOf(l) })),
        a
      ),
    }),
    admin_lawyer(a) {
      const l = db.lawyers.find((x) => x.id === a.p_lawyer_id);
      return {
        data: l
          ? { ...l, missing: missingOf(l), history: db.admin_activity.filter((h) => h.target_id === l.id).map((h) => ({ ...h, by: h.actor_id === l.id ? 'lawyer' : 'admin' })) }
          : null,
      };
    },
    admin_clients: (a) => ({
      data: page(
        db.clients
          .filter((c) => nameOf(c).toLowerCase().includes((a.p_search || '').toLowerCase()))
          .map((c) => ({ id: c.id, first_name: c.first_name, last_name: c.last_name, created_at: now, bookings: db.bookings.filter((b) => b.client_id === c.id).length })),
        a
      ),
    }),
    admin_activity_log: (a) => ({
      data: page(db.admin_activity.map((h) => ({ ...h, actor: 'admin@example.test', target: nameOf(db.lawyers.find((l) => l.id === h.target_id)) })), a),
    }),
  };
  // Phase 6: contact form, account deletion, chat after a partial refund. Only what the pages need.
  const deletionOf = (me) => db.deletions.findLast((d) => d.user_id === me) || null;
  const facts = (me) => ({ open: db.bookings.some((b) => [b.client_id, b.lawyer_id].includes(me) && ['pending', 'accepted'].includes(b.status)) ? { appointments: 1 } : {}, check: {}, kept: { bookings: 1, payments: 0, chats: 1, messages: 1, documents: 0 } });
  const mine = (me) => { const d = deletionOf(me); return { data: { request: d && { id: d.id, status: d.status, version: d.version, answer: d.answer, created_at: d.created_at }, facts: facts(me), signed_in_just_now: db.freshSignIn } }; };
  const move = (d, to, note, answer = null) => { d.history.unshift({ id: d.history.length + 1, by: 'x', from_status: d.status, to_status: to, note, created_at: iso() }); Object.assign(d, { status: to, version: d.version + 1, answer }); };
  Object.assign(functions, {
    contact_form: () => ({ data: { open: db.contactOpen } }),
    submit_contact(a) {
      if (!db.contactOpen) return refused('contact_closed');
      if (!a.p_request_key || a.p_website) return refused('contact_refused');
      if (a.p_email.endsWith('@bad.test')) return refused('contact_email');
      let c = db.contacts.find((x) => x.request_key === a.p_request_key);
      if (!c) {
        c = { id: crypto.randomUUID(), ref: `CT-${String(db.contacts.length + 1).padStart(10, '0')}`, name: a.p_name, email: a.p_email, subject: a.p_subject, body: a.p_message, status: 'new', request_key: a.p_request_key, created_at: iso(), history: [], mail: { status: 'no_destination', attempts: 0, last_error: null } };
        db.contacts.unshift(c);
      }
      return { data: { ref: c.ref } };
    },
    admin_contacts: (a) => cut(db.contacts.filter((c) => (!a.p_status || c.status === a.p_status) && `${c.ref} ${c.name} ${c.email} ${c.subject}`.toLowerCase().includes((a.p_search || '').toLowerCase())).map(({ body: _, history: __, ...c }) => c), a),
    admin_contact: (a) => ({ data: db.contacts.find((c) => c.id === a.p_id) || null }),
    set_contact_status(a) {
      const c = db.contacts.find((x) => x.id === a.p_id);
      if (c.status !== a.p_from) return refused('status_changed');
      c.history.unshift({ id: c.history.length + 1, action: `contact_${a.p_to}`, created_at: iso() });
      c.status = a.p_to;
      return { data: null };
    },
    retry_contact_mail(a) { db.contacts.find((x) => x.id === a.p_id).mail.status = 'queued'; return { data: null }; },
    my_deletion_request: (a, me) => mine(me),
    request_deletion(a, me) {
      if (['requested', 'under_review', 'info_needed', 'approved'].includes(deletionOf(me)?.status)) return mine(me);
      if (!db.freshSignIn) return refused('login_again');
      db.deletions.push({ id: crypto.randomUUID(), user_id: me, role: users[Object.keys(users).find((m) => users[m].id === me)].role, status: 'requested', version: 1, answer: null, created_at: iso(), history: [] });
      return mine(me);
    },
    withdraw_deletion(a, me) { const d = deletionOf(me); if (d.version !== a.p_version) return refused('status_changed'); move(d, 'withdrawn', null); return mine(me); },
    answer_deletion_question(a, me) { move(deletionOf(me), 'requested', a.p_note); return mine(me); },
    admin_deletions: (a, me) => cut(db.deletions.filter((d) => a.p_status === 'all' || d.status === a.p_status || (a.p_status === 'waiting' && ['requested', 'under_review'].includes(d.status)))
      .map(({ user_id, ...d }) => ({ ...d, name: nameOf([...db.clients, ...db.lawyers].find((x) => x.id === user_id)), own: user_id === me, needs_other_admin: d.role === 'super_admin', facts: facts(user_id) })), a),
    review_deletion(a, me) {
      const d = db.deletions.find((x) => x.id === a.p_id);
      if (d.user_id === me) return refused('own_request');
      if (d.version !== a.p_version) return refused('status_changed');
      if (a.p_to === 'approved' && facts(d.user_id).open.appointments) return refused('deletion_blocked');
      move(d, a.p_to, a.p_reason, ['rejected', 'info_needed'].includes(a.p_to) ? a.p_reason : null);
      return { data: null };
    },
    admin_chat_decisions: (a) => cut(db.chatCases.map((c) => ({ ...c, booking: adminRow(db.bookings.find((b) => b.id === c.booking_id)), waits: !c.history.length, decision: c.history[0] || null }))
      .filter((c) => a.p_status === 'all' || c.waits === (a.p_status === 'waiting')), a),
    decide_chat(a) {
      const c = db.chatCases.find((x) => x.booking_id === a.p_booking_id);
      if ((c.history[0]?.id ?? null) !== a.p_last || c.refunds[0].id !== a.p_refund_case_id) return refused('status_changed');
      if (!a.p_reason) return refused('reason_required');
      c.history.unshift({ id: crypto.randomUUID(), decision: a.p_decision, reason: a.p_reason, decided_at: iso() });
      return { data: c.history[0].id };
    },
  });

  const ANYONE = ['occupied_slots', 'contact_form', 'submit_contact'];
  const rpc = (name, a, me, email) => {
    if (!me && !ANYONE.includes(name)) return refused('login_required');
    if ((['review_lawyer', 'decide_cancellation', 'review_refund', 'resolve_overdue', 'set_contact_status', 'retry_contact_mail', 'review_deletion', 'decide_chat'].includes(name) || name.startsWith('admin_')) && !db.admins.some((x) => x.user_id === me)) return refused('not_an_admin');
    return functions[name](a, me, email);
  };
  return http.createServer((q, r) => {
    let b = [];
    q.on('data', (x) => b.push(x));
    q.on('end', async () => {
      const u = new URL(q.url, 'http://x'),
        body = Buffer.concat(b).toString();
      let J = null;
      try {
        J = JSON.parse(body);
      } catch {}
      const s = (c, o, h = {}) => {
        r.writeHead(c, {
          'content-type': 'application/json',
          'access-control-allow-origin': '*',
          'access-control-allow-headers': q.headers['access-control-request-headers'] || '*',
          'access-control-allow-methods': '*',
          'access-control-expose-headers': '*',
          ...h,
        });
        r.end(o === undefined ? '' : JSON.stringify(o));
      };
      if (q.method === 'OPTIONS') return s(200, {});
      const p = u.pathname;
      if (p === '/_log') {
        const l = log;
        log = [];
        return s(200, l);
      }
      if (p === '/_db') return s(200, db);
      if (p === '/_change') { Object.assign(db, J); return s(200, {}); } // whole tables, for tests
      if (p === '/_set') {
        fail = J.fail || {};
        delay = J.delay || {};
        empty = J.empty || [];
        answer = J.answer || {};
        confirmEmail = J.confirmEmail || false;
        return s(200, {});
      }
      log.push({
        m: q.method,
        p,
        s: u.search,
        b: J,
        prefer: q.headers.prefer,
        auth: (q.headers.authorization || '').slice(0, 30),
      });
      const k = q.method + ' ' + p;
      // A key may end with *: uploads have a new address each time
      for (const set of [fail, answer, delay]) {
        const open = Object.keys(set).find((x) => x.endsWith('*') && k.startsWith(x.slice(0, -1)));
        if (open) set[k] = set[open];
      }
      if (delay[k]) await new Promise((z) => setTimeout(z, delay[k]));
      if (fail[k] === 'network') return q.socket.destroy();
      // A status, or a whole error such as { status: 400, message: 'slot_taken' }
      if (fail[k]) return s(fail[k].status || fail[k], { code: 'X', message: 'injected failure', ...fail[k] });
      if (k in answer) return s(200, answer[k]);
      let e;
      try {
        e = JSON.parse(
          Buffer.from((q.headers.authorization || '').split('.')[1], 'base64url')
        ).email;
      } catch {}
      if (p === '/auth/v1/token') {
        const m = J.email || e;
        if (!users[m] || J.password !== 'local-test-pass')
          return s(400, { error: 'invalid_grant', msg: 'Invalid login credentials' });
        return s(200, {
          access_token: tok(m),
          token_type: 'bearer',
          expires_in: 3600,
          expires_at: 4102444800,
          refresh_token: 'r',
          user: uo(m),
        });
      }
      if (p === '/auth/v1/user') return users[e] ? s(200, uo(e)) : s(401, { msg: 'no' });
      if (p === '/auth/v1/logout') return s(204);
      if (p === '/auth/v1/signup') {
        users[J.email] = { id: crypto.randomUUID(), role: J.data?.role, data: J.data };
        if (confirmEmail) return s(200, uo(J.email));
        return s(200, {
          access_token: tok(J.email),
          token_type: 'bearer',
          expires_in: 3600,
          expires_at: 4102444800,
          refresh_token: 'r',
          user: uo(J.email),
        });
      }
      if (p.startsWith('/rest/v1/rpc/')) {
        const answer = rpc(p.slice(13), J || {}, users[e]?.id, e);
        return answer.refused ? s(400, { code: 'P0001', message: answer.refused }) : (q.headers.accept || '').includes('pgrst.object')
            ? answer.data.length === 1
              ? s(200, answer.data[0])
              : s(406, { code: 'PGRST116', details: 'The result contains 0 rows', message: '0 rows' })
            : s(200, answer.data);
      }
      if (p === '/auth/v1/recover') return s(200, {});
      if (p.startsWith('/storage/v1/object/sign/'))
        return s(200, { signedURL: p.replace('/storage/v1', '') + '?token=t' });
      const file = /^\/storage\/v1\/object\/(?:authenticated\/)?(chat-files|documents)\/(.+)$/.exec(p);
      if (file) {
        const at = `${file[1]}/${decodeURIComponent(file[2])}`;
        if (q.method === 'POST') {
          if (files.has(at)) return s(400, { statusCode: '409', error: 'Duplicate', message: 'The resource already exists' });
          files.set(at, Buffer.concat(b));
          return s(200, { Id: '1', Key: at });
        }
        if (!files.has(at)) return s(400, { statusCode: '404', error: 'not_found', message: 'Object not found' });
        r.writeHead(200, { 'content-type': 'application/pdf', 'access-control-allow-origin': '*' });
        return r.end(files.get(at));
      }
      if (p === '/functions/v1/chat-file') {
        if (!files.has(`chat-files/${J.path}`)) return s(409, { error: 'file_missing' });
        checked.set(J.path, J.name);
        return s(200, { ok: true });
      }
      if (p.startsWith('/storage/')) return s(200, { Key: p, Id: '1' });
      if (p === '/functions/v1/initiate-payment') return s(200, { status: 'MOCK' });
      const t = p.split('/')[3],
        T = db[t];
      if (!T) return s(404, { code: 'PGRST205', message: 'table not found ' + t });
      const single = (q.headers.accept || '').includes('pgrst.object');
      const out = (rows, c = 200) =>
        single
          ? rows.length === 1
            ? s(c, rows[0])
            : s(406, { code: 'PGRST116', message: '0 rows' })
          : s(c, rows, { 'content-range': `0-${rows.length}/${rows.length}` });
      let rows = empty.includes(t) ? [] : T;
      for (const [a, v] of u.searchParams) {
        if (['select', 'order', 'limit', 'offset', 'columns', 'on_conflict'].includes(a)) continue;
        if (v.startsWith('eq.')) rows = rows.filter((x) => String(x[a]) === v.slice(3));
        if (v.startsWith('in.')) {
          const z = v
            .slice(4, -1)
            .split(',')
            .map((x) => x.replace(/"/g, ''));
          rows = rows.filter((x) => z.includes(x[a]));
        }
      }
      if (q.method === 'GET' || q.method === 'HEAD') {
        const sel = (u.searchParams.get('select') || '').replace(/\s/g, '');
        if (sel.includes('profiles('))
          return s(400, {
            code: 'PGRST200',
            message: "Could not find a relationship between 'lawyers' and 'profiles'",
          });
        rows = rows.map((x) => {
          x = { ...x };
          for (const m of sel.matchAll(/(?:(\w+):)?(\w+)\(/g))
            if (emb[m[2]]) {
              const [tt, f] = emb[m[2]];
              x[m[1] || m[2]] = db[tt].find((y) => y.id === x[f]) || null;
            }
          return x;
        });
        return out(rows);
      }
      if (q.method === 'POST') {
        const add = []
          .concat(J)
          .map((x) => ({ id: crypto.randomUUID(), created_at: new Date().toISOString(), ...x }));
        if (!q.headers.prefer?.includes('resolution') && T.some((x) => add.some((a) => a.id === x.id)))
          return s(409, { code: '23505', message: 'duplicate key' });
        // The unique rule of the database: one chat per booking
        if (
          t === 'conversations' &&
          T.some((x) => add.some((a) => a.booking_id && x.booking_id === a.booking_id))
        )
          return s(409, { code: '23505', message: 'duplicate key' });
        const keep = q.headers.prefer?.includes('ignore-duplicates');
        if (t === 'messages')
          for (const a of add) {
            const c = db.conversations.find((x) => x.id === a.conversation_id);
            if (!c?.booking_id || !a.storage_path || a.file_url) continue;
            if (!checked.has(a.storage_path)) return s(403, { code: '42501', message: 'file_not_checked' });
            a.content = checked.get(a.storage_path);
            db.documents.push({ id: crypto.randomUUID(), created_at: a.created_at, conversation_id: c.id, client_id: c.client_id, lawyer_id: c.lawyer_id, file_name: a.content, uploaded_by: a.sender_type, storage_path: a.storage_path });
          }
        for (const a of add) {
          const i = T.findIndex((x) => x.id === a.id);
          if (i < 0) T.push(a);
          else if (!keep) Object.assign(T[i], a);
        }
        return out(add, 201);
      }
      if (q.method === 'PATCH') {
        rows.forEach((x) => Object.assign(x, J));
        return q.headers.prefer?.includes('return=rep') ? out(rows) : s(204);
      }
      s(405, {});
    });
  });
}
// Loopback only, so the mock is never reachable from another machine.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  createMockSupabase().listen(54321, '127.0.0.1', () =>
    console.log(
      'Mock Supabase on http://127.0.0.1:54321 (client@example.test, lawyer@example.test, password: local-test-pass)'
    )
  );
}
