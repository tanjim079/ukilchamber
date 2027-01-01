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
    consultation_completed_at: null,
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
  };
  let log = [],
    fail = {},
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
  // rules are tested against a real database in production-work/phase2.
  const refused = (message) => ({ refused: message });
  const minutes = (x) => {
    const m = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(x);
    return ((m[1] % 12) + (/pm/i.test(m[3]) ? 12 : 0)) * 60 + Number(m[2]);
  };
  const isExpired = (b) =>
    b.status === 'pending' && b.payment_status === 'unpaid' && Date.now() - new Date(b.created_at) > 108e5;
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
    if (['rejected', 'suspended'].includes(db.lawyers.find((l) => l.id === b.lawyer_id).approval_status)) return 'paused';
    return b.consultation_completed_at ? 'follow_up' : 'open';
  };
  const openChat = (b) => {
    if (b.status === 'accepted' && b.payment_status === 'paid' && !db.conversations.some((c) => c.booking_id === b.id))
      db.conversations.push({ id: crypto.randomUUID(), client_id: b.client_id, lawyer_id: b.lawyer_id, booking_id: b.id });
  };
  const page = (rows, a) =>
    rows.slice(a.p_offset, a.p_offset + a.p_limit).map((x) => ({ ...x, total: rows.length }));
  const record = (row) => db.admin_activity.unshift({ id: db.admin_activity.length + 1, created_at: new Date().toISOString(), ...row });

  const functions = {
    my_account(a, me) {
      const admin = db.admins.find((x) => x.user_id === me);
      const l = db.lawyers.find((x) => x.id === me);
      const c = db.clients.find((x) => x.id === me);
      if (admin) return { data: { role: admin.role } };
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
      const rows = db.bookings.filter((b) => [b.client_id, b.lawyer_id].includes(me)).map((b) => {
        const client = b.client_id === me;
        const state = chatState(b);
        const started = new Date(`${b.booking_date}T00:00:00+06:00`).getTime() + minutes(b.booking_time) * 6e4 <= Date.now();
        return {
          booking_id: b.id,
          conversation_id: db.conversations.find((c) => c.booking_id === b.id)?.id || null,
          side: client ? 'Client' : 'Lawyer',
          other_name: nameOf(client ? db.lawyers.find((l) => l.id === b.lawyer_id) : db.clients.find((c) => c.id === b.client_id)),
          client_id: b.client_id, lawyer_id: b.lawyer_id, booking_date: b.booking_date, booking_time: b.booking_time,
          status: isExpired(b) ? 'expired' : b.status, payment_status: b.payment_status, fee_amount: b.fee_amount ?? null,
          chat_state: state, in_progress: state === 'open' && started, can_complete: state === 'open' && started && !client,
          chat_expires_at: b.consultation_completed_at && new Date(new Date(b.consultation_completed_at).getTime() + WEEK).toISOString(),
          checked_at: new Date().toISOString(),
        };
      });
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
    create_booking(a, me, email) {
      const l = db.lawyers.find((x) => x.id === a.p_lawyer_id);
      if (!l.consultation_fee) return refused('fee_missing');
      if (functions.occupied_slots(a).data.includes(minutes(a.p_time))) return refused('slot_taken');
      const row = {
        ...bk(crypto.randomUUID(), me, email, 'pending', 'unpaid', a.p_date, a.p_time),
        lawyer_id: l.id, created_at: new Date().toISOString(), fee_amount: l.consultation_fee,
      };
      db.bookings.push(row);
      return { data: { id: row.id, fee_amount: row.fee_amount, booking_time: row.booking_time } };
    },
    answer_booking(a, me) {
      const b = db.bookings.find((x) => x.id === a.p_booking_id && x.lawyer_id === me);
      if (!b) return refused('booking_missing');
      if (b.status !== 'pending') return refused('already_answered');
      b.status = a.p_answer;
      if (a.p_answer === 'accepted') b.accepted_at = new Date().toISOString();
      openChat(b);
      return { data: null };
    },
    complete_consultation(a, me) {
      const b = db.bookings.find((x) => x.id === a.p_booking_id && x.lawyer_id === me);
      if (!b || chatState(b) !== 'open') return refused('not_open');
      b.consultation_completed_at = new Date().toISOString();
      return { data: null };
    },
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
  const ANYONE = ['occupied_slots'];
  const rpc = (name, a, me, email) => {
    if (!me && !ANYONE.includes(name)) return refused('login_required');
    if ((name === 'review_lawyer' || name.startsWith('admin_')) && !db.admins.some((x) => x.user_id === me)) return refused('not_an_admin');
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
          'access-control-allow-headers': '*',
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
      if (p === '/_set') {
        fail = J.fail || {};
        delay = J.delay || {};
        empty = J.empty || [];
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
      if (delay[k]) await new Promise((z) => setTimeout(z, delay[k]));
      if (fail[k] === 'network') return q.socket.destroy();
      // A status, or a whole error such as { status: 400, message: 'slot_taken' }
      if (fail[k]) return s(fail[k].status || fail[k], { code: 'X', message: 'injected failure', ...fail[k] });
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
        // The unique rule planned for the real database.
        if (
          t === 'conversations' &&
          T.some((x) => add.some((a) => x.client_id === a.client_id && x.lawyer_id === a.lawyer_id))
        )
          return s(409, { code: '23505', message: 'duplicate key' });
        const keep = q.headers.prefer?.includes('ignore-duplicates');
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
