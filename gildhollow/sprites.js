// Gildhollow art. Every sprite is the left half of a 16-wide picture; the right half is its mirror.
// a main, b shade, c light, k black, w white, r red, s skin, y gold, d wood, e steel, f steel shade
const SPRITES = (() => {
  const A = {
    slime: ['........','.......a','.....aaa','....acca','...accaa','..aacaaa','..aaaaaa','.aaaakka','.aaaawka','.aaaakka','aaaaaaaa','aabaaakk','bbbaabaa','.bbbbbbb'],
    bat: ['b.......','bb......','bab..b..','baab.bb.','baaabaaa','baaaaaaa','baaaarra','baabarra','bab.aaaa','bb..awak','b....waa','......aa','.......b'],
    mush: ['.....aaa','...aaaca','..aaccaa','.aaaccaa','.aaaaaaa','acaaaaca','aaaaaaaa','aaaaaaaa','.bb.cccc','...cckcc','...cckcc','...ccccc','...cccck','...bcccc','....bbbb'],
    skel: ['....aaaa','...aaccc','...accaa','...akkka','...akkra','...aaaab','....akak','......bb','..aa.aca','.aa.abbb','.a...aca','.a..abbb','.aa...aa','....aaaa','....a...','....a...','...aa...'],
    spider: ['..bb....','.b..b...','b....b..','b.bb.b.a','.b..b.aa','b....aca','b.bbbaac','.b..aaaa','b..baaaa','b.bbakak','.b..aaka','.b..aaaa','b..b.waa','b..b..w.'],
    beetle: ['...b....','....b...','.....bbb','....bbbb','....bkkb','.b.bbbbb','.bbaaaab','..aaccab','b.acaaab','bbacaaab','..aaaaab','.baaaaab','b.aaaaab','b..aaaab','.b..bbbb'],
    eye: ['.....aaa','...aaaaa','..aacwww','.aacwwww','.acwwwrr','aawwwrrr','aawwrrkk','aawwrrkk','.aawwrrr','.aaawwrr','..aaawww','...aaaaa','..b.bbbb','..b..b.b','...b.b..','..b.b..b'],
    crab: ['.aa.....','a.aa....','a..aa.k.','aa.aa.a.','.aaab.a.','..ab.aaa','..abaaca','.bbacccc','b.aaacaa','bbaaaaaa','b.aaaakk','.bbaaaaa','b.b.bbbb','..b.b...'],
    ghost: ['.....ccc','...ccaaa','..caaaaa','..caaaaa','.caakkaa','.caakkaa','.caaaaaa','.caaaaak','caaaaakk','caaaaaak','.caaaaaa','.aaaaaaa','.aabaaba','..b..ab.','..b...b.'],
    snake: ['.....aaa','....aaca','...aaaaa','..aakwaa','..aakkaa','.aaaaaaa','.aabaaar','.aabbacc','.aabbacr','.aaabacc','..aaaacc','...aaacc','..bbaaaa','.baaaacc','baaaaaaa','baabbbbb','.bbbbbbb'],
    imp: ['.b......','.bb.....','.bb.....','..bbaaaa','...aacaa','a.aawwaa','aaaawkaa','.aaaaaaa','...aawkw','....akkk','.a..aaaa','.aaaaacc','...aaacc','....aaaa','....aa..','...bb...'],
    reaper: ['......bb','....bbaa','...baaaa','..baakkk','..bakkkk','..bakrrk','..baakkk','..bbaakk','.bbaaaaa','.baacaaa','cbaacaaa','c.bacaaa','..bacaaa','..bacaab','..b.ab.b','....b...'],
    knight: ['.......r','......rr','....aaca','...aacca','...aaaaa','...bkkka','...bkrka','...aabab','.aaabbab','aacabaaa','aaa.aaca','.bb.aaca','.aa.aaaa','.bb.bbbb','....aa..','....aa..','...bbb..'],
    golem: ['....aaaa','....acaa','....arra','....aaaa','.aaa.bbb','aacaaaaa','acaaaccc','aab.acrr','aab.acrr','aaa.accc','aaa.aaaa','bbb.bbbb','....aab.','....aab.','...aaab.','...bbbb.'],
    drake: ['.c......','.cc.....','..cc.aaa','...caaca','...aaaaa','a..aakra','aa.aarka','aaaaaaaa','abaaaaca','abbaaakk','a.baawkw','a.b.aaww','..baaccc','.baaacca','.baaaccc','.baaacca','bbbaaccc','kwbbaaaa'],
    hero: ['.....aaa','....aaaa','...aacaa','...aasss','...assss','...asksk','...assss','....asss','...baaya','..baacaa','.abaacaa','.abbaaaa','.s.bbbbb','...baaaa','....dd..','....dd..'],
  };
  const I = {
    weapon: ['.......w','......we','......we','......we','......we','......we','......we','......we','......fe','....y.fe','....yyyy','.......d','.......d','......yy'],
    staff: ['.....aaa','....aaca','....acaa','....aaaa','.....aaa','.....yyy','.......d','.......d','.......d','.......d','.......d','.......d','.......d','.......y'],
    mace: ['....eeee','...ewwee','..eeweee','..eeeeee','..eeeeef','...eeeff','....ffff','.......d','.......d','.......d','.......d','.......d','......yy','.......d'],
    gloves: ['..ee.ee.','..we.we.','..ee.eee','..eeeeee','.eweeeee','.eeeeeee','.eeeeef.','..eeeff.','..yyyyy.','..eeeee.','..eeeef.','..ffff..'],
    boots: ['..yyyy..','..eeee..','..ewee..','..ewee..','..eeee..','..eeef..','..eeef..','.eeeef..','eeweef..','eeeeef..','ffffff..'],
    amulet: ['.y......','.y......','..y.....','..y.....','...y....','....y...','.....yyy','.....eee','....eaaa','....eaca','....eaaa','.....eaa','......ee'],
    shield: ['.yyyyyyy','.yeeeeey','.yeweeay','.yeweeay','.yeeaaaa','.yeeaaaa','.yeeeeay','..yeeeay','..yffeey','...yffey','....yffy','.....yyy','.......y'],
    armor: ['..yy....','.yeeyy..','yeeeeeyy','yeweeeee','yeweeeee','.yyeweee','..yeeeaa','..yeeeaa','..yeeeee','..yffeee','..yfffee','..yyyyyy'],
    helm: ['.....yyy','...yyeee','..yeewee','..yewwee','.yeeeeee','.yeeeeee','.yyyyyyy','.yekkkky','.yekkkky','.yeeeeey','.yffeeky','..yfffky','...yyyyy'],
    ring: ['......aa','.....acc','.....aaa','......aa','.....yyy','...yyyyy','..yyy...','..yy....','..yy....','..yy....','..yyy...','...yyyyy','.....yyy'],
    potion: ['......dd','......dd','.....www','......wa','......wa','.....waa','....waaa','...waaca','...wacaa','...waaaa','...waaaa','....waaa','.....www'],
    wings: ['.cc.....','cccc....','cacccc..','caaccccc','.caacccy','.ccaacyy','..caacyy','..ccaccy','...cac.y','...ccc..','....cc..'],
    rune: ['....eeee','...eeeee','..eeeeee','..eeaaaa','..eeaeee','.eeeaeaa','.eeeaeee','.eeeaaaa','.feeeeea','.ffeeeea','..ffeeee','...fffff'],
    gem: ['.....ccc','...ccaaa','..caaccc','.caacaaa','.caaaaaa','..baaaaa','...baaaa','....baaa','.....baa','......bb'],
    coins: ['........','......yy','....yywy','....yyyy','....bbbb','..yyyyyy','.yywyybb','.yyyybyy','.bbbbyyw','..bbbyyy','.....bbb'],
    chest: ['.ddddddd','ddccdddd','dcdddddd','dddddddd','yyyyyyyy','bbbbbbyy','ddddddyk','dcddddyy','dddddddd','bbbbbbbb','.bbbbbbb'],
    open: ['.bbbbbbb','bkkkkkkk','bkkkkkkk','bbbbbbbb','yyyyyyyy','bkkkkkkk','ddddddyy','dcddddyy','dddddddd','bbbbbbbb','.bbbbbbb'],
    well: ['.......w','....a.wa','......wa','...a..aa','.....eaa','..eeeeee','.eaaaaca','.eacaaaa','.eeeeeee','..ffffff','....feee','....feee','...feeee','..ffffff'],
    stall: ['.rrwwrrw','rrrwwrrw','rrrwwrrw','rr.ww.rr','.d......','.d...aaa','.d..aass','.d..asks','.d..asss','.d...aaa','dddddddd','dcdddddd','bbbbbbbb','bb......','bb......'],
    // ---- signs: for buttons and labels, so nobody has to read ----
    heart: ['..aaa...','.aacaa.a','.acaaaaa','.aaaaaaa','.aaaaaaa','..aaaaaa','...aaaaa','....aaaa','.....aaa','......aa','.......a'],
    burst: ['.......a','a.....aa','aa....aa','.aaa.aac','.aaaaacc','..aaaccw','..aaccww','aaaacwww','..aaccww','..aaaccw','.aaaaacc','.aaa.aac','aa....aa','a.....aa','.......a'],
    dagger: ['.......w','......we','......we','......we','......we','......we','......fe','....yyyy','.......d','.......d','......yy'],
    knives: ['..w....w','..e...we','..e...we','..e...we','.yyy..we','..d..yyy','..d....d','..y....d','......yy'],
    puff: ['....ccc.','..cccccc','.cccwwcc','.ccwwwcc','cccccccc','cccccccc','.bccccbb','..bb.bbb','....b...','..b.....'],
    slashes: ['..........c....c','.........cc...cc','....c...cc...cc.','...cc..cc...cc..','..cc..cc...cc...','.cc..cc...cc....','.c..cc...cc...a.','...cc...cc...aa.','..cc...cc...aa..','.cc...cc...aa...','......c...aa....','..........a.....'],
    flame: ['.......r','......rr','.....rrr','..r..rra','..rr.raa','.rrrrraa','.rrraaac','.rraaacc','.rraaccc','.rraaccw','..rraccw','...rrrcc'],
    snow: ['.......c','..c...cc','.ccc...c','..ccc..c','...ccc.c','.c..cccc','.cc..ccc','ccccccww','ccccccww','.cc..ccc','.c..cccc','...ccc.c','..ccc..c','.ccc...c','..c...cc','.......c'],
    plus: ['.....www','.....waa','.....waa','.wwwwwaa','.waaaaaa','.waaaaaa','.wwwwwaa','.....waa','.....waa','.....www'],
    star: ['.......a','......aa','......aa','aaaaaaaa','.aaaaacc','..aaaacc','...aaaaa','...aaaaa','..aaaaaa','..aaa.aa','..a.....'],
    drop: ['.......a','......aa','......aa','.....aaa','....aaaa','...aacaa','...acaaa','...acaaa','...aaaaa','....aaaa','.....aaa'],
    flow: ['..a....a','.aaa..aa','.aca..ac','.aaa..aa','........','......aa','.....aaa','....aaaa','.....aaa'],
    up: ['.......a','......aa','.....aca','....acaa','...acaaa','..aaaaaa','.....aaa','.....aaa','.....aaa','.....aaa'], down: ['.....aaa','.....aaa','.....aaa','.....aaa','..aaaaaa','...aaaaa','....aaaa','.....aaa','......aa','.......a'],
    bag: ['.....bbb','....b...','..dddddd','.dccdddd','.ddddddd','.dyyyyyy','.ddddddy','.ddddddd','.bbbbbbb'], talk: ['..wwwwww','.wwwwwww','.wkkwwwk','.wkkwwwk','.wwwwwww','..wwwwww','....ww..','....w...'],
    cavern: ['....eeee','..eeefff','.eeefkkk','.eefkkkk','.effkkkk','.efkkkkk','eefkkkkk','eefkkkkk'], yes: ['.............aa.','............aaa.','...........aaa..','.aa.......aaa...','.aaa.....aaa....','..aaa...aaa.....','...aaa.aaa......','....aaaaa.......','.....aaa........','......a.........'],
    sound: ['.....cc.........','....ccc...c.....','.ccccccc...c....','.ccccccc.c..c...','.ccccccc.c..c...','.ccccccc...c....','....ccc...c.....','.....cc.........'],
    happy: ['....aaaa','..aaaaaa','.aaaaaaa','.aaakkaa','.aaakkaa','.aaaaaaa','.akaaaaa','.aakkkkk','..aaaaaa','....aaaa'], plain: ['....aaaa','..aaaaaa','.aaaaaaa','.aaakkaa','.aaakkaa','.aaaaaaa','.aaaaaaa','.aaakkkk','..aaaaaa','....aaaa'], angry: ['....aaaa','..aaaaaa','.akkaaaa','.aakkkaa','.aaakkaa','.aaaaaaa','.aaakkkk','.aakaaaa','..aaaaaa','....aaaa'],
    // ---- hero gear ----
    orb: ['.....aaa','...aaaaa','..aaccaa','..accaaa','..aaaaaa','..aaaaaa','..baaaaa','...bbbbb','....eeee','...eeeee','...fffff'], hat: ['.......e','......ee','......ew','.....eew','.....eee','....eeee','....eeee','...aaaaa','...eeeee','.eeeeeee','ffffffff'],
    mask: ['...eeeee','..eeweee','..eeeeee','.aaaaaaa','.eekkkee','.eekkkee','.eeeeeee','..eeeeee','..ffeeee','...fffff'], robe: ['...eeaaa','..eeeeaa','.eeweeea','eeweeeea','ee.eeeea','f..eeeea','...eeeea','..eeeeea','..eeeeea','.eeeeeea','.ffffffa'], leather: ['..ee....','.eeeee.k','eeweeeek','eeweeeed','.eeeeeed','..eeeeed','..aaaaay','..eeeeed','..ffeeed','..ffffff'],
    skull: ['....wwww','...wwwww','..wwwwww','..wkkkww','..wkkkww','..wwwwwk','...wwwww','....wkwk','....wwww'],
  };
  const FIX = { k: '#1c1216', w: '#fff8ea', r: '#e5484d', s: '#f0c49a', y: '#e8b93c', d: '#8a5a3a', e: '#aeb6c4', f: '#76809a' };
  const LOOKS = [['#3fb39d', '#23746e', '#8fe6d0'], ['#e0634f', '#97382f', '#ffa58c'], ['#7c6fd0', '#483d8c', '#b8aef4'], ['#e59a3c', '#9b5c22', '#ffd088'], ['#5a9bdc', '#2f5f96', '#a8d3ff'], ['#d56aa6', '#8b3a6a', '#ffb0d6'], ['#8dab46', '#546b28', '#cbe388'], ['#d9cfc0', '#8d8375', '#ffffff']];
  const cache = new Map();
  // Draws once into a small canvas with a dark outline, then reuses it.
  const get = (name, col = ['#c33', '#822', '#f88'], over = {}) => {
    const id = name + col.join() + JSON.stringify(over); if (cache.has(id)) return cache.get(id);
    const rows = A[name] || I[name], h = rows.length, c = document.createElement('canvas'); c.width = 18; c.height = h + 2;
    const g = c.getContext('2d'), pal = { ...FIX, a: col[0], b: col[1], c: col[2], ...over }, px = [];
    rows.forEach((row, y) => { const full = row.length > 8; for (let x = 0; x < row.length; x++) { const p = row[x]; if (p && p !== '.') { px.push([x, y, pal[p]]); if (!full) px.push([15 - x, y, pal[p]]); } } });
    g.fillStyle = '#1c1216'; for (const [x, y] of px) g.fillRect(x, y + 1, 3, 1), g.fillRect(x + 1, y, 1, 3);
    for (const [x, y, q] of px) { g.fillStyle = q; g.fillRect(x + 1, y + 1, 1, 1); }
    cache.set(id, c); return c;
  };
  const GILT = { e: '#f2c94c', f: '#b98a24', w: '#fff6c8', y: '#b98a24', d: '#8f6620' };
  // One color set per material: main, shade, light. The same colors show on the icon and on the explorer wearing it.
  const MAT = [['#8f6a54', '#5f4336', '#b8917a'], ['#d0804a', '#8f4e2c', '#f0b083'], ['#a3a9b5', '#6c7280', '#dfe4ec'], ['#6fd0be', '#36857d', '#c8f7ec'], ['#9a86d8', '#5c4a94', '#d3c6fa'], ['#f08a86', '#a84f58', '#ffc9c2'], ['#b4dcec', '#6593ab', '#f0fbff'], ['#6a6070', '#37303c', '#a69bb0'], ['#ff9440', '#b5421f', '#ffd08a'], ['#ece6da', '#a89f92', '#ffffff'], ['#c56ad0', '#7a3488', '#f0b4f6']], GOLD = ['#f2c94c', '#b98a24', '#fff6c8'];
  const RARCOL = [['#c9604f', '#8d3a30', '#ff9d88'], ['#5a9bdc', '#2f5f96', '#a8d3ff'], ['#c07af0', '#6b3598', '#ecc8ff']];
  const item = it => { const m = MAT[it.t || 0] || MAT[0]; return get(it.art || it.slot, it.gilt ? ['#7fe0d0', '#3fb39d', '#e6fff8'] : RARCOL[it.rar || 0], it.gilt ? GILT : { e: m[0], f: m[1], w: m[2] }); };

  // ---- the explorer, dressed in what they wear ----
  // code comes from RULES.lookOf: weapon kind, then weapon, shield, armor, helm, gloves, boots, amulet.
  // m n l: metal, its shade and its light. a b c: cloak colors, so everyone keeps their own color under the armor.
  const WORN = {
    armor: { 8: '...bmmml', 9: '..bamnml', 10: '....mnmm', 11: '....mnmm', 12: '..abnnnn', 13: '..aamnmn' },
    helm: { '-2': '.......c', '-1': '......aa', 0: '.....mml', 1: '....mmll', 2: '...mmmml', 3: '...mnnnn', 4: '...mm...', 5: '...mn...', 6: '...m....' },
    gloves: { 10: '.mm.....', 11: '.ml.....', 12: '.nn.....' }, boots: { 14: '...mml..', 15: '..nmmm..' }, amulet: { 8: '......l.', 9: '.......m', 10: '.......l' },
  };
  const hero = (look, code) => {
    code = /^[-smtd][-0-9ag]{7}$/.test(code) ? code : 's0------'; const id = 'H' + look + code; if (cache.has(id)) return cache.get(id);
    const col = LOOKS[look] || LOOKS[0], base = { ...FIX, a: col[0], b: col[1], c: col[2] }, px = new Map(), put = (x, y, q) => px.set(x + ',' + y, [x, y, q]), mat = ch => ch === '-' ? null : ch === 'g' ? GOLD : MAT[parseInt(ch, 36)] || MAT[0];
    const half = (rows, m) => { for (const y in rows) for (let x = 0; x < 8; x++) { const p = rows[y][x]; if (!p || p === '.') continue; const q = m && { m: m[0], n: m[1], l: m[2] }[p] || base[p]; put(x, +y, q); put(15 - x, +y, q); } };
    half({ ...A.hero }); const [kind, w, sh, ar, he, gl, bo, am] = code;
    if (mat(bo)) half(WORN.boots, mat(bo)); if (mat(ar)) half(WORN.armor, mat(ar)); if (mat(gl)) half(WORN.gloves, mat(gl)); if (mat(am)) half(WORN.amulet, mat(am)); if (mat(he)) half(WORN.helm, mat(he));
    const box = (x, y, ww, h, q) => { for (let j = 0; j < h; j++) for (let i = 0; i < ww; i++) put(x + i, y + j, q); };
    const W = mat(w);
    if ((kind === 's' || kind === 'd') && W) { box(15, 0, 1, 10, W[2]); box(16, 1, 1, 9, W[0]); box(14, 10, 4, 1, w === 'g' ? GOLD[1] : FIX.y); box(15, 11, 2, 2, FIX.d); }
    if (kind === 'm' && W) { box(15, 5, 1, 9, FIX.d); box(13, 0, 5, 5, W[0]); box(14, 0, 2, 2, W[2]); box(16, 3, 2, 2, W[1]); for (const [x, y] of [[13, 0], [17, 0], [13, 4], [17, 4]]) px.delete(x + ',' + y); }
    if (kind === 't' && W) { box(15, 4, 1, 12, FIX.d); box(13, 0, 5, 5, W[0]); box(14, 1, 2, 2, W[2]); box(14, 4, 3, 1, W[1]); put(17, 3, W[1]); for (const [x, y] of [[13, 0], [17, 0], [13, 4], [17, 4]]) px.delete(x + ',' + y); put(14, 5, FIX.y); put(16, 5, FIX.y); }
    const M = mat(sh); if (M) { ['.nmmmn.', 'nmmlmmn', 'nmlllmn', 'nmmlmmn', '.nmmmn.', '..nmn..', '...n...'].forEach((row, y) => [...row].forEach((p, x) => p !== '.' && put(x - 3, y + 8, { m: M[0], n: M[1], l: M[2] }[p]))); }
    const OX = 5, OY = 3, c = document.createElement('canvas'); c.width = 26; c.height = OY + 17; const g = c.getContext('2d'); g.fillStyle = '#1c1216';
    for (const [x, y] of px.values()) { g.fillRect(x + OX - 1, y + OY, 3, 1); g.fillRect(x + OX, y + OY - 1, 1, 3); } for (const [x, y, q] of px.values()) { g.fillStyle = q; g.fillRect(x + OX, y + OY, 1, 1); }
    cache.set(id, c); return c;
  };
  const supply = (s) => get(s.art, s.art === 'wings' ? ['#c9b9a4', '#8d8375', '#fff8ea'] : [s.col, s.col, '#ffffff']);
  const GEM = { atk: ['#e5484d', '#8f2430', '#ffb0a8'], def: ['#4c8fe0', '#27548f', '#bfe0ff'], mag: ['#a86ce0', '#5f3592', '#e2c4ff'], hp: ['#4fbf6a', '#27733c', '#c4f5cc'] };
  // signs with their colors: S.sign('heart') and so on
  const SIGN = { heart: ['heart', ['#e5484d', '#9a2430', '#ffb0a8']], guard: ['shield', ['#5a9bdc', '#2f5f96', '#a8d3ff']], slam: ['burst', ['#ff9a3c', '#b5521f', '#ffe28a']], stab: ['dagger', ['#e5563a', '#8f2c26', '#ffa866']], dodge: ['puff', ['#c3c9d6', '#8a92a6', '#ffffff']], flurry: ['slashes', ['#ff5a4a', '#a8303a', '#ffe0d8']], fire: ['flame', ['#ff9a3c', '#b5421f', '#ffe28a']], ice: ['snow', ['#8fd8ff', '#4a90c0', '#c8f0ff']], light: ['plus', ['#5fd07a', '#2f8a48', '#c4f5cc']], atk: ['weapon', ['#c9604f', '#8d3a30', '#ff9d88']], mag: ['flame', ['#c07af0', '#6b3598', '#f0d0ff']], def: ['shield', ['#5a9bdc', '#2f5f96', '#a8d3ff']], hp: ['heart', ['#e5484d', '#9a2430', '#ffb0a8']], spd: ['boots', ['#e8b93c', '#8f6620', '#fff2a8']], crit: ['star', ['#ffd24a', '#b98a24', '#fff6c8']], mp: ['drop', ['#4c8fe0', '#27548f', '#bfe0ff']], reg: ['flow', ['#4c8fe0', '#27548f', '#bfe0ff']], up: ['up', ['#5fd03c', '#2f7a1c', '#d0ffb8']], down: ['down', ['#e5484d', '#8f2430', '#ffb0a8']], go: ['down', ['#1c3a0c', '#1c3a0c', '#1c3a0c']], yes: ['yes', ['#1c3a0c', '#1c3a0c', '#1c3a0c']], bag: ['bag'], talk: ['talk'], cavern: ['cavern'], sound: ['sound', ['#fff', '#fff', '#ffffff']], happy: ['happy', ['#7fdc4a', '#3f8a26', '#fff']], plain: ['plain', ['#ffd84a', '#b98a24', '#fff']], angry: ['angry', ['#ff9040', '#b5421f', '#fff']], skull: ['skull'], run: ['boots', ['#e8b93c', '#8f6620', '#fff2a8']], tank: ['shield', ['#5a9bdc', '#2f5f96', '#a8d3ff']], sin: ['dagger', ['#e5563a', '#8f2c26', '#ffa866']], wiz: ['staff', ['#a86ce0', '#5f3592', '#e2c4ff']], shop: ['stall', ['#8dab46', '#546b28', '#cbe388']], relic: ['ring', ['#7fe0d0', '#3fb39d', '#e6fff8']] };
  const sign = n => { const [art, col] = SIGN[n] || ['skull']; return get(art, col, n === 'mag' ? { r: '#7a3cb0' } : n === 'relic' ? GILT : {}); };
  return { get, item, sign, hero, supply, MAT, LOOKS, GEM, GILT, names: { A, I } };
})();
