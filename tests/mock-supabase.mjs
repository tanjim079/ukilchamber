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
    V = '55555555-5555-4555-8555-555555555555';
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
  });
  const db = {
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
      },
    ],
    bookings: [
      bk('b1', C, 'client@example.test', 'pending', 'unpaid', '2027-02-01', '9:00 AM'),
      bk('b2', C, 'client@example.test', 'accepted', 'paid', '2027-02-02', '9:00 AM'),
      bk('b3', C2, 'client2@example.test', 'rejected', 'unpaid', '2027-02-03', '9:00 AM'),
    ],
    conversations: [{ id: V, client_id: C, lawyer_id: L }],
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
    empty = [];
  const uo = (e) => ({
    id: users[e].id,
    aud: 'authenticated',
    role: 'authenticated',
    email: e,
    user_metadata: { role: users[e].role },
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
      if (fail[k]) return s(fail[k], { code: 'X', message: 'injected failure' });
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
        users[J.email] = { id: crypto.randomUUID(), role: J.data?.role };
        return s(200, {
          access_token: tok(J.email),
          token_type: 'bearer',
          expires_in: 3600,
          expires_at: 4102444800,
          refresh_token: 'r',
          user: uo(J.email),
        });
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
