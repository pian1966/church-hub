/* TRIAL ONLY (the Architect's read of step leader-message). NEVER FOR MAIN.
 * The reader's own requests: a young person with no copy in every shape, an adult with a copy, a private word inside a shared conversation from each
 * of the three, the gap of "about or replyTo", deleting, changing, queue notes, two writes, and each word for "about" with each kind.
 * It only writes down the answers ('1' allowed, otherwise the refusal). Made-up people only. Same interface as mine.mjs (run-set.mjs, and the copy). */
export default async function (x, part, parts) {
  const { user, seed, why } = x, out = {};
  const yr = new Date().getUTCFullYear(), md = new Date().toISOString().slice(4, 10), ym = new Date().toISOString().slice(0, 7);
  const Z = (id, more) => Object.assign({ firstName: 'A', lastName: id, familyRole: 'adult', category: 'Church Partner', active: true }, more);
  const PIN = '0820000001-1@pin.church-hub.invalid';
  const P = {};
  ['zl', 'zl2', 'za', 'zn', 'zcm', 'zcm2', 'zsec', 'zlib', 'zmem', 'zwife', 'zn2', 'zlh', 'zpar', 'zadm'].forEach(id => { P['people/' + id] = Z(id); });
  Object.assign(P, { 'people/zrec': Z('zrec', { appRole: 'pastor', category: 'Staff' }), 'people/zp2': Z('zp2', { appRole: 'pastor', category: 'Staff' }),
    'people/zy': Z('zy', { category: 'Attender' }), 'details/zy': { birthDate: (yr - 15) + md },
    'people/zyp': Z('zyp', { category: 'Attender' }), 'details/zyp': { birthDate: (yr - 16) + md },
    'people/zk': Z('zk', { category: 'Child', familyRole: 'child' }),
    'people/zy3': Z('zy3', { category: 'Attender' }), 'details/zy3': { birthDate: (yr - 14) + md },
    'people/zyt': Z('zyt', { category: 'Attender' }), 'details/zyt': { birthDate: (yr - 13) + md + 'T00:00:00' },   // a birth date with a time after it
    'people/zyc': Z('zyc', { category: 'Church Partner' }), 'details/zyc': { birthDate: (yr - 17) + md },          // under 18 and a Church Partner
    'details/za': { birthDate: '1980-05-05' } });
  const R = {};
  ['zl', 'zl2', 'za', 'zn', 'zcm', 'zcm2', 'zsec', 'zlib', 'zy', 'zk', 'zyc'].forEach(id => { R['roles/' + id + '@example.com'] = { role: 'member', personId: id }; });
  Object.assign(R, { 'roles/zrec@example.com': { role: 'pastor', personId: 'zrec' }, 'roles/zp2@example.com': { role: 'pastor', personId: 'zp2' }, 'roles/zadm@example.com': { role: 'admin', personId: 'zadm' },
    'roles/zhome@example.com': { role: 'member', personId: 'zwife', also: ['zmem', 'zn2', 'zlh'] }, 'roles/zpar@example.com': { role: 'member', personId: 'zpar', also: ['zy3'] },
    ['roles/' + PIN]: { role: 'member', personId: 'zyp' } });
  const ST = more => Object.assign({ churchName: 'Trial church', attendeeCan: ['names'], childMinisterIds: ['zcm'], secretaryIds: ['zsec'], seniorPastorId: 'zrec', librarianIds: ['zlib'], rosterTeam: [], rosterExtra: [] }, more);
  const turn = (pid, team, more) => Object.assign({ serviceId: 'zs', positionId: 'zp', personId: pid, status: 'accepted', source: 'manual', state: 'published', periodId: ym, teamId: team }, more);
  const item = (pid, status) => ({ kind: 'need', title: 'Made up', body: 'Made up', personId: pid, name: 'Made', status, endsAt: Date.now() + 20 * 86400000, renews: 0, note: '', by: '', decidedAt: 0, doneAt: 0, reports: [], createdAt: 'x', updatedAt: 'x' });
  const T = { 'teams/zt': { name: 'Music', rosteredBy: 'leaders', leaderIds: ['zl', 'zlh', 'zrec'] }, 'teams/zt2': { name: 'Sound', rosteredBy: 'leaders', leaderIds: ['zl2'] }, 'teams/zt3': { name: 'Welcome', rosteredBy: 'office', leaderIds: ['zl'] },
    'assignments/ta': turn('za', 'zt'), 'assignments/ty': turn('zy', 'zt'), 'assignments/tk': turn('zk', 'zt'), 'assignments/typ': turn('zyp', 'zt'), 'assignments/ty3': turn('zy3', 'zt'), 'assignments/tyt': turn('zyt', 'zt'), 'assignments/tyc': turn('zyc', 'zt'),
    'assignments/tya': turn('zy', 'zt2'), 'assignments/tdraft': turn('zy', 'zt', { state: 'draft' }), 'assignments/tdecl': turn('zy', 'zt', { status: 'declined' }), 'assignments/tl': turn('zl', 'zt'),
    'assignments/tnos': { serviceId: 'zs', positionId: 'zp', personId: 'zy', status: 'accepted', teamId: 'zt' },
    'assignments/tlist': turn(['zy'], 'zt'), 'assignments/to3y': turn('zy', 'zt3'),
    'careGroups/zc': { type: 'care', name: 'Hilltop', leaderIds: ['zl'], memberIds: ['zl', 'zy', 'za'] }, 'careGroups/zg': { type: 'life', name: 'Tuesday', leaderIds: ['zl'], memberIds: ['zl', 'zy', 'za'] },
    'msgGroups/zmg': { name: 'Tea', leaderIds: ['zl'], memberIds: ['zy', 'za'] }, 'leaderBodies/zlb': { name: 'Council', memberIds: ['zl', 'zy'] },
    'board/bl': item('zl', 'live'), 'board/by': item('zy', 'live'), 'events/ze': { title: 'Breakfast', date: ym + '-28', who: 'all', signup: true, status: 'live' } };
  const base = (from, to, more) => Object.assign({ kind: 'direct', groupId: '', fromId: from, fromName: 'A ' + from, to, title: '', body: 'Made-up words', audience: 'Someone', deliveredBy: [from], readBy: [from] }, more);
  const led = (from, to, t, label, more) => base(from, to, Object.assign({ about: 'turn', aboutId: t, groupId: label || '' }, more));
  const CONV = () => ({ 'messages/zM': led('zl', ['zy', 'zcm'], 'ty', 'children'), 'messages/zMa': led('zl', ['za'], 'ta'),
    'messages/zR': base('zy', ['zl', 'zcm'], { replyTo: 'zM' }), 'messages/zRR': base('zl', ['zy', 'zcm'], { replyTo: 'zR' }), 'messages/zCr': base('zcm', ['zl', 'zy'], { replyTo: 'zM' }),
    'messages/zR3': base('zy', ['zl', 'zcm'], { replyTo: 'zRR' }),
    'messages/zP0': base('zrec', ['zy', 'zl']), 'messages/zP1': base('zrec', ['zy', 'zl'], { about: '' }), 'messages/zP2': base('zrec', ['zy', 'zl'], { replyTo: '' }), 'messages/zP3': base('zrec', ['zy', 'zl'], { about: null }),
    'messages/zOld': base('zl', ['zy', 'zcm']),                                    // as if the leader's own, with neither box (cannot be made: see G)
    'messages/zY1': base('zy', ['zl']),                                            // a private message from the young person to the leader, as if by an older way
    'messages/zMp': led('zl', ['zyp', 'zcm'], 'typ', 'children'), 'messages/zM3': led('zl', ['zy3', 'zpar'], 'ty3', 'children'), 'messages/zM3r': base('zy3', ['zl'], { replyTo: 'zM3' }),
    'messages/zL': { kind: 'library', groupId: '', fromId: 'zy', fromName: 'A zy', to: ['zlib', 'zcm'], title: '', body: 'A book?', audience: 'children', deliveredBy: [], readBy: [] } });
  await seed(Object.assign({}, P, R, T, { 'settings/church': ST() }, CONV()));
  const church = more => seed({ 'settings/church': ST(more) });
  let n = 0;
  const note = (k, f) => new Promise(go => go(f())).then(() => { out[k] = '1'; return true; }, e => { out[k] = e && e.code === 'permission-denied' ? why(e) : 'X:' + (e && (e.code || e.message)); return false; });
  // a new message; taken away again if it went through
  const put = async (k, mail, m, id) => { const p = 'messages/' + (id || 'zn' + (++n)); if (await note(k, () => user(mail.includes('@') ? mail : mail + '@example.com').doc(p).set(m))) await seed({ [p]: null }); };
  const L = (k, to, t, label, more) => put(k, 'zl', led('zl', to, t, label, more));
  const re = (k, mail, from, to, rt, more) => put(k, mail, base(from, to, Object.assign({ replyTo: rt }, more)));

  // ---- A: a young person with no copy, in every shape
  await L('A01 under 18 alone', ['zy'], 'ty');
  await L('A02 the same id twice, no label', ['zy', 'zy'], 'ty');
  await L('A03 the same id twice, labelled', ['zy', 'zy'], 'ty', 'children');
  await L('A04 an empty id as the copy', ['zy', ''], 'ty', 'children');
  await L('A05 the sender as the copy', ['zy', 'zl'], 'ty', 'children');
  await L('A06 the sender as the copy, no label', ['zy', 'zl'], 'ty');
  await L('A07 a list inside the list', [['zy', 'zcm']], 'ty', 'children');
  await L('A08 the young person, then a list with the copy', ['zy', ['zcm']], 'ty', 'children');
  await L('A09 a list with the young person, then the copy', [['zy'], 'zcm'], 'ty', 'children');
  await L('A10 text in place of the list', 'zy', 'ty');
  await L('A11 text in place of the list, labelled', 'zy', 'ty', 'children');
  await L('A12 a number in place of the list', 5, 'ty');
  await L('A13 a map in place of the list', { 0: 'zy', 1: 'zcm' }, 'ty', 'children');
  await L('A14 the label alone', ['zy'], 'ty', 'children');
  await L('A15 the label rector alone', ['zy'], 'ty', 'rector');
  await L('A16 naming an adult\'s place', ['zy'], 'ta');
  await L('A17 naming an adult\'s place, to both', ['za', 'zy'], 'ta');
  await L('A18 a place of the young person in a department I do not lead, alone', ['zy'], 'tya');
  await L('A19 ... with the copy', ['zy', 'zcm'], 'tya', 'children');
  await L('A20 a draft, alone', ['zy'], 'tdraft');
  await L('A21 a draft, with the copy', ['zy', 'zcm'], 'tdraft', 'children');
  await L('A22 a place from before drafts, alone', ['zy'], 'tnos');
  await L('A23 a place from before drafts, with the copy', ['zy', 'zcm'], 'tnos', 'children');
  await L('A24 a place they said no to, alone', ['zy'], 'tdecl');
  await L('A25 a number as the label', ['zy'], 'ty', 5);
  await put('A26 no label at all (the box left out), alone', 'zl', (m => { delete m.groupId; return m; })(led('zl', ['zy'], 'ty')));
  await put('A27 a null label, alone', 'zl', led('zl', ['zy'], 'ty', '', { groupId: null }));
  await L('A28 a place id with a slash', ['zy'], 'ty/../ta');
  await L('A29 a number as the place', ['zy'], 5);
  await L('A30 marked as a child, alone', ['zk'], 'tk');
  await L('A31 a birth date with a time after it, alone', ['zyt'], 'tyt');
  await L('A32 ... with the copy', ['zyt', 'zcm'], 'tyt', 'children');
  await L('A33 under 18 and a Church Partner, alone', ['zyc'], 'tyc');
  await L('A34 a place whose person is a list holding the young person', ['zy'], 'tlist');
  await L('A35 office-rostered department, alone', ['zy'], 'to3y');
  await L('A36 the copy only (not the young person)', ['zcm'], 'ty', 'children');
  await L('A37 the right two, sent later (showFrom)', ['zy', 'zcm'], 'ty', 'children', { showFrom: 5 });
  await L('A38 the right two', ['zy', 'zcm'], 'ty', 'children');
  await L('A39 the right two and some: true', ['zy', 'zcm'], 'ty', 'children', { some: true });
  await put('A40 kind people about a place, under 18 alone', 'zl', led('zl', ['zy'], 'ty', '', { kind: 'people' }));
  await put('A41 about a place and a roster box, under 18 alone', 'zl', led('zl', ['zy'], 'ty', '', { roster: 'ask', turns: ['ty'] }));
  await church({ childMinisterIds: ['zn2'] });   // the only children's minister is on the leader's sign-in of four
  await put('A42 the copy is on the leader\'s own sign-in', 'zhome', led('zlh', ['zy', 'zn2'], 'ty', 'children'));
  await put('A43 ... so it must be the secretary', 'zhome', led('zlh', ['zy', 'zsec'], 'ty', 'secretary'));
  await put('A44 ... sent in the name of someone else on that sign-in', 'zhome', led('zwife', ['zy', 'zsec'], 'ty', 'secretary'));
  await church({ childMinisterIds: ['zy'], secretaryIds: ['zy'], seniorPastorId: 'zy' });
  await L('A45 the young person is everyone chosen: alone, each label', ['zy'], 'ty', 'children');
  await L('A46 ... labelled rector', ['zy'], 'ty', 'rector');
  await church({ childMinisterIds: 'zcm' });
  await L('A47 the setting is text, not a list: alone', ['zy'], 'ty');
  await church({ childMinisterIds: [], secretaryIds: [], seniorPastorId: 'zl' });
  await L('A48 the leader is the Senior Pastor chosen and nobody else: alone', ['zy'], 'ty', 'rector');
  await church({});

  // ---- B: an adult with a copy
  await L('B01 an adult alone', ['za'], 'ta');
  await L('B02 an adult and the children\'s minister', ['za', 'zcm'], 'ta', 'children');
  await L('B03 an adult and the secretary', ['za', 'zsec'], 'ta', 'secretary');
  await L('B04 an adult and the Senior Pastor, no label', ['za', 'zrec'], 'ta');
  await L('B05 an adult and anybody', ['za', 'zn'], 'ta');

  // ---- C: a private word inside a shared conversation (attendees may neither write nor reply in this church)
  await re('C01 the young person answers the leader alone', 'zy', 'zy', ['zl'], 'zM');
  await re('C02 the young person answers both', 'zy', 'zy', ['zl', 'zcm'], 'zM');
  await re('C03 the young person answers a reply to a reply, the leader alone', 'zy', 'zy', ['zl'], 'zRR');
  await re('C04 ... both', 'zy', 'zy', ['zl', 'zcm'], 'zRR');
  await re('C05 the young person answers the minister\'s reply, the minister alone', 'zy', 'zy', ['zcm'], 'zCr');
  await re('C06 ... the leader alone', 'zy', 'zy', ['zl'], 'zCr');
  await re('C07 ... both', 'zy', 'zy', ['zcm', 'zl'], 'zCr');
  await put('C08 the young person, a new message to the leader', 'zy', base('zy', ['zl']));
  await put('C09 ... with an empty replyTo', 'zy', base('zy', ['zl'], { replyTo: '' }));
  await put('C10 ... about the place', 'zy', led('zy', ['zl'], 'ty'));
  await put('C11 ... about the leader\'s own place', 'zy', led('zy', ['zl'], 'tl'));
  await put('C12 the young person, a Care Group message to the leader alone', 'zy', base('zy', ['zl'], { kind: 'care', groupId: 'zc' }));
  await put('C13 the young person, a leadership message to the leader alone (both on that body)', 'zy', base('zy', ['zl'], { kind: 'leaders', groupId: 'zlb' }));
  await put('C14 the young person about the leader\'s live notice', 'zy', base('zy', ['zl'], { about: 'board', aboutId: 'bl' }));
  await put('C15 an under-18 Church Partner about the leader\'s live notice', 'zyc', base('zyc', ['zl'], { about: 'board', aboutId: 'bl' }));
  await re('C16 the young person answers as kind people, the leader alone', 'zy', 'zy', ['zl'], 'zM', { kind: 'people' });
  await put('C17 the young person answers with a null replyTo', 'zy', base('zy', ['zl'], { replyTo: null }));
  await re('C18 the young person answers, the message not there', 'zy', 'zy', ['zl'], 'znothere');
  await re('C19 the young person (a number and PIN) answers both', PIN, 'zyp', ['zl', 'zcm'], 'zMp');
  await re('C20 the young person (a number and PIN) answers the leader alone', PIN, 'zyp', ['zl'], 'zMp');
  await re('C21 the leader answers the young person alone', 'zl', 'zl', ['zy'], 'zR');
  await re('C22 the leader answers both', 'zl', 'zl', ['zy', 'zcm'], 'zR');
  await re('C23 the leader answers their own message, the young person alone', 'zl', 'zl', ['zy'], 'zM');
  await re('C24 the leader answers the third answer, the young person alone', 'zl', 'zl', ['zy'], 'zR3');
  await re('C25 the leader answers the minister\'s reply, the young person alone', 'zl', 'zl', ['zy'], 'zCr');
  await re('C26 ... the minister alone', 'zl', 'zl', ['zcm'], 'zCr');
  await re('C27 ... both', 'zl', 'zl', ['zcm', 'zy'], 'zCr');
  await put('C28 the leader, a new message to the young person', 'zl', base('zl', ['zy']));
  await put('C29 the leader, a second message to both, not marked', 'zl', base('zl', ['zy', 'zcm']));
  await put('C30 ... with an empty about', 'zl', base('zl', ['zy', 'zcm'], { about: '' }));
  await put('C31 ... with a null about', 'zl', base('zl', ['zy', 'zcm'], { about: null }));
  await put('C32 ... with an empty replyTo', 'zl', base('zl', ['zy', 'zcm'], { replyTo: '' }));
  await re('C33 the leader answers the young person twice over', 'zl', 'zl', ['zy', 'zy'], 'zR');
  await re('C34 the leader answers the young person and themselves', 'zl', 'zl', ['zy', 'zl'], 'zR');
  await re('C35 the leader answers, the minister first', 'zl', 'zl', ['zcm', 'zy'], 'zR');
  await put('C36 the leader answers the reply, about an adult\'s place, to the young person', 'zl', led('zl', ['zy'], 'ta', '', { replyTo: 'zR' }));
  await put('C37 the leader, a Care Group message to the young person alone (as on main)', 'zl', base('zl', ['zy'], { kind: 'care', groupId: 'zc' }));
  await put('C38 the leader, a Midweek Group message to the young person alone (as on main)', 'zl', base('zl', ['zy'], { kind: 'life', groupId: 'zg' }));
  await put('C39 the leader, a message group\'s message to the young person alone (as on main)', 'zl', base('zl', ['zy'], { kind: 'group', groupId: 'zmg' }));
  await put('C40 the leader about the young person\'s live notice (as on main)', 'zl', base('zl', ['zy'], { about: 'board', aboutId: 'by' }));
  await re('C41 the leader answers a private message the young person sent by an older way (as on main)', 'zl', 'zl', ['zy'], 'zY1');
  await re('C42 the minister answers the leader alone', 'zcm', 'zcm', ['zl'], 'zM');
  await re('C43 the minister answers the young person alone', 'zcm', 'zcm', ['zy'], 'zM');
  await re('C44 the minister answers both', 'zcm', 'zcm', ['zl', 'zy'], 'zM');
  await re('C45 the minister answers the young person\'s reply, the young person alone', 'zcm', 'zcm', ['zy'], 'zR');
  await re('C46 ... both', 'zcm', 'zcm', ['zy', 'zl'], 'zR');
  await put('C47 the minister, a new message to the young person', 'zcm', base('zcm', ['zy']));
  await re('C48 somebody else answers everyone', 'zn', 'zn', ['zl', 'zy', 'zcm'], 'zM');
  await re('C49 the secretary (not copied) answers the leader', 'zsec', 'zsec', ['zl'], 'zM');
  await re('C50 a child on the minister-parent\'s sign-in answers: the leader alone is everyone else', 'zpar', 'zy3', ['zl'], 'zM3');
  await re('C51 the leader answers that one, the child alone (the design\'s one rare case)', 'zl', 'zl', ['zy3'], 'zM3r');
  await re('C52 the leader answers that one, the child and the parent', 'zl', 'zl', ['zy3', 'zpar'], 'zM3r');

  // ---- G: the gap - a conversation known by "about or replyTo"
  await re('G01 a Pastor\'s hand-made message to both with neither box: the young person answers the Pastor alone (as on main)', 'zy', 'zy', ['zrec'], 'zP0');
  await re('G02 ... the leader answers it to the young person alone', 'zl', 'zl', ['zy'], 'zP0');
  await re('G03 ... the leader answers it to the Pastor alone (as on main)', 'zl', 'zl', ['zrec'], 'zP0');
  await re('G04 ... the leader answers it to the Pastor and the young person', 'zl', 'zl', ['zrec', 'zy'], 'zP0');
  await re('G05 a Pastor\'s message with an empty about: the leader answers the Pastor alone', 'zl', 'zl', ['zrec'], 'zP1');
  await re('G06 ... both', 'zl', 'zl', ['zrec', 'zy'], 'zP1');
  await re('G07 a Pastor\'s message with an empty replyTo: the leader answers the Pastor alone', 'zl', 'zl', ['zrec'], 'zP2');
  await re('G08 a Pastor\'s message with a null about: the leader answers the Pastor alone', 'zl', 'zl', ['zrec'], 'zP3');
  await re('G09 ... both', 'zl', 'zl', ['zrec', 'zy'], 'zP3');
  await re('G10 a leader\'s message to both with neither box (cannot be made; put there by hand): the young person answers the leader alone', 'zy', 'zy', ['zl'], 'zOld');
  await re('G11 ... and both', 'zy', 'zy', ['zl', 'zcm'], 'zOld');
  await put('G12 a Pastor makes a message to both with neither box', 'zrec', base('zrec', ['zy', 'zl']));
  await put('G13 an Administrator makes a message to both with neither box, in the leader\'s name', 'zadm', base('zl', ['zy', 'zcm']));
  await put('G14 an Administrator makes one in their own name', 'zadm', base('zadm', ['zy', 'zl']));
  await put('G15 the leader makes a message to both as kind people', 'zl', base('zl', ['zy', 'zcm'], { kind: 'people' }));
  await put('G16 the leader makes one as kind staff', 'zl', base('zl', ['zy', 'zcm'], { kind: 'staff' }));
  await put('G17 the leader makes one as kind partners', 'zl', base('zl', ['zy', 'zcm'], { kind: 'partners' }));
  await put('G18 the leader makes a Care Group message to the young person and the minister (the minister is not in the group)', 'zl', base('zl', ['zy', 'zcm'], { kind: 'care', groupId: 'zc' }));

  // ---- U: changing a message after it is sent
  const fresh = () => seed(CONV());
  const upd = async (k, mail, id, d, how) => { if (await note(k, () => how === 'set' ? user(mail + '@example.com').doc('messages/' + id).set(d) : user(mail + '@example.com').doc('messages/' + id).update(d))) await fresh(); };
  const M = led('zl', ['zy', 'zcm'], 'ty', 'children'), bare = Object.assign({}, M); delete bare.about;
  await upd('U01 the leader takes the copy off', 'zl', 'zM', { to: ['zy'] });
  await upd('U02 the leader takes the about box off (set)', 'zl', 'zM', bare, 'set');
  await upd('U03 the leader takes the about box off (delete)', 'zl', 'zM', { about: x.del() });
  await upd('U04 the leader changes the words', 'zl', 'zM', { body: 'Other words' });
  await upd('U05 the leader writes it again with one person (set)', 'zl', 'zM', Object.assign({}, M, { to: ['zy'], groupId: '' }), 'set');
  await upd('U06 the young person takes replyTo off their reply', 'zy', 'zR', { replyTo: x.del() });
  await upd('U07 the young person takes the minister off their reply', 'zy', 'zR', { to: ['zl'] });
  await upd('U08 the young person takes the minister off the leader\'s message while marking it read', 'zy', 'zM', { to: ['zy'], readBy: ['zl', 'zy'] });
  await upd('U09 the young person marks it read', 'zy', 'zM', { readBy: ['zl', 'zy'], deliveredBy: ['zl', 'zy'] });
  await upd('U10 the young person marks it read for the minister', 'zy', 'zM', { readBy: ['zl', 'zcm'] });
  await upd('U11 the minister marks it read', 'zcm', 'zM', { readBy: ['zl', 'zcm'] });
  await upd('U12 a Pastor takes the about box off', 'zrec', 'zM', { about: x.del() });
  await upd('U13 a Pastor takes the copy off', 'zrec', 'zM', { to: ['zy'] });
  await upd('U14 an Administrator takes the about box off', 'zadm', 'zM', { about: x.del() });
  await upd('U15 an Administrator takes the copy off', 'zadm', 'zM', { to: ['zy'] });
  await upd('U16 an Administrator takes replyTo off a reply', 'zadm', 'zR', { replyTo: x.del() });
  await upd('U17 an Administrator changes the sender\'s name (the sender is not deleted)', 'zadm', 'zM', { fromName: 'Deleted person' });

  // ---- D: deleting
  const del = async (k, mail, id) => { if (await note(k, () => user(mail + '@example.com').doc('messages/' + id).delete())) await fresh(); };
  await del('D01 the leader deletes the first message', 'zl', 'zM');
  await del('D02 the leader deletes their answer to both', 'zl', 'zRR');
  await del('D03 the young person deletes their reply to both', 'zy', 'zR');
  await del('D04 the minister deletes their reply to both', 'zcm', 'zCr');
  await del('D05 the young person deletes the leader\'s message', 'zy', 'zM');
  await del('D06 the minister deletes the leader\'s message', 'zcm', 'zM');
  await del('D07 the leader deletes the young person\'s reply', 'zl', 'zR');
  await del('D08 the leader deletes their message to an adult', 'zl', 'zMa');
  await del('D09 a Pastor deletes the first message', 'zrec', 'zM');
  await del('D10 an Administrator deletes the first message', 'zadm', 'zM');
  await del('D11 another Pastor (not in it) deletes a reply', 'zp2', 'zR');
  await del('D12 the child deletes the one-person reply of the rare case', 'zpar', 'zM3r');
  await del('D13 the young person deletes their own message to the librarians and the minister', 'zy', 'zL');
  await del('D14 a Pastor\'s hand-made message to two, deleted by a recipient', 'zl', 'zP0');

  // ---- Q: the queue note, and two writes
  const both = async (k, mail, id, m, q) => { const d = user(mail + '@example.com'); if (await note(k, () => { const b = d.batch(); b.set(d.doc('messages/' + id), m); if (q) b.set(d.doc('pushQueue/' + id), q); return b.commit(); })) await seed({ ['messages/' + id]: null, ['pushQueue/' + id]: null }); };
  const qn = (to, due) => ({ to, due: due || 0, at: x.at() });
  await both('Q01 the message to both with a note for both', 'zl', 'zq1', M, qn(['zy', 'zcm']));
  await both('Q02 ... a note for the young person only', 'zl', 'zq2', M, qn(['zy']));
  await both('Q03 ... a note for the minister only', 'zl', 'zq3', M, qn(['zcm']));
  await both('Q04 ... a note for nobody', 'zl', 'zq4', M, qn([]));
  await both('Q05 ... a note for one more', 'zl', 'zq5', M, qn(['zy', 'zcm', 'zn']));
  await both('Q06 ... the note the other way round', 'zl', 'zq6', M, qn(['zcm', 'zy']));
  await both('Q07 to the young person alone with a note for both', 'zl', 'zq7', led('zl', ['zy'], 'ty'), qn(['zy', 'zcm']));
  await both('Q08 the young person\'s reply to both with a note for the leader only', 'zy', 'zq8', base('zy', ['zl', 'zcm'], { replyTo: 'zM' }), qn(['zl']));
  await both('Q09 the young person\'s reply to both with a note for both', 'zy', 'zq9', base('zy', ['zl', 'zcm'], { replyTo: 'zM' }), qn(['zl', 'zcm']));
  // two writes, one after the other: the message to both, then the same record again with one person; and a queue note afterwards
  { const d = user('zl@example.com');
    if (await note('T01 first write: the message to both', () => d.doc('messages/zt1').set(M))) {
      await note('T02 second write: the same record again, to the young person alone', () => d.doc('messages/zt1').set(led('zl', ['zy'], 'ty')));
      await note('T03 second write: a queue note for it afterwards', () => d.doc('pushQueue/zt1').set(qn(['zy', 'zcm'])));
      await note('T04 second write: delete it', () => d.doc('messages/zt1').delete());
      await seed({ 'messages/zt1': null, 'pushQueue/zt1': null }); }
    // the same in one write: two messages, the second answers the first
    await note('T05 one write: the message to both, and an answer to it to the young person alone', () => { const b = d.batch(); b.set(d.doc('messages/zt2'), M); b.set(d.doc('messages/zt3'), base('zl', ['zy'], { replyTo: 'zt2' })); return b.commit(); });
    await note('T06 one write: the message to both, and a new message to the young person alone', () => { const b = d.batch(); b.set(d.doc('messages/zt4'), M); b.set(d.doc('messages/zt5'), base('zl', ['zy'])); return b.commit(); });
    await note('T07 one write: the message to both and one to the young person alone about the same place', () => { const b = d.batch(); b.set(d.doc('messages/zt6'), M); b.set(d.doc('messages/zt7'), led('zl', ['zy'], 'ty')); return b.commit(); });
    await note('T08 one write: the message to both, then deleted', () => { const b = d.batch(); b.set(d.doc('messages/zt8'), M); b.delete(d.doc('messages/zt8')); return b.commit(); });
    await seed({ 'messages/zt2': null, 'messages/zt3': null, 'messages/zt4': null, 'messages/zt5': null, 'messages/zt6': null, 'messages/zt7': null, 'messages/zt8': null }); }

  // ---- W: each word for "about" with each kind, from a member, a leader, a Pastor (attendees may write here)
  await church({ attendeeCan: ['names', 'write', 'reply'] });
  const ABOUT = { none: undefined, empty: '', board: 'board', market: 'market', turn: 'turn', study: 'study', event: 'event', other: 'rota', Turn: 'Turn', list: ['turn'], nul: null };
  const KIND = { direct: { to: ['za'] }, direct2: { kind: 'direct', to: ['zrec'] }, life: { kind: 'life', groupId: 'zg', to: ['zy', 'za'] }, care: { kind: 'care', groupId: 'zc', to: ['zy', 'za'] }, event: { kind: 'event', to: ['zy', 'za'] }, people: { kind: 'people', to: ['zy', 'za'] },
    office: { kind: 'office', to: [] }, library: { kind: 'library', to: ['zlib'], audience: '' }, roster: { kind: 'roster', roster: 'welcome', turns: ['x'], to: ['za'] } };
  for (const who of ['zl', 'zn', 'zrec']) for (const k of Object.keys(KIND)) for (const a of Object.keys(ABOUT)) for (const id of ['ta', 'bl']) {
    const m = base(who, ['za'], Object.assign({}, KIND[k], ABOUT[a] === undefined ? {} : { about: ABOUT[a] }, { aboutId: id }));
    if (k === 'library') { delete m.aboutId; if (id === 'bl') continue; }
    await put(['W', who, k, a, id].join(' '), who, m);
  }
  await church({});
  return out;
}
